"use server";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { securityNoticeEmail } from "@/lib/mail/code-connexion";
import { sendMail } from "@/lib/mail/send";
import { approveSession, revokeAllDevices } from "@/lib/security/access";
import { accessChallenge, checkLoginCode, normalizeCode, sendLoginCode } from "@/lib/security/login-code";
import { clientIp, ipBucket, isRateLimited } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Activation d'un accès gérant (première connexion) et mot de passe oublié, en trois étapes :
 * adresse e-mail → code reçu → création et confirmation du mot de passe.
 * Le parcours est lié au navigateur par un cookie (jeton aléatoire), dont la base ne garde que l'empreinte.
 */
export type ActivationState = { step: "email" | "code" | "password"; email?: string; error?: string };

const COOKIE = "refit_acces";
const COOKIE_SECONDS = 30 * 60;
/** Temps laissé pour créer le mot de passe après la validation du code. */
const PASSWORD_MINUTES = 15;

const EXPIRED: ActivationState = { step: "email", error: "Demande expirée. Recommencez avec votre adresse e-mail." };

const passwords = z
  .object({
    password: z.string().min(12, "12 caractères au minimum.").refine((p) => Buffer.byteLength(p) <= 72, "Mot de passe trop long (72 caractères au maximum)."),
    confirmation: z.string(),
  })
  .refine((p) => p.password === p.confirmation, "Les deux mots de passe ne sont pas identiques.");

async function challengeFromCookie() {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? accessChallenge(token) : null;
}

/** Étape 1. La réponse est la même que l'adresse ait un accès ou non : on ne révèle pas qui est gérant. */
export async function requestCode(_prev: ActivationState, formData: FormData): Promise<ActivationState> {
  const parsed = z.email().max(200).safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { step: "email", error: "Saisissez une adresse e-mail valide." };
  if (await isRateLimited("connexion")) return { step: "email", error: "Trop de tentatives. Réessayez dans 15 minutes." };

  const email = parsed.data;
  // Même message que l'adresse ait un accès ou non
  const visitor = `${ipBucket(await clientIp())}|${email}`.replaceAll(":", "-");
  if (await isRateLimited("codeAccesVisiteur", visitor)) return { step: "email", email, error: "Trop de codes demandés pour cette adresse aujourd'hui. Réessayez demain." };
  const token = randomBytes(32).toString("base64url");
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/connexion", maxAge: COOKIE_SECONDS });

  // Après la réponse : la durée d'envoi ne trahit pas non plus l'existence de l'accès
  after(async () => {
    const { data, error } = await createAdminClient().from("app_admins").select("user_id").eq("code_email", email).not("code_since", "is", null).maybeSingle();
    if (error) console.error("Activation, recherche de l'accès :", error.message);
    if (!data) return;
    const sent = await sendLoginCode({ challenge: accessChallenge(token), userId: data.user_id, email, purpose: "acces" });
    if (sent.error) console.error("Activation, envoi du code :", sent.error);
  });
  return { step: "code", email };
}

/** Étape 2 : code reçu par e-mail. */
export async function confirmCode(prev: ActivationState, formData: FormData): Promise<ActivationState> {
  const stay: ActivationState = { step: "code", email: prev.email };
  if (await isRateLimited("codeVerif")) return { ...stay, error: "Trop de tentatives. Réessayez dans 15 minutes." };
  const challenge = await challengeFromCookie();
  if (!challenge) return EXPIRED;
  const code = normalizeCode(formData.get("code"));
  if (!code) return { ...stay, error: "Saisissez les 6 chiffres du code." };
  if (!(await checkLoginCode(challenge, code))) return { ...stay, error: "Code incorrect ou expiré. Après 5 essais, redemandez un code." };
  return { step: "password", email: prev.email };
}

/** Étape 3 : création du mot de passe, puis ouverture de l'espace gérant. */
export async function createPassword(prev: ActivationState, formData: FormData): Promise<ActivationState> {
  const stay: ActivationState = { step: "password", email: prev.email };
  if (await isRateLimited("codeVerif")) return { ...stay, error: "Trop de tentatives. Réessayez dans 15 minutes." };
  const challenge = await challengeFromCookie();
  if (!challenge) return EXPIRED;
  const parsed = passwords.safeParse({ password: formData.get("password"), confirmation: formData.get("confirmation") });
  if (!parsed.success) return { ...stay, error: parsed.error.issues[0].message };

  // La preuve vient de la base (code validé par CE navigateur il y a moins de 15 minutes), jamais du formulaire
  const db = createAdminClient();
  const { data: grant } = await db
    .from("login_codes")
    .select("user_id, email")
    .eq("challenge", challenge)
    .gt("used_at", new Date(Date.now() - PASSWORD_MINUTES * 60_000).toISOString())
    .maybeSingle();
  if (!grant) return EXPIRED;
  const { data: admin } = await db.from("app_admins").select("activated_at").eq("user_id", grant.user_id).eq("code_email", grant.email).maybeSingle();
  if (!admin) return EXPIRED; // accès retiré entre-temps

  const { error } = await db.auth.admin.updateUserById(grant.user_id, { email: grant.email, password: parsed.data.password, email_confirm: true });
  if (error) {
    console.error("Activation, mot de passe :", error.message);
    return { ...stay, error: "Ce mot de passe a été refusé. Choisissez-en un autre, plus long ou moins courant." };
  }
  await db.from("login_codes").delete().eq("challenge", challenge); // usage unique
  await revokeAllDevices(grant.user_id); // un mot de passe refait coupe tout ce qui était connecté
  await db.from("app_admins").update({ activated_at: admin.activated_at ?? new Date().toISOString() }).eq("user_id", grant.user_id);
  (await cookies()).delete({ name: COOKIE, path: "/connexion" });
  if (admin.activated_at) after(() => sendMail({ to: grant.email, ...securityNoticeEmail("Le mot de passe de votre espace gérant vient d'être changé. Tous vos appareils ont été déconnectés.") }));

  // Le code vient d'être validé : on ouvre la session sans en redemander un
  const supabase = await createClient();
  const { data, error: signInError } = await supabase.auth.signInWithPassword({ email: grant.email, password: parsed.data.password });
  const claims = signInError || !data.session ? null : (await supabase.auth.getClaims()).data?.claims;
  if (!claims?.session_id) redirect("/connexion");
  await approveSession({ id: claims.sub, sessionId: String(claims.session_id) });
  redirect("/app");
}
