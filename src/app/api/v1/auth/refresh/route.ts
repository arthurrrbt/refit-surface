import { z } from "zod";
import { rotateSession } from "@/lib/mobile/auth";
import { fail, ok, readSmallJson } from "@/lib/mobile/http";
import { isRateLimited } from "@/lib/security/rate-limit";

const body = z.object({ refreshToken: z.string().min(20).max(200) });

/** Renouvellement : l'application échange son jeton de renouvellement contre une nouvelle paire de jetons. */
export async function POST(request: Request) {
  if (await isRateLimited("jeton")) return fail(429, "Trop de tentatives. Réessayez plus tard.");
  const parsed = body.safeParse(await readSmallJson(request));
  if (!parsed.success) return fail(400, "Requête invalide.");
  const tokens = await rotateSession(parsed.data.refreshToken);
  return tokens ? ok(tokens) : fail(401, "Session expirée : reconnectez-vous.");
}
