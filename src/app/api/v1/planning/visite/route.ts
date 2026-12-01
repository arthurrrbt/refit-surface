import { z } from "zod";
import { mobileSetVisitDone } from "@/lib/mobile/data";
import { fail, ok, readSmallJson, withUser } from "@/lib/mobile/http";

const body = z.object({ id: z.uuid(), done: z.boolean() });

/** Coche ou décoche « visite faite » sur un rendez-vous. */
export async function POST(request: Request) {
  return withUser(request, async () => {
    const parsed = body.safeParse(await readSmallJson(request));
    if (!parsed.success) return fail(400, "Requête invalide.");
    return (await mobileSetVisitDone(parsed.data.id, parsed.data.done)) ? ok({ ok: true }) : fail(404, "Rendez-vous introuvable.");
  });
}
