"use server";

import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { legendePhoto, MAX_PHOTOS_RDV, projetRdvSchema, resoudreFinitions, type FinitionRdv } from "@/lib/booking/projet";
import { getAvailableSlots } from "@/lib/booking/slots";
import { PHOTO_EXTENSIONS } from "@/lib/devis/schema";
import { submittedContact, upsertContact } from "@/lib/contacts";
import { syncPlanningToGoogle } from "@/lib/google/calendar";
import { rdvConfirmationEmail } from "@/lib/mail/rdv-confirmation";
import { sendMail } from "@/lib/mail/send";
import { isRateLimited, TOO_MANY } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

const BUCKET = "lead-photos";

type UploadSlots = { uploadId: string; slots: { path: string; token: string }[] } | { error: string };

/**
 * Réserve des emplacements d'envoi signés pour les photos jointes au rendez-vous (photos du simulateur ou du client) :
 * elles partent directement du navigateur vers le stockage privé.
 */
export async function prepareBookingUpload(extensions: string[]): Promise<UploadSlots> {
  // Entrée d'un inconnu (appel direct possible) : forme vérifiée avant toute transformation
  const parsed = z
    .array(z.string().trim().toLowerCase().pipe(z.enum(PHOTO_EXTENSIONS)))
    .min(1)
    .max(MAX_PHOTOS_RDV + 2)
    .safeParse(extensions);
  if (!parsed.success) return { error: "Format de photo non accepté (JPEG, PNG, WebP ou HEIC)." };
  if (await isRateLimited("rdvPhotos")) return { error: TOO_MANY };
  const uploadId = randomUUID();
  const storage = createAdminClient().storage.from(BUCKET);
  const results = await Promise.all(parsed.data.map((ext, i) => storage.createSignedUploadUrl(`rdv/${uploadId}/${i + 1}.${ext}`)));
  if (results.some((r) => r.error || !r.data)) {
    console.error("prepareBookingUpload", results.find((r) => r.error)?.error);
    return { error: "L'envoi de photos est momentanément indisponible." };
  }
  return { uploadId, slots: results.map((r) => ({ path: r.data!.path, token: r.data!.token })) };
}

/** Champs recopiés dans l'e-mail envoyé à l'adresse saisie : pas de lien, pour qu'on ne puisse pas s'en servir pour hameçonner un tiers. */
const sansLien = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine(
      (v) => !/https?:|www\.|@|\/\/|\.(fr|com|net|org|io|ly|info|co|xyz|top|site|online|shop|store|app|link|me|biz|click|live|eu|be|ch|de|uk|us|ru|cn|tk|to|cc|ws|pw|icu|vip|buzz|club|page|dev|ai|gl|gd)\b/i.test(v),
      "Pas de lien ni d'adresse e-mail dans ce champ.",
    );

const bookingSchema = z
  .object({
    start: z.iso.datetime(),
    univers: z.enum(["home", "glass", "pro", "boat", "van"]).optional(),
    kind: z.enum(["particulier", "professionnel"]),
    company: sansLien(120).optional(),
    firstName: sansLien(80).pipe(z.string().min(1)),
    lastName: sansLien(80).pipe(z.string().min(1)),
    email: z.email().max(200),
    phone: z.string().trim().min(6).max(30),
    address: sansLien(200).pipe(z.string().min(3, "Indiquez l'adresse du rendez-vous.")),
    postalCode: z.string().trim().refine((v) => v === "" || /^\d{5}$/.test(v), "Le code postal compte 5 chiffres.").optional(),
    city: sansLien(80).pipe(z.string().min(1, "Indiquez la ville.")),
    message: z.string().trim().max(2000).optional(),
    marketingConsent: z.boolean(),
    website: z.string().optional(), // piège à robots
    projet: projetRdvSchema.optional(),
  })
  .refine((d) => d.kind === "particulier" || Boolean(d.company), {
    message: "Indiquez le nom de votre établissement.",
  });

export type BookingInput = z.input<typeof bookingSchema>;
export type BookingResult =
  | { ok: true; event: { id: string; start: string; end: string; location: string }; projet: { finitions: FinitionRdv[]; photos: number } }
  | { ok: false; error: string };

