import "server-only";
import { company } from "@/content/company";
import { hasPhone, site } from "@/content/site";
import { emailLogoHtml } from "@/lib/mail/brand";

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const euro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const dateFr = (d: string) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

const INK = "#0d0e0f";
const MUTED = "#5f6266";

export type QuoteEmailInput = {
  firstName: string | null;
  title: string;
  /** Numéro définitif, ou null dans l'aperçu (attribué à l'émission). */
  number: string | null;
  totalHt: number;
  totalTtc: number;
  depositRate: number;
  validUntil: string | null;
  /** Lien de signature, ou null dans l'aperçu (créé à l'émission). */
  signUrl: string | null;
  /** Message personnel du gérant (facultatif), affiché en tête. */
  message: string;
};

/**
 * E-mail d'envoi d'un devis au client : récapitulatif (montants TTC / HT, acompte, validité), bouton
 * « Consulter et signer », PDF en pièce jointe. Jamais de prix d'achat ni de marge.
 */
export function quoteEmail(q: QuoteEmailInput) {
  const hello = q.firstName ? `Bonjour ${q.firstName.slice(0, 40)},` : "Bonjour,";
  const ref = q.number ?? "(numéro attribué à l'envoi)";
  const deposit = Math.round(q.totalTtc * q.depositRate * 100) / 100;
  const signLabel = "Consulter et signer le devis";
  const contactLine = [hasPhone ? company.phone : null, company.email].filter(Boolean).join(" · ");
  const subject = `Votre devis REFIT Surface${q.number ? ` ${q.number}` : ""} — ${q.title}`;
  const paragraphs = q.message.trim() ? q.message.trim().split(/\n{2,}/) : [];

  const rows: [string, string][] = [
    ["Devis", ref],
    ["Objet", q.title],
    ["Montant TTC", euro.format(q.totalTtc)],
    ["Montant HT", euro.format(q.totalHt)],
    ...(q.depositRate > 0 ? ([[`Acompte à la signature (${Math.round(q.depositRate * 100)} %)`, euro.format(deposit)]] as [string, string][]) : []),
    ...(q.validUntil ? ([["Valable jusqu'au", dateFr(q.validUntil)]] as [string, string][]) : []),
  ];

  const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f2;font-family:Arial,Helvetica,sans-serif;color:${INK};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f2;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:4px;overflow:hidden;">
  <tr><td style="background:${INK};padding:24px 28px;">
    ${emailLogoHtml}
    <div style="width:40px;height:2px;background:#00b4ef;margin-top:14px;"></div>
  </td></tr>
  <tr><td style="padding:28px;">
    <p style="margin:0 0 14px;font-size:15px;">${escape(hello)}</p>
    ${
      paragraphs.length
        ? paragraphs.map((p) => `<p style="margin:0 0 12px;line-height:1.55;font-size:15px;">${escape(p).replace(/\n/g, "<br>")}</p>`).join("")
        : `<p style="margin:0 0 12px;line-height:1.55;font-size:15px;">Veuillez trouver ci-dessous votre devis, également joint en PDF.</p>`
    }
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px;margin:18px 0;border:1px solid #e5e5e2;border-left:3px solid #00b4ef;">
      ${rows
        .map(
          ([k, v], i) =>
            `<tr><td style="padding:9px 14px;color:${MUTED};${i ? "border-top:1px solid #f0f0ee;" : ""}">${escape(k)}</td><td style="padding:9px 14px;text-align:right;${i ? "border-top:1px solid #f0f0ee;" : ""}${k === "Montant TTC" ? "font-weight:bold;" : ""}">${escape(v)}</td></tr>`,
        )
        .join("")}
    </table>
    <p style="margin:22px 0 8px;"><a href="${escape(q.signUrl ?? site.url)}" style="display:inline-block;background:${INK};color:#ffffff;text-decoration:none;padding:13px 20px;border-radius:3px;font-size:14px;font-weight:bold;">${signLabel}</a></p>
    <p style="margin:0 0 18px;font-size:12px;color:${MUTED};">Signature en ligne sécurisée, depuis votre téléphone ou votre ordinateur. Le devis complet est aussi joint en PDF.</p>
    <p style="margin:0;font-size:14px;">Une question ? Répondez simplement à cet e-mail${hasPhone ? ` ou appelez le ${escape(company.phone)}` : ""}.</p>
    <p style="margin:14px 0 0;font-size:14px;">Arnaud Biet<br>${escape(company.name)}</p>
  </td></tr>
  <tr><td style="background:#f4f4f2;padding:16px 28px;font-size:11px;line-height:1.5;color:${MUTED};">
    ${escape(company.name)} · ${escape(company.city)}${contactLine ? ` · ${escape(contactLine)}` : ""}<br>
    Vos coordonnées sont utilisées uniquement pour ce devis et son suivi.
    <a href="${site.url}/confidentialite" style="color:${MUTED};">Politique de confidentialité</a>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [
    hello,
    "",
    ...(paragraphs.length ? paragraphs.flatMap((p) => [p, ""]) : ["Veuillez trouver ci-dessous votre devis, également joint en PDF.", ""]),
    ...rows.map(([k, v]) => `${k} : ${v}`),
    "",
    `${signLabel} : ${q.signUrl ?? "(lien créé à l'envoi)"}`,
    "",
    `Une question ? Répondez simplement à cet e-mail${hasPhone ? ` ou appelez le ${company.phone}` : ""}.`,
    "",
    "Arnaud Biet",
    company.name,
    `Politique de confidentialité : ${site.url}/confidentialite`,
  ].join("\n");

  return { subject, html, text };
}
