import { mobilePlanning } from "@/lib/mobile/data";
import { ok, withUser } from "@/lib/mobile/http";

/** Planning de l'application : 60 prochains jours et visites passées à confirmer. */
export async function GET(request: Request) {
  return withUser(request, async () => ok(await mobilePlanning()));
}
