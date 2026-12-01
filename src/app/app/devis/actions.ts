"use server";

import { createHash, randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { parisDate, addDays } from "@/lib/booking/time";
import { getQuote } from "@/lib/quotes/data";
import { renderQuotePdf } from "@/lib/quotes/pdf";
import { computeLine, computeTotals, type LineInput, type PricingSettings, type Product, type QuoteTotals } from "@/lib/quotes/pricing";
import { createClient } from "@/lib/supabase/server";
import { site } from "@/content/site";
import { quoteEmail } from "@/lib/mail/devis-envoi";
import { sendMail } from "@/lib/mail/send";

const universTitles: Record<string, string> = {
  home: "Rénovation cuisine / mobilier par revêtement adhésif",
  glass: "Pose de films pour vitrages",
  pro: "Rénovation de surfaces — établissement professionnel",
  boat: "Rénovation intérieure de bateau",
  van: "Rénovation intérieure de van / camping-car",
};

/** Crée un devis brouillon à partir d'un prospect, pré-rempli avec ses surfaces. */
export async function createQuoteFromLead(formData: FormData) {
  await requireUser();
  const leadId = z.uuid().parse(formData.get("lead_id"));
  redirect(`/app/devis/${await draftQuoteForLead(leadId)}`);
}

/** Brouillon de devis pour un prospect : une ligne par surface déclarée, puis main d'œuvre et déplacement. */
async function draftQuoteForLead(leadId: string): Promise<string> {
  const supabase = await createClient();
  const [{ data: lead }, { data: settings }] = await Promise.all([
    supabase.from("leads").select("id, contact_id, univers, surfaces").eq("id", leadId).single(),
    supabase.from("settings").select("*").single(),
  ]);
  if (!lead || !settings) throw new Error("Prospect ou paramètres introuvables.");
  const s = settings as PricingSettings;

  const { data: quote, error } = await supabase
    .from("quotes")
    .insert({
      lead_id: lead.id,
      contact_id: lead.contact_id,
      univers: lead.univers,
      title: universTitles[lead.univers ?? ""] ?? "Rénovation de surfaces",
      vat_rate: s.vat_rate,
      deposit_rate: s.deposit_rate,
    })
    .select("id")
    .single();
  if (error) throw error;

  // Une ligne « revêtement » par surface déclarée, puis main d'œuvre et déplacement
  const surfaces = (lead.surfaces ?? []) as { type: string; largeur_mm: number | null; hauteur_mm: number | null; quantite: number }[];
  const inputs: LineInput[] = [
    ...surfaces.map((sf) => ({
      kind: "matiere" as const,
      product_id: "",
      description: sf.type,
      quantity: sf.largeur_mm && sf.hauteur_mm ? Math.round(((sf.largeur_mm * sf.hauteur_mm * sf.quantite) / 1_000_000) * 100) / 100 : 0,
    })),
    { kind: "main_oeuvre", description: "", days: 1 },
    ...(s.travel_fee > 0 ? [{ kind: "deplacement" as const, description: "", amount: s.travel_fee }] : []),
  ];
  await writeLines(quote.id, inputs, s, new Map());
  return quote.id as string;
}

export type NewQuoteState = { error?: string };

const optional = (max: number) => z.string().trim().max(max).optional();
const newQuoteSchema = z
  .object({
    kind: z.enum(["particulier", "professionnel"]),
    company: optional(120),
    first_name: optional(80),
    last_name: optional(80),
    email: z.union([z.email("Adresse e-mail invalide."), z.literal("")]).optional(),
    phone: optional(30),
    address: optional(200),
    postal_code: optional(10),
    city: optional(80),
    univers: z.enum(["home", "glass", "pro", "boat", "van"], { message: "Choisissez l'univers du projet." }),
    source: z.enum(["telephone", "recommandation", "prospection", "salon", "site", "autre"]),
  })
  .refine((c) => Boolean(c.last_name || c.company), { message: "Indiquez au moins le nom du client ou de l'établissement." });

/**
 * Nouveau devis sans passer par une demande du site (client qui appelle, recommandation, salon…) :
 * crée ou retrouve le contact (par e-mail), crée le prospect correspondant, puis ouvre le devis brouillon.
 * Un contact existant n'est jamais écrasé : seuls ses champs vides sont complétés.
 */
export async function createQuoteDirect(_prev: NewQuoteState, formData: FormData): Promise<NewQuoteState> {
  await requireUser();
  const parsed = newQuoteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Formulaire incomplet." };
  const c = parsed.data;
  const supabase = await createClient();
  const fields = {
    kind: c.kind,
    company: c.company || null,
    first_name: c.first_name || null,
    last_name: c.last_name || null,
    phone: c.phone || null,
    address: c.address || null,
    postal_code: c.postal_code || null,
    city: c.city || null,
  };

  let contactId: string | null = null;
  const email = c.email ? c.email.toLowerCase() : null;
  if (email) {
    const { data: existing } = await supabase.from("contacts").select("*").eq("email", email).order("created_at").limit(1).maybeSingle();
    if (existing) {
      contactId = existing.id;
      const blanks = Object.fromEntries(Object.entries(fields).filter(([k, v]) => v && !existing[k]));
      if (Object.keys(blanks).length) await supabase.from("contacts").update(blanks).eq("id", existing.id);
    }
  }
  if (!contactId) {
    const { data, error } = await supabase.from("contacts").insert({ ...fields, email, source: c.source }).select("id").single();
    if (error) return { error: "Création du client impossible." };
    contactId = data.id;
  }

  const { data: lead, error: leadError } = await supabase
    .from("leads")
    .insert({ contact_id: contactId, univers: c.univers, status: "qualifie", source: c.source })
    .select("id")
    .single();
  if (leadError) return { error: "Création du prospect impossible." };

  redirect(`/app/devis/${await draftQuoteForLead(lead.id)}`);
}

const lineSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("matiere"), product_id: z.string(), description: z.string().max(300), quantity: z.number().min(0).max(100000) }),
  z.object({ kind: z.literal("main_oeuvre"), description: z.string().max(300), days: z.number().min(0).max(1000) }),
  z.object({ kind: z.literal("deplacement"), description: z.string().max(300), amount: z.number().min(0).max(100000) }),
  z.object({
    kind: z.literal("libre"),
    description: z.string().min(1).max(300),
    quantity: z.number().min(0).max(100000),
    unit: z.string().max(20),
    unit_price: z.number().min(-100000).max(100000),
  }),
]);

const saveSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().max(200),
  notes: z.string().trim().max(3000),
  lines: z.array(lineSchema).max(60),
});

export type SaveQuoteResult = { ok: true; totals: QuoteTotals } | { ok: false; error: string };

async function writeLines(quoteId: string, inputs: LineInput[], settings: PricingSettings, products: Map<string, Product>) {
  const supabase = await createClient();
  const computed = inputs.map((l) => computeLine(l, products, settings));
  const { data: quote } = await supabase.from("quotes").select("vat_rate, deposit_rate").eq("id", quoteId).single();
  const totals = computeTotals(computed, quote?.vat_rate ?? settings.vat_rate, quote?.deposit_rate ?? settings.deposit_rate);

  const { error: delError } = await supabase.from("quote_lines").delete().eq("quote_id", quoteId);
  if (delError) throw delError;
  if (computed.length) {
    const { error } = await supabase.from("quote_lines").insert(
      computed.map((l, position) => ({
        quote_id: quoteId,
        position,
        kind: l.kind,
        product_id: l.product_id,
        description: l.description,
        quantity: l.quantity,
        unit: l.unit,
        unit_price_ht: l.unit_price_ht,
        cost_ht: l.cost_ht,
        details: l.details,
      })),
    );
    if (error) throw error;
  }
  const { error } = await supabase
    .from("quotes")
    .update({ total_ht: totals.total_ht, total_ttc: totals.total_ttc, total_cost_ht: totals.cost_ht, labour_days: totals.labour_days })
    .eq("id", quoteId);
  if (error) throw error;
  return totals;
}

/** Enregistre le contenu d'un devis brouillon ; les montants sont recalculés côté serveur. */
export async function saveQuote(input: z.input<typeof saveSchema>): Promise<SaveQuoteResult> {
  await requireUser();
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Devis invalide." };
  const { id, title, notes, lines } = parsed.data;

  const supabase = await createClient();
  const [{ data: quote }, { data: settings }, { data: products }] = await Promise.all([
    supabase.from("quotes").select("status").eq("id", id).single(),
    supabase.from("settings").select("*").single(),
    supabase.from("products").select("*"),
  ]);
  if (!quote) return { ok: false, error: "Devis introuvable." };
  if (quote.status !== "brouillon") return { ok: false, error: "Ce devis a déjà été envoyé : repassez-le en brouillon pour le modifier." };

  const { error } = await supabase.from("quotes").update({ title: title || null, notes: notes || null }).eq("id", id);
  if (error) return { ok: false, error: "Enregistrement impossible." };
  const totals = await writeLines(
    id,
    lines as LineInput[],
    settings as PricingSettings,
    new Map(((products ?? []) as Product[]).map((p) => [p.id, p])),
  );
  refresh();
  return { ok: true, totals };
}

