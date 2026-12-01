import { mobileJobs } from "@/lib/mobile/data";
import { ok, withUser } from "@/lib/mobile/http";

/** Liste des chantiers (en cours et planifiés d'abord). */
export async function GET(request: Request) {
  return withUser(request, async () => ok(await mobileJobs()));
}
