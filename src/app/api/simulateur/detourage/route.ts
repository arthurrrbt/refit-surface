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

// Une photo à la fois, comme le service (un seul processus Node sur le VPS) : les autres reçoivent 409 tout de suite,
// sans être relayées ni comptées, et le simulateur réessaie. Après un refus « occupé » du service lui-même (démarrage,
// calcul expiré encore en cours), courte pause sans relais.
let enCours = false;
let pauseJusqua = 0;
const PAUSE_MS = 5_000;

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
  if (await isLimitReached("simulateurCalcul", ip)) return indisponible(429); // tri rapide, avant la lecture de la photo

  const photo = await lireBorne(request, TAILLE_MAX);
  if (!photo) return indisponible(413);
  // JPEG véritable (signature FF D8 FF) et de taille raisonnable, quoi qu'annonce l'en-tête
  if (photo.length < 1000 || photo.length > TAILLE_MAX || photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff) return indisponible(400);

  // Contrôle et prise de la place sans attente entre les deux : deux requêtes ne peuvent pas la prendre ensemble
  if (enCours || Date.now() < pauseJusqua) return indisponible(409);
  enCours = true;
  try {
    // Calcul réservé AVANT d'être lancé, de façon atomique (compteur en base) : jamais plus de 15 par heure et par
    // connexion, même avec des envois lents ou simultanés
    if (await isRateLimited("simulateurCalcul", ip)) return indisponible(429);
    const r = await fetch(`${service}/detourer?piece=${piece}`, {
      method: "POST",
      headers: { "Content-Type": "image/jpeg" },
      body: photo,
      // Pas d'arrêt quand le visiteur part : le service finirait son calcul quand même ; la place reste prise jusque-là
      signal: AbortSignal.timeout(ATTENTE_MS),
      cache: "no-store",
    });
    if (r.status === 503) {
      // Service occupé malgré tout (démarrage, calcul expiré) : le simulateur réessaiera après la pause
      pauseJusqua = Date.now() + PAUSE_MS;
      return indisponible(409);
    }
    if (!r.ok) return indisponible(500);
    const lu = reponse.safeParse(await r.json());
    if (!lu.success) {
      console.warn("Détourage serveur : réponse inattendue", lu.error.issues[0]?.message);
      return indisponible(500);
    }
    return NextResponse.json(lu.data, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    // Calcul trop long : le service le termine quand même ; on lui laisse le temps avant de relayer une autre photo
    if (e instanceof Error && e.name === "TimeoutError") pauseJusqua = Date.now() + 20_000;
    console.warn("Détourage serveur indisponible :", e instanceof Error ? e.message : e);
    return indisponible(500);
  } finally {
    enCours = false;
  }
}
