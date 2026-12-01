import { z } from "zod";
import { createSession, verifyCredentials } from "@/lib/mobile/auth";
import { fail, ok, readSmallJson } from "@/lib/mobile/http";
import { isLimitReached, isRateLimited } from "@/lib/security/rate-limit";

const body = z.object({
  email: z.email().max(200),
  password: z.string().min(1).max(200),
  deviceName: z.string().trim().min(1).max(80),
});

/** Connexion de l'application : e-mail + mot de passe du gérant → jetons d'accès et de renouvellement. */
export async function POST(request: Request) {
  if (await isRateLimited("connexion")) return fail(429, "Trop de tentatives. Réessayez dans 15 minutes.");
  const parsed = body.safeParse(await readSmallJson(request));
  if (!parsed.success) return fail(400, "Saisissez une adresse e-mail et un mot de passe valides.");

  // Limite par compte (toutes connexions confondues) : seuls les ÉCHECS comptent, une connexion réussie ne coûte rien
  const accountKey = `compte|${parsed.data.email.toLowerCase()}`;
  if (await isLimitReached("connexionCompte", accountKey)) return fail(429, "Trop de tentatives. Réessayez dans une heure.");

  const user = await verifyCredentials(parsed.data.email.toLowerCase(), parsed.data.password);
  if (!user) {
    await isRateLimited("connexionCompte", accountKey); // compte l'échec
    return fail(401, "Identifiants incorrects.");
  }
  let tokens;
  try {
    tokens = await createSession(user, parsed.data.deviceName);
  } catch (error) {
    console.error("API mobile, connexion :", (error as Error).message);
    return fail(500, "Erreur du serveur, réessayez dans un instant.");
  }
  return ok({ ...tokens, user: { email: user.email } });
}
