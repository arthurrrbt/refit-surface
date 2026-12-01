import { z } from "zod";
import { mobileJob } from "@/lib/mobile/data";
import { fail, ok, withUser } from "@/lib/mobile/http";

/** Détail d'un chantier avec ses photos. */
export async function GET(request: Request, ctx: RouteContext<"/api/v1/chantiers/[id]">) {
  return withUser(request, async () => {
    const id = z.uuid().safeParse((await ctx.params).id);
    if (!id.success) return fail(404, "Chantier introuvable.");
    const job = await mobileJob(id.data);
    return job ? ok(job) : fail(404, "Chantier introuvable.");
  });
}
