import { z } from "zod";
import { createSession, isAdmin } from "@/lib/mobile/auth";
import { fail, ok, readSmallJson } from "@/lib/mobile/http";
import { appChallenge, checkLoginCode, normalizeCode } from "@/lib/security/login-code";
import { isRateLimited } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

const body = z.object({
  challenge: z.string().min(20).max(200),
  code: z.string().max(20),
  deviceName: z.string().trim().min(1).max(80),
});

/** Deuxième étape de la connexion de l'application : code reçu par e-mail → jetons d'accès et de renouvellement. */
export async function POST(request: Request) {
  if (await isRateLimited("codeVerif")) return fail(429, "Trop de tentatives. Réessayez dans 15 minutes.");
  const parsed = body.safeParse(await readSmallJson(request));
  const code = parsed.success ? normalizeCode(parsed.data.code) : null;
  if (!parsed.success || !code) return fail(400, "Saisissez les 6 chiffres du code.");
  const valid = await checkLoginCode(appChallenge(parsed.data.challenge), code);
  if (!valid || !(await isAdmin(valid.userId))) return fail(401, "Code incorrect ou expiré.");
  try {
    const { data } = await createAdminClient().auth.admin.getUserById(valid.userId);
    if (!data.user?.email) return fail(401, "Compte introuvable.");
    const user = { id: valid.userId, email: data.user.email };
    return ok({ ...(await createSession(user, parsed.data.deviceName)), user: { email: user.email } });
  } catch (error) {
    console.error("API mobile, code :", (error as Error).message);
    return fail(500, "Erreur du serveur, réessayez dans un instant.");
  }
}
