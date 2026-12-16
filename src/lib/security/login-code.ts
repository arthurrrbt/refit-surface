import "server-only";
import { createHash, createHmac, randomInt } from "node:crypto";
import { env } from "@/lib/env";
import { loginCodeEmail, type CodePurpose } from "@/lib/mail/code-connexion";
import { sendMail } from "@/lib/mail/send";
import { isRateLimited } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Codes à 6 chiffres envoyés par e-mail (connexion du gérant, activation de l'accès ou mot de passe oublié).
 * Chaque code est lié à une « demande » (challenge) : la session du navigateur ou le jeton remis à l'application.
 * Les limites (5 essais, usage unique) sont appliquées par la base : fonction login_code_check.
 */
export const CODE_TTL_MINUTES = 10;

export const webChallenge = (sessionId: string) => `web:${sessionId}`;
/** Les jetons (application, cookie d'activation) ne sont jamais stockés en clair (empreinte). */
export const appChallenge = (token: string) => `app:${createHash("sha256").update(token).digest("hex")}`;
export const accessChallenge = (token: string) => `acces:${createHash("sha256").update(token).digest("hex")}`;

/** Empreinte du code, liée à sa demande : un code ne peut pas servir pour une autre demande. */
export function codeHash(challenge: string, code: string) {
  const key = env("SUPABASE_SECRET_KEY");
  if (!key) throw new Error("SUPABASE_SECRET_KEY manquante dans l'environnement");
  return createHmac("sha256", key).update(`code-connexion|${challenge}|${code}`).digest("hex");
}

/** « 482 913 », « 482-913 » → « 482913 » ; null si ce ne sont pas 6 chiffres. */
export function normalizeCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 20) return null;
  const digits = input.replace(/[\s.-]/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}

/** « arnaud@exemple.fr » → « ar••••@exemple.fr » (affiché avant la fin de la connexion). */
export function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  return `${name.slice(0, name.length > 3 ? 2 : 1)}••••@${domain}`;
}

/** Adresse qui reçoit les codes du gérant ; null si la protection n'est pas activée (ou si le compte n'est pas gérant). */
export async function codeEmailFor(userId: string): Promise<string | null> {
  const { data, error } = await createAdminClient().from("app_admins").select("code_email, code_since").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`Lecture de la protection par code impossible : ${error.message}`); // jamais « pas de code » par défaut
  return data?.code_since ? data.code_email : null;
}

/** Crée un code, l'enregistre (empreinte) et l'envoie. Remplace le code précédent de la même demande. */
export async function sendLoginCode(request: { challenge: string; userId: string; email: string; purpose: CodePurpose }): Promise<{ error?: string }> {
  // L'activation est ouverte sans mot de passe : son compteur est plus strict, et séparé pour ne pas bloquer la connexion
  if (await isRateLimited(request.purpose === "acces" ? "codeAcces" : "codeEnvoi", `compte|${request.userId}`)) return { error: "Trop de codes demandés aujourd'hui. Réessayez demain, ou refaites votre mot de passe." };
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { error } = await createAdminClient()
    .from("login_codes")
    .upsert({
      challenge: request.challenge,
      user_id: request.userId,
      email: request.email,
      code_hash: codeHash(request.challenge, code),
      attempts: 0,
      expires_at: new Date(Date.now() + CODE_TTL_MINUTES * 60_000).toISOString(),
      used_at: null,
    });
  if (error) {
    console.error("Code de connexion :", error.message);
    return { error: "Le code n'a pas pu être créé. Réessayez dans un instant." };
  }
  const sent = await sendMail({ to: request.email, ...loginCodeEmail(code, request.purpose, CODE_TTL_MINUTES) });
  return sent.ok ? {} : { error: "L'e-mail contenant le code n'a pas pu être envoyé. Réessayez dans un instant." };
}

/** Vérifie un code (compte l'essai). Renvoie le compte et l'adresse concernés, ou null. */
export async function checkLoginCode(challenge: string, code: string): Promise<{ userId: string; email: string } | null> {
  const { data, error } = await createAdminClient().rpc("login_code_check", { p_challenge: challenge, p_code_hash: codeHash(challenge, code) });
  if (error) {
    console.error("Vérification du code :", error.message);
    return null;
  }
  const row = (data as { user_id: string; email: string }[] | null)?.[0];
  return row ? { userId: row.user_id, email: row.email } : null;
}

/** « Chrome sur Windows » : nom lisible de l'appareil, affiché dans Paramètres. */
export function deviceLabel(userAgent: string | null) {
  const ua = userAgent ?? "";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\/|FxiOS/.test(ua) ? "Firefox" : /Chrome\/|CriOS/.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Navigateur";
  const system = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "appareil inconnu";
  return `${browser} sur ${system}`;
}
