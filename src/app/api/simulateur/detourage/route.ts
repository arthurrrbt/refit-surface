import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { site } from "@/content/site";
import { env } from "@/lib/env";
import { lireBorne } from "@/lib/http/lire-borne";
import { clientIp, isLimitReached, isRateLimited } from "@/lib/security/rate-limit";
import { LIBELLES, PIECES } from "@/lib/simulateur/libelles";

// Détourage du simulateur sur le serveur : relais vers le service local services/detourage (127.0.0.1, même machine).
// La photo n'est jamais enregistrée : elle passe en mémoire au service, qui l'oublie dès les contours calculés.
// Toute réponse autre que 200 laisse le simulateur sur l'analyse de son navigateur (aucun message d'erreur au visiteur).

const TAILLE_MAX = 3 * 1024 * 1024;
const ATTENTE_MS = 38_000;

const point = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });
const reponse = z.object({
  zones: z
    .array(
      z.object({
        type: z.enum(Object.keys(LIBELLES) as [string, ...string[]]),
        polygones: z.array(z.array(point).min(3).max(5000)).min(1).max(400),
        aire: z.number().min(0).max(1),
        confiance: z.number().min(0).max(1),
        couleur: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
      }),
    )
    .max(20),
  dureeMs: z.number().optional(),
});

// Jamais 502 / 503 / 504 : Caddy remplace ces réponses par la page de maintenance (et refuse alors le POST en 405).
// Le simulateur traite tout échec de la même façon : il garde son propre résultat.
const indisponible = (status = 500) => NextResponse.json({ zones: [] }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  if (!site.simulateur) return NextResponse.json({ zones: [] }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const service = env("DETOURAGE_URL");
  if (!service) return indisponible();

  const piece = request.nextUrl.searchParams.get("piece") ?? "cuisine";
  if (!Object.hasOwn(PIECES, piece)) return indisponible(400);
  if (request.headers.get("content-type") !== "image/jpeg") return indisponible(415);
  const annoncee = Number(request.headers.get("content-length") ?? 0);
  if (annoncee > TAILLE_MAX) return indisponible(413);
  // Deux limites : les appels (réessais compris) et les calculs réellement lancés, seuls coûteux
  const ip = await clientIp();
  if (await isRateLimited("simulateurServeur", ip)) return indisponible(429);
  if (await isLimitReached("simulateurCalcul", ip)) return indisponible(429);

  const photo = await lireBorne(request, TAILLE_MAX);
  if (!photo) return indisponible(413);
  // JPEG véritable (signature FF D8 FF) et de taille raisonnable, quoi qu'annonce l'en-tête
  if (photo.length < 1000 || photo.length > TAILLE_MAX || photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff) return indisponible(400);

  // Tout passage au service compte comme un calcul (abandon et expiration compris), sauf son refus immédiat « occupé »
  let calculLance = true;
  try {
    const r = await fetch(`${service}/detourer?piece=${piece}`, {
      method: "POST",
      headers: { "Content-Type": "image/jpeg" },
      body: photo,
      // Visiteur parti (autre photo, page fermée) : on cesse d'attendre le service
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(ATTENTE_MS)]),
      cache: "no-store",
    });
    // 503 du service = la photo d'un autre visiteur est en cours : 409, que le simulateur réessaie quelques secondes après
    if (r.status === 503) calculLance = false;
    if (!r.ok) return indisponible(r.status === 503 ? 409 : 500);
    const lu = reponse.safeParse(await r.json());
    if (!lu.success) {
      console.warn("Détourage serveur : réponse inattendue", lu.error.issues[0]?.message);
      return indisponible(500);
    }
    return NextResponse.json(lu.data, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.warn("Détourage serveur indisponible :", e instanceof Error ? e.message : e);
    return indisponible(500);
  } finally {
    if (calculLance) await isRateLimited("simulateurCalcul", ip);
  }
}
