import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { site } from "@/content/site";
import { lireBorne } from "@/lib/http/lire-borne";
import { isRateLimited } from "@/lib/security/rate-limit";

// Échecs du simulateur signalés par le navigateur du visiteur (src/lib/simulateur/incident.ts) : écrits dans le
// journal du serveur (journalctl -u refit-surface), rien n'est enregistré ailleurs. Ni photo ni donnée personnelle :
// l'étape, le message d'erreur technique et le type d'appareil (« iPhone OS 18_2 · Version/18.2 »), jamais l'adresse IP
// ni l'identifiant complet du navigateur : rien qui permette de reconnaître un visiteur.

const schema = z.object({
  etape: z.enum(["photo-perdue", "lecture", "analyse", "plantage"]),
  message: z.string().max(300),
});

const propre = (v: string, max: number) => v.replace(/[^\p{L}\p{N}\p{P}\p{Zs}+=<>|^`~$]/gu, " ").slice(0, max);

/** Type d'appareil seulement : système et navigateur avec leur version (assez pour reproduire une panne). */
function appareil(ua: string) {
  const systeme = ua.match(/iPhone OS [\d_]+|CPU OS [\d_]+|Android [\d.]+|Windows NT [\d.]+|Mac OS X [\d_.]+|CrOS|Linux/)?.[0] ?? "système inconnu";
  const navigateur = ua.match(/CriOS\/\d+|FxiOS\/\d+|EdgiOS\/\d+|Edg\/\d+|SamsungBrowser\/\d+|Firefox\/\d+|Chrome\/\d+|Version\/[\d.]+/)?.[0] ?? "navigateur inconnu";
  return `${systeme} · ${navigateur}`;
}

export async function POST(request: NextRequest) {
  if (!site.simulateur) return new NextResponse(null, { status: 404 });
  const corps = await lireBorne(request, 2048);
  if (!corps) return new NextResponse(null, { status: 413 });
  let donnees: unknown;
  try {
    donnees = JSON.parse(new TextDecoder().decode(corps));
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const d = schema.safeParse(donnees);
  if (!d.success) return new NextResponse(null, { status: 400 });
  if (await isRateLimited("simulateurIncident")) return new NextResponse(null, { status: 429 });
  console.warn(`Simulateur, incident [${d.data.etape}] : ${propre(d.data.message, 300)} | ${appareil(request.headers.get("user-agent") ?? "")}`);
  return new NextResponse(null, { status: 204 });
}
