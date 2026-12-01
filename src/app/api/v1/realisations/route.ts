import { mobileProjects } from "@/lib/mobile/data";
import { ok, withUser } from "@/lib/mobile/http";

/** Réalisations de la galerie (publiées ou non). */
export async function GET(request: Request) {
  return withUser(request, async () => ok(await mobileProjects()));
}