/**
 * Émet le devis : numéro définitif, dates, PDF figé dans le stockage, empreinte SHA-256
 * et lien de signature personnel. Le devis n'est plus modifiable ensuite.
 */
/**
 * Émission d'un devis brouillon : numéro définitif, dates, PDF figé (empreinte), lien de signature.
 * Renvoie le PDF (pour l'e-mail) ; null si le devis n'est plus un brouillon.
 */
async function issueQuote(id: string): Promise<{ pdf: Uint8Array } | null> {
  const supabase = await createClient();
  const [{ data: current }, { data: settings }] = await Promise.all([
    supabase.from("quotes").select("status, number, total_ht").eq("id", id).single(),
    supabase.from("settings").select("quote_validity_days").single(),
  ]);
  if (!current || current.status !== "brouillon") return null;
  if (!current.total_ht) throw new Error("Le devis est vide.");

  let number = current.number as string | null;
  if (!number) {
    const { data, error } = await supabase.rpc("next_document_number", { p_kind: "devis" });
    if (error) throw error;
    number = data as string;
  }
  const today = parisDate();
  await supabase
    .from("quotes")
    .update({ number, issued_at: today, valid_until: addDays(today, settings?.quote_validity_days ?? 30) })
    .eq("id", id);

  const quote = await getQuote(id);
  if (!quote) throw new Error("Devis introuvable.");
  const pdf = await renderQuotePdf(quote);
  const path = `devis/${number}.pdf`;
  const { error: uploadError } = await supabase.storage.from("documents").upload(path, pdf, { contentType: "application/pdf", upsert: true });
  if (uploadError) throw uploadError;

  const { error } = await supabase
    .from("quotes")
    .update({
      status: "envoye",
      sent_at: new Date().toISOString(),
      pdf_path: path,
      pdf_sha256: createHash("sha256").update(pdf).digest("hex"),
      sign_token: randomBytes(24).toString("hex"),
    })
    .eq("id", id);
  if (error) throw error;
  if (quote.lead_id) await supabase.from("leads").update({ status: "devis_envoye" }).eq("id", quote.lead_id).in("status", ["nouveau", "qualifie", "rdv"]);
  return { pdf: new Uint8Array(pdf) };
}

/** Émet le devis sans l'envoyer par e-mail (envoi par Outlook ou remise en main propre). */
export async function sendQuote(formData: FormData) {
  await requireUser();
  await issueQuote(z.uuid().parse(formData.get("id")));
  refresh();
}

// ─── Envoi du devis par e-mail (Resend), après aperçu et confirmation ─────────

