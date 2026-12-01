import { z } from "zod";
import { isStage, mobileAddJobPhoto, PHOTO_MAX_BYTES } from "@/lib/mobile/data";
import { fail, ok, withUser } from "@/lib/mobile/http";
import { isRateLimited } from "@/lib/security/rate-limit";

/**
 * Envoi d'une photo de chantier depuis l'application (formulaire multipart : « photo » + « stage »).
 * Taille annoncée vérifiée AVANT la lecture du corps ; type réel vérifié sur les premiers octets.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/v1/chantiers/[id]/photos">) {
  return withUser(request, async (user) => {
    const id = z.uuid().safeParse((await ctx.params).id);
    if (!id.success) return fail(404, "Chantier introuvable.");
    const announced = Number(request.headers.get("content-length") ?? NaN);
    if (!Number.isFinite(announced) || announced > PHOTO_MAX_BYTES + 64 * 1024) return fail(413, "Photo trop lourde (10 Mo maximum).");
    if (await isRateLimited("photosMobile", `compte|${user.id}`)) return fail(429, "Trop de photos envoyées, réessayez dans un moment.");

    const form = await request.formData().catch(() => null);
    const photo = form?.get("photo");
    const stage = form?.get("stage");
    if (!(photo instanceof File) || !isStage(stage)) return fail(400, "Photo ou étape manquante.");
    const result = await mobileAddJobPhoto(id.data, stage, photo);
    return "ok" in result ? ok({ ok: true }, 201) : fail(result.status, result.error);
  });
}
