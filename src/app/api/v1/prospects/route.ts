import { mobileLeads } from "@/lib/mobile/data";
import { ok, withUser } from "@/lib/mobile/http";

/** Dernières demandes reçues (50). */
export async function GET(request: Request) {
  return withUser(request, async () => ok(await mobileLeads()));
}
