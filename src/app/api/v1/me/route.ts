import { ok, withUser } from "@/lib/mobile/http";

/** Profil de l'utilisateur connecté (sert aussi à vérifier que la session est valide). */
export async function GET(request: Request) {
  return withUser(request, async (user) => ok({ email: user.email }));
}
