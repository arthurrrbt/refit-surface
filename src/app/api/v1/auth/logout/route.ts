import { revokeSession } from "@/lib/mobile/auth";
import { ok, withUser } from "@/lib/mobile/http";

/** Déconnexion : la session de cet appareil est révoquée côté serveur. */
export async function POST(request: Request) {
  return withUser(request, async (user) => {
    await revokeSession(user.sessionId);
    return ok({ ok: true });
  });
}
