import "server-only";
import { company } from "@/content/company";
import { hasPhone, site } from "@/content/site";
import { buildIcs } from "@/lib/booking/ics";
import { emailLogoHtml } from "@/lib/mail/brand";

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const INK = "#0d0e0f";
const MUTED = "#5f6266";
const TZ = "Europe/Paris";

/** « lundi 8 décembre » (heure de Paris). */
const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));

/** « 9 h », « 14 h 30 » (heure de Paris). */
function hourLabel(iso: string) {
  const [h, m] = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date(iso))
    .split(":");
  return `${Number(h)} h${m === "00" ? "" : ` ${m}`}`;
}

/** Ce que le client peut préparer avant la visite (affiché tel quel dans l'e-mail). */
const preparation: string[] = [
  "Dégagez l’accès aux surfaces à rénover : façades, meubles, vitrages, parois ou hublots.",
  "Libérez les abords : plan de travail, objets posés, rideaux ou stores devant les vitres.",
  "Repérez ce que vous souhaitez rénover, et notez vos questions sur les finitions.",
  "Pour un bateau, un van ou un local, prévoyez l’accès et une personne sur place pour nous accueillir.",
];

/** finitions : relues dans le catalogue du simulateur (jamais un texte saisi) ; photos : nombre de photos jointes. */
export type RdvConfirmation = {
  eventId: string;
  firstName: string;
  start: string;
  end: string;
  location: string;
  finitions?: { libelle: string; nom: string; reference: string }[];
  photos?: number;
};

/**
 * Confirmation envoyée au client après la réservation d'un rendez-vous sur le site.
 * Le message libre du client n'est volontairement pas recopié (l'e-mail ne doit pas pouvoir relayer
 * un contenu saisi par un tiers) ; l'adresse l'est, car le client doit pouvoir la vérifier.
 */
export function rdvConfirmationEmail(r: RdvConfirmation) {
  const firstName = r.firstName.slice(0, 40);
  const location = r.location.slice(0, 200);
  const when = `${dayLabel(r.start)} à ${hourLabel(r.start)}`;
  const contactLine = [hasPhone ? company.phone : null, company.email].filter(Boolean).join(" · ");
  const changeLine = hasPhone
    ? `Pour déplacer ou annuler, répondez à cet e-mail ou appelez le ${company.phone}.`
    : "Pour déplacer ou annuler, répondez simplement à cet e-mail.";

  const finitions = (r.finitions ?? []).slice(0, 8);
  const nbPhotos = r.photos ?? 0;
  const lignePhotos = nbPhotos ? `${nbPhotos} photo${nbPhotos > 1 ? "s" : ""} jointe${nbPhotos > 1 ? "s" : ""} à votre demande : Arnaud les aura sous les yeux pour la visite.` : "";

  const subject = `Votre rendez-vous REFIT Surface du ${when}`;

  const ics = buildIcs([
    {
      uid: `rdv-${r.eventId}@refitsurface.fr`,
      start: r.start,
      end: r.end,
      summary: "Visite & métrage — REFIT Surface",
      location,
      description: `Rendez-vous avec Arnaud Biet, REFIT Surface. ${changeLine}`,
    },
  ]);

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
    <h1 style="margin:0 0 12px;font-size:20px;">Merci ${escape(firstName)}, votre rendez-vous est confirmé</h1>
    <p style="margin:0 0 20px;line-height:1.5;color:${MUTED};">Visite et métrage d'environ une heure, avec Arnaud Biet.</p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:15px;border:1px solid #e5e5e2;border-left:3px solid #00b4ef;">
      <tr><td style="padding:12px 14px 4px;color:${MUTED};font-size:12px;letter-spacing:1px;">DATE</td></tr>
      <tr><td style="padding:0 14px 10px;font-weight:bold;">${escape(when.charAt(0).toUpperCase() + when.slice(1))}</td></tr>
      <tr><td style="padding:4px 14px 4px;color:${MUTED};font-size:12px;letter-spacing:1px;">ADRESSE</td></tr>
      <tr><td style="padding:0 14px 12px;">${escape(location)}</td></tr>
    </table>
    ${
      finitions.length || nbPhotos
        ? `<h2 style="margin:28px 0 8px;font-size:15px;">Votre projet</h2>
    ${
      finitions.length
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px;">
      ${finitions
        .map(
          (f) => `<tr><td style="padding:6px 0;border-bottom:1px solid #eeeeec;color:${MUTED};width:40%;">${escape(f.libelle)}</td><td style="padding:6px 0;border-bottom:1px solid #eeeeec;"><strong>${escape(f.nom)}</strong><br><span style="font-size:12px;color:${MUTED};">${escape(f.reference)}</span></td></tr>`,
        )
        .join("")}
    </table>`
        : ""
    }
    ${lignePhotos ? `<p style="margin:10px 0 0;font-size:13px;color:${MUTED};">${escape(lignePhotos)}</p>` : ""}`
        : ""
    }
    <p style="margin:10px 0 0;font-size:13px;color:${MUTED};">Le fichier joint « rendez-vous-refit-surface.ics » ajoute ce rendez-vous à votre agenda (Google, Outlook, iPhone).</p>

    ${
      preparation.length
        ? `<h2 style="margin:28px 0 8px;font-size:15px;">Pour préparer la visite</h2>
    <ul style="margin:0;padding-left:20px;line-height:1.6;font-size:14px;color:${MUTED};">
      ${preparation.map((p) => `<li>${escape(p)}</li>`).join("")}
    </ul>`
        : ""
    }

    <p style="margin:24px 0 0;font-size:14px;">${escape(changeLine)}</p>
    <p style="margin:8px 0 0;font-size:14px;">Arnaud Biet — ${escape(company.name)}</p>
  </td></tr>
  <tr><td style="background:#f4f4f2;padding:16px 28px;font-size:11px;line-height:1.5;color:${MUTED};">
    ${escape(company.name)} · ${escape(company.city)}${contactLine ? ` · ${escape(contactLine)}` : ""}<br>
    Vous recevez cet e-mail car un rendez-vous a été réservé avec cette adresse sur notre site. Si ce n'est pas vous, répondez-nous pour l'annuler.
    <a href="${site.url}/confidentialite" style="color:${MUTED};">Politique de confidentialité</a>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [
    `Merci ${firstName}, votre rendez-vous est confirmé.`,
    "",
    `Date : ${when}`,
    `Adresse : ${location}`,
    "Visite et métrage d'environ une heure, avec Arnaud Biet.",
    ...(finitions.length || nbPhotos ? ["", "Votre projet :", ...finitions.map((f) => `- ${f.libelle} : ${f.nom} (${f.reference})`), ...(lignePhotos ? [lignePhotos] : [])] : []),
    "Le fichier joint ajoute ce rendez-vous à votre agenda.",
    ...(preparation.length ? ["", "Pour préparer la visite :", ...preparation.map((p) => `- ${p}`)] : []),
    "",
    changeLine,
    "",
    `Arnaud Biet — ${company.name}`,
    `Politique de confidentialité : ${site.url}/confidentialite`,
  ].join("\n");

  return {
    subject,
    html,
    text,
    attachments: [{ filename: "rendez-vous-refit-surface.ics", content: ics, contentType: "text/calendar; charset=utf-8; method=PUBLISH" }],
  };
}