export async function bookAppointment(input: BookingInput): Promise<BookingResult> {
  const parsed = bookingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Formulaire incomplet." };
  const d = parsed.data;
  if (d.website) return { ok: false, error: "Réservation impossible." };
  if (await isRateLimited("rendezVous")) return { ok: false, error: TOO_MANY };

  // Le créneau doit toujours être libre au moment de valider
  const slot = (await getAvailableSlots({ fresh: true })).flatMap((day) => day.slots).find((s) => s.start === new Date(d.start).toISOString());
  if (!slot) return { ok: false, error: "Ce créneau n'est plus disponible : choisissez-en un autre." };

  const db = createAdminClient();

  // Projet joint : finitions relues dans le catalogue, photos limitées à celles réellement déposées dans CE dossier
  const finitions = resoudreFinitions(d.projet?.finitions ?? []);
  let photos: { path: string; role: "originale" | "simulation" | "client" }[] = [];
  if (d.projet?.uploadId && d.projet.photos.length) {
    const dossier = `rdv/${d.projet.uploadId}`;
    const { data: fichiers } = await db.storage.from(BUCKET).list(dossier);
    const deposes = new Set((fichiers ?? []).map((f) => `${dossier}/${f.name}`));
    // Un même fichier ne compte qu'une fois
    const vus = new Set<string>();
    photos = d.projet.photos.filter((p) => deposes.has(p.path) && !vus.has(p.path) && Boolean(vus.add(p.path)));
  }
  const projet = d.projet ? { source: d.projet.source, piece: d.projet.piece ?? null, finitions } : null;

  const location = [d.address, [d.postalCode, d.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  try {
    const contactId = await upsertContact(db, d);
    const { data: lead, error: leadError } = await db
      .from("leads")
      .insert({ contact_id: contactId, univers: d.univers ?? null, status: "rdv", source: "site", message: d.message || null, details: { contact_saisi: submittedContact(d), ...(projet ? { projet } : {}) } })
      .select("id")
      .single();
    if (leadError) throw leadError;

    if (photos.length) {
      const { error } = await db
        .from("lead_photos")
        .insert(photos.map((p) => ({ lead_id: lead.id, storage_path: p.path, caption: legendePhoto(p.role, finitions) })));
      if (error) {
        await db.from("leads").delete().eq("id", lead.id);
        throw error;
      }
    }

    const name = d.kind === "professionnel" && d.company ? d.company : `${d.firstName} ${d.lastName}`;
    const { data: event, error: eventError } = await db
      .from("events")
      .insert({
        kind: "metrage",
        title: `Visite & métrage — ${name}`,
        starts_at: slot.start,
        ends_at: slot.end,
        lead_id: lead.id,
        location,
        notes: [
          `Tél. ${d.phone}`,
          ...finitions.map((f) => `${f.libelle} : ${f.nom} (${f.reference})`),
          photos.length ? `${photos.length} photo${photos.length > 1 ? "s" : ""} jointe${photos.length > 1 ? "s" : ""}${d.projet?.source === "simulateur" ? " (simulateur)" : ""}` : null,
          d.message,
        ]
          .filter(Boolean)
          .join("\n"),
        booked_online: true,
      })
      .select("id")
      .single();
    if (eventError) {
      await db.from("leads").delete().eq("id", lead.id);
      // 23P01 : chevauchement refusé par la base (réservation simultanée)
      if (eventError.code === "23P01") return { ok: false, error: "Ce créneau vient d'être réservé : choisissez-en un autre." };
      throw eventError;
    }
    // Recopie instantanée dans l'agenda Google du gérant (titre et lieu seulement), après la réponse au client
    after(syncPlanningToGoogle);
    // E-mail de confirmation au client (avec le fichier calendrier), après la réponse : la page reste rapide
    after(async () => {
      const mail = rdvConfirmationEmail({ eventId: event.id, firstName: d.firstName, start: slot.start, end: slot.end, location, finitions, photos: photos.length });
      const result = await sendMail({ to: d.email, ...mail, idempotencyKey: `rdv-confirmation/${event.id}` }).catch(() => ({
        ok: false as const,
        error: "exception",
      }));
      if (!result.ok) console.error(`Confirmation rendez-vous ${event.id} : ${result.error}`);
    });
    return { ok: true, event: { id: event.id, start: slot.start, end: slot.end, location }, projet: { finitions, photos: photos.length } };
  } catch (error) {
    console.error("bookAppointment", error);
    return { ok: false, error: "La réservation n'a pas pu être enregistrée. Réessayez ou appelez-nous." };
  }
}