const lowerFirst = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** Message proposé par défaut, personnalisé avec le devis (le gérant peut le modifier avant l'envoi). */
function defaultQuoteMessage(title: string | null, resend: boolean) {
  const objet = title ? ` pour la ${lowerFirst(title)}` : "";
  return resend
    ? `Je me permets de vous renvoyer mon devis${objet}. N'hésitez pas à me contacter si vous avez des questions ou souhaitez ajuster une finition.`
    : `Suite à notre échange, voici mon devis${objet}. Je reste à votre disposition pour toute question ou pour ajuster une finition.`;
}

export type QuoteEmailPreview = { ok: true; to: string; subject: string; html: string; message: string } | { ok: false; error: string };

/** Aperçu exact de l'e-mail (numéro et lien de signature remplacés par un repère tant que le devis n'est pas émis). */
export async function previewQuoteEmail(id: string, message: string | null): Promise<QuoteEmailPreview> {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Devis introuvable." };
  const quote = await getQuote(id);
  if (!quote) return { ok: false, error: "Devis introuvable." };
  const to = quote.contacts?.email;
  if (!to) return { ok: false, error: "Ce client n'a pas d'adresse e-mail : ajoutez-la sur sa fiche prospect avant l'envoi." };
  let validUntil = quote.valid_until;
  if (!validUntil) {
    const { data: settings } = await (await createClient()).from("settings").select("quote_validity_days").single();
    validUntil = addDays(parisDate(), settings?.quote_validity_days ?? 30);
  }
  const text = (message ?? defaultQuoteMessage(quote.title, quote.status !== "brouillon")).slice(0, 2000);
  const mail = quoteEmail({
    firstName: quote.contacts?.first_name ?? null,
    title: quote.title ?? "Rénovation de surfaces",
    number: quote.number,
    totalHt: quote.total_ht,
    totalTtc: quote.total_ttc,
    depositRate: quote.deposit_rate ?? 0,
    validUntil,
    signUrl: quote.sign_token ? `${site.url}/signature/${quote.sign_token}` : null,
    message: text,
  });
  return { ok: true, to, subject: mail.subject, html: mail.html, message: text };
}

export type QuoteEmailResult = { ok: true; to: string } | { ok: false; error: string };

/**
 * Bouton « Confirmer » de l'aperçu : émet le devis s'il est encore en brouillon, puis l'envoie par e-mail
 * avec le PDF joint et le lien de signature. Pour un devis déjà émis : simple renvoi (relance).
 */
export async function emailQuote(id: string, message: string): Promise<QuoteEmailResult> {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Devis introuvable." };
  const supabase = await createClient();
  const before = await getQuote(id);
  if (!before) return { ok: false, error: "Devis introuvable." };
  const to = before.contacts?.email;
  if (!to) return { ok: false, error: "Ce client n'a pas d'adresse e-mail." };
  if (before.status !== "brouillon" && before.status !== "envoye") return { ok: false, error: "Ce devis n'est plus à envoyer (signé, refusé ou expiré)." };

  let pdf: Uint8Array;
  if (before.status === "brouillon") {
    const issued = await issueQuote(id);
    if (!issued) return { ok: false, error: "Le devis n'est plus un brouillon." };
    pdf = issued.pdf;
  } else {
    const { data } = before.pdf_path ? await supabase.storage.from("documents").download(before.pdf_path) : { data: null };
    if (!data) return { ok: false, error: "PDF du devis introuvable." };
    pdf = new Uint8Array(await data.arrayBuffer());
  }

  const quote = await getQuote(id);
  if (!quote?.number || !quote.sign_token) return { ok: false, error: "Émission incomplète, réessayez." };
  const text = message.slice(0, 2000);
  const mail = quoteEmail({
    firstName: quote.contacts?.first_name ?? null,
    title: quote.title ?? "Rénovation de surfaces",
    number: quote.number,
    totalHt: quote.total_ht,
    totalTtc: quote.total_ttc,
    depositRate: quote.deposit_rate ?? 0,
    validUntil: quote.valid_until,
    signUrl: `${site.url}/signature/${quote.sign_token}`,
    message: text,
  });
  const result = await sendMail({
    to,
    ...mail,
    attachments: [{ filename: `Devis ${quote.number} - REFIT Surface.pdf`, content: pdf, contentType: "application/pdf" }],
    // Double clic sur « Confirmer » : Resend n'envoie qu'une fois le même message pendant 24 h
    idempotencyKey: `devis-envoi/${quote.id}/${quote.number}/${createHash("sha256").update(text).digest("hex").slice(0, 16)}`,
  });
  refresh();
  if (!result.ok) {
    console.error(`Envoi du devis ${quote.number} : ${result.error}`);
    return {
      ok: false,
      error: before.status === "brouillon" ? "Devis émis, mais l'e-mail n'est pas parti. Réessayez avec « Envoyer par e-mail »." : "L'e-mail n'est pas parti, réessayez.",
    };
  }
  return { ok: true, to };
}

/** Repasse un devis envoyé (non signé) en brouillon : le lien de signature est désactivé. */
export async function reopenQuote(formData: FormData) {
  await requireUser();
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createClient();
  await supabase
    .from("quotes")
    .update({ status: "brouillon", sign_token: null, pdf_sha256: null })
    .eq("id", id)
    .in("status", ["envoye", "refuse", "expire"]);
  refresh();
}

export async function markQuoteRefused(formData: FormData) {
  await requireUser();
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("quotes").update({ status: "refuse", sign_token: null }).eq("id", id).eq("status", "envoye");
  refresh();
}
