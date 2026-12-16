"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { approveSession } from "@/lib/security/access";
import { checkLoginCode, codeEmailFor, normalizeCode, sendLoginCode, webChallenge } from "@/lib/security/login-code";
import { isRateLimited } from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "./next-path";

export type SignInState = { error?: string };
export type CodeState = { error?: string; info?: string };

const credentials = z.object({
  email: z.email(),
  password: z.string().min(1),
});

/** Étape 1 : e-mail et mot de passe. Si la protection est active, un code part par e-mail et l'étape 2 le demande. */
export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const parsed = credentials.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Saisissez une adresse e-mail et un mot de passe valides." };
  // Anti force brute : limite par IP du visiteur (les appels à Supabase partent tous de l'IP du serveur)
  if (await isRateLimited("connexion")) return { error: "Trop de tentatives. Réessayez dans 15 minutes." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Identifiants incorrects." };

  const next = safeNextPath(formData.get("next"));
  const pending = await currentSession();
  if (!pending) return { error: "Connexion impossible. Réessayez." };
  const email = await codeEmailFor(pending.id);
  if (email) {
    // La session ouverte ici n'a aucun droit tant que le code n'est pas validé (is_admin() renvoie faux)
    const sent = await sendLoginCode({ challenge: webChallenge(pending.sessionId), userId: pending.id, email, purpose: "connexion" });
    if (sent.error) return { error: sent.error };
    redirect(`/connexion/code${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  }
  redirect(next ?? "/app");
}

/** Compte et session du cookie, sans vérifier le code : réservé aux étapes de connexion. */
async function currentSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  return claims?.session_id ? { id: claims.sub, sessionId: String(claims.session_id) } : null;
}

/** Étape 2 : code reçu par e-mail. */
export async function verifyCode(_prev: CodeState, formData: FormData): Promise<CodeState> {
  if (await isRateLimited("codeVerif")) return { error: "Trop de tentatives. Réessayez dans 15 minutes." };
  const session = await currentSession();
  if (!session) redirect("/connexion");
  const code = normalizeCode(formData.get("code"));
  if (!code) return { error: "Saisissez les 6 chiffres du code." };
  const valid = await checkLoginCode(webChallenge(session.sessionId), code);
  if (!valid || valid.userId !== session.id) return { error: "Code incorrect ou expiré. Après 5 essais, demandez un nouveau code." };
  await approveSession(session);
  redirect(safeNextPath(formData.get("next")) ?? "/app");
}

export async function resendCode(): Promise<CodeState> {
  if (await isRateLimited("codeVerif")) return { error: "Trop de tentatives. Réessayez dans 15 minutes." };
  const session = await currentSession();
  if (!session) redirect("/connexion");
  const email = await codeEmailFor(session.id);
  if (!email) redirect("/app");
  const sent = await sendLoginCode({ challenge: webChallenge(session.sessionId), userId: session.id, email, purpose: "connexion" });
  return sent.error ? { error: sent.error } : { info: "Nouveau code envoyé. Le précédent n'est plus valable." };
}
