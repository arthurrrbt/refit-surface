import "server-only";
import { randomInt } from "node:crypto";
import { galleryPublicUrl } from "@/lib/gallery-shared";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Lectures et écritures de l'application mobile (/api/v1). Appelées UNIQUEMENT après withUser()
 * (jeton de l'application vérifié + compte gérant) : la clé serveur est donc utilisée ici sans autre contrôle.
 * Les réponses ne contiennent que ce que les écrans affichent.
 */

type Contact = { company: string | null; first_name: string | null; last_name: string | null; phone: string | null; city: string | null } | null;
const contactName = (c: Contact) => c?.company || [c?.first_name, c?.last_name].filter(Boolean).join(" ") || "Client";

/** Planning : 60 prochains jours + visites passées (60 jours) pas encore cochées « visite faite ». */
export async function mobilePlanning() {
  const db = createAdminClient();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const in60 = new Date(today.getTime() + 60 * 864e5);
  const ago60 = new Date(today.getTime() - 60 * 864e5);
  const fields = "id, kind, title, starts_at, ends_at, location, booked_online, done_at, leads(univers, contacts(phone))";
  const [upcoming, toConfirm] = await Promise.all([
    db.from("events").select(fields).gte("ends_at", today.toISOString()).lte("starts_at", in60.toISOString()).order("starts_at"),
    db.from("events").select(fields).in("kind", ["visite", "metrage"]).is("done_at", null).lt("ends_at", today.toISOString()).gte("starts_at", ago60.toISOString()).order("starts_at", { ascending: false }),
  ]);
  if (upcoming.error) throw upcoming.error;
  if (toConfirm.error) throw toConfirm.error;
  const shape = (e: Record<string, unknown>) => {
    const lead = e.leads as { univers: string | null; contacts: { phone: string | null } | null } | null;
    return {
      id: e.id as string,
      kind: e.kind as string,
      title: e.title as string,
      startsAt: e.starts_at as string,
      endsAt: e.ends_at as string,
      location: e.location as string | null,
      bookedOnline: e.booked_online as boolean,
      done: Boolean(e.done_at),
      univers: lead?.univers ?? null,
      phone: lead?.contacts?.phone ?? null,
    };
  };
  return { upcoming: (upcoming.data ?? []).map(shape), toConfirm: (toConfirm.data ?? []).map(shape) };
}

/** Coche / décoche « visite faite » (visites et métrages seulement). Faux si le rendez-vous n'existe pas. */
export async function mobileSetVisitDone(id: string, done: boolean) {
  const { data, error } = await createAdminClient()
    .from("events")
    .update({ done_at: done ? new Date().toISOString() : null })
    .eq("id", id)
    .in("kind", ["visite", "metrage"])
    .select("id")
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

/** Demandes reçues (50 plus récentes). */
export async function mobileLeads() {
  const { data, error } = await createAdminClient()
    .from("leads")
    .select("id, univers, status, created_at, contacts(company, first_name, last_name, city, phone)")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []).map((l) => {
    const c = l.contacts as unknown as Contact;
    return { id: l.id, name: contactName(c), city: c?.city ?? null, phone: c?.phone ?? null, univers: l.univers, status: l.status, createdAt: l.created_at };
  });
}

/** Chantiers (non terminés d'abord) avec leur nombre de photos. */
export async function mobileJobs() {
  const { data, error } = await createAdminClient()
    .from("jobs")
    .select("id, title, univers, status, address, start_date, end_date, contacts(company, first_name, last_name, city, phone), lead_photos(count)")
    .order("start_date", { ascending: true, nullsFirst: true })
    .limit(200);
  if (error) throw error;
  const order = { en_cours: 0, planifie: 1, a_planifier: 2, termine: 3 } as Record<string, number>;
  return (data ?? [])
    .map((j) => {
      const c = j.contacts as unknown as Contact;
      return {
        id: j.id,
        title: j.title,
        univers: j.univers,
        status: j.status,
        address: j.address,
        startDate: j.start_date,
        endDate: j.end_date,
        client: contactName(c),
        city: c?.city ?? null,
        phone: c?.phone ?? null,
        photoCount: (j.lead_photos as unknown as { count: number }[])[0]?.count ?? 0,
      };
    })
    .sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
}

/** Un chantier et ses photos (adresses d'affichage signées, valables 1 heure). */
export async function mobileJob(id: string) {
  const db = createAdminClient();
  const { data: job, error } = await db
    .from("jobs")
    .select("id, title, univers, status, address, start_date, end_date, notes, contacts(company, first_name, last_name, city, phone)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!job) return null;
  const { data: photos, error: photosError } = await db.from("lead_photos").select("id, stage, storage_path, created_at").eq("job_id", id).order("created_at");
  if (photosError) throw photosError;
  const rows = photos ?? [];
  const { data: urls } = rows.length ? await db.storage.from("lead-photos").createSignedUrls(rows.map((p) => p.storage_path), 3600) : { data: [] };
  const c = job.contacts as unknown as Contact;
  return {
    id: job.id,
    title: job.title,
    univers: job.univers,
    status: job.status,
    address: job.address,
    startDate: job.start_date,
    endDate: job.end_date,
    notes: job.notes,
    client: contactName(c),
    city: c?.city ?? null,
    phone: c?.phone ?? null,
    photos: rows.map((p, i) => ({ id: p.id, stage: p.stage as "avant" | "pendant" | "apres" | null, url: urls?.[i]?.signedUrl ?? null, createdAt: p.created_at })),
  };
}

export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
const STAGES = ["avant", "pendant", "apres"] as const;
export type Stage = (typeof STAGES)[number];
export const isStage = (v: unknown): v is Stage => typeof v === "string" && (STAGES as readonly string[]).includes(v);

/** Type réel de l'image d'après ses premiers octets (le nom ou le type annoncé par le téléphone ne font pas foi). */
function imageType(bytes: Uint8Array): { ext: string; mime: string } | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { ext: "png", mime: "image/png" };
  const ascii = (a: number, b: number) => String.fromCharCode(...bytes.slice(a, b));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
  return null;
}

/**
 * Ajoute une photo à un chantier : même emplacement et même enregistrement que l'espace gérant du site
 * (stockage privé « lead-photos », chantiers/<id>/<étape>-<horodatage>-<n>.<ext>, ligne lead_photos).
 */
export async function mobileAddJobPhoto(jobId: string, stage: Stage, file: File): Promise<{ ok: true } | { error: string; status: number }> {
  if (file.size > PHOTO_MAX_BYTES) return { error: "Photo trop lourde (10 Mo maximum).", status: 413 };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = imageType(bytes);
  if (!type) return { error: "Format de photo non reconnu (JPEG, PNG ou WebP).", status: 415 };

  const db = createAdminClient();
  const { data: job } = await db.from("jobs").select("id, lead_id").eq("id", jobId).maybeSingle();
  if (!job) return { error: "Chantier introuvable.", status: 404 };

  const path = `chantiers/${job.id}/${stage}-${Date.now()}-${randomInt(1000, 9999)}.${type.ext}`;
  const { error: upload } = await db.storage.from("lead-photos").upload(path, bytes, { contentType: type.mime, upsert: false });
  if (upload) return { error: "Envoi de la photo impossible, réessayez.", status: 502 };
  const { error } = await db.from("lead_photos").insert({ job_id: job.id, lead_id: job.lead_id, stage, storage_path: path });
  if (error) {
    await db.storage.from("lead-photos").remove([path]); // pas de fichier orphelin
    return { error: "Enregistrement de la photo impossible.", status: 500 };
  }
  return { ok: true };
}

/** Réalisations (galerie du site), publiées ou non, avec leurs photos avant / après. */
export async function mobileProjects() {
  const { data, error } = await createAdminClient()
    .from("gallery_projects")
    .select("id, slug, title, univers, city, description, before_path, after_path, published, published_at, created_at")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((p) => ({
    id: p.id,
    title: p.title,
    univers: p.univers,
    city: p.city,
    description: p.description,
    published: p.published,
    beforeUrl: p.before_path ? galleryPublicUrl(p.before_path) : null,
    afterUrl: p.after_path ? galleryPublicUrl(p.after_path) : null,
    url: p.published ? `/realisations?univers=${p.univers}` : null,
  }));
}
