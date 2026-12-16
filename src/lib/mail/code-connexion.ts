import "server-only";
import { company } from "@/content/company";
import { emailLogoHtml } from "@/lib/mail/brand";

const INK = "#0d0e0f";
const MUTED = "#5f6266";

export type CodePurpose = "connexion" | "acces";

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function layout(subject: string, body: string) {
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f2;font-family:Arial,Helvetica,sans-serif;color:${INK};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f2;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:4px;overflow:hidden;">
  <tr><td style="background:${INK};padding:24px 28px;">
    ${emailLogoHtml}
    <div style="width:40px;height:2px;background:#00b4ef;margin-top:14px;"></div>
  </td></tr>
  <tr><td style="padding:28px;">${body}</td></tr>
  <tr><td style="background:#f4f4f2;padding:16px 28px;font-size:11px;line-height:1.5;color:${MUTED};">${escape(company.name)} · Message automatique de l'espace gérant.</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

/** Code à usage unique. Le code n'est pas dans l'objet : il ne s'affiche pas sur un écran verrouillé. */
export function loginCodeEmail(code: string, purpose: CodePurpose, minutes: number) {
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  const subject = purpose === "connexion" ? "Votre code de connexion REFIT Surface" : "Votre code d'accès REFIT Surface";
  const intro =
    purpose === "connexion"
      ? "Saisissez ce code pour terminer votre connexion à l'espace gérant :"
      : "Saisissez ce code pour créer votre mot de passe de l'espace gérant :";
  const warning =
    purpose === "connexion"
      ? "Vous n'essayez pas de vous connecter ? Quelqu'un connaît peut-être votre mot de passe : ne donnez ce code à personne et changez le mot de passe (« Première connexion ou mot de passe oublié »)."
      : "Vous n'avez rien demandé ? Ignorez ce message et ne donnez ce code à personne.";
  const html = layout(
    subject,
    `<h1 style="margin:0 0 12px;font-size:20px;">${escape(subject)}</h1>
    <p style="margin:0 0 20px;line-height:1.5;color:${MUTED};">${escape(intro)}</p>
    <p style="margin:0 0 20px;padding:18px;background:#f4f4f2;border-left:3px solid #00b4ef;font-size:30px;font-weight:bold;letter-spacing:6px;text-align:center;">${spaced}</p>
    <p style="margin:0 0 12px;font-size:14px;">Valable ${minutes} minutes, une seule fois.</p>
    <p style="margin:0;font-size:13px;line-height:1.5;color:${MUTED};">${escape(warning)}</p>`,
  );
  const text = [intro, "", spaced, "", `Valable ${minutes} minutes, une seule fois.`, "", warning].join("\n");
  return { subject, html, text };
}

/** Avertissement après un changement de mot de passe. */
export function securityNoticeEmail(change: string) {
  const subject = "Accès REFIT Surface modifié";
  const warning = "Si ce n'est pas vous, sécurisez votre boîte e-mail, puis refaites un mot de passe depuis la page de connexion (« Première connexion ou mot de passe oublié »).";
  const html = layout(
    subject,
    `<h1 style="margin:0 0 12px;font-size:20px;">${escape(subject)}</h1>
    <p style="margin:0 0 16px;line-height:1.5;">${escape(change)}</p>
    <p style="margin:0;font-size:13px;line-height:1.5;color:${MUTED};">${escape(warning)}</p>`,
  );
  return { subject, html, text: `${change}\n\n${warning}` };
}
