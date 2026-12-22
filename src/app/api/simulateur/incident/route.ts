import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { site } from "@/content/site";
import { lireBorne } from "@/lib/http/lire-borne";
import { isRateLimited } from "@/lib/security/rate-limit";

// Échecs du simulateur signalés par le navigateur du visiteur (src/lib/simulateur/incident.ts) : écrits dans le
// journal du serveur (journalctl -u refit-surface), rien n'est enregistré ailleurs. Ni photo ni donnée personnelle :
// l'étape, le message d'erreur technique et le modèle de navigateur, nettoyés et tronqués.

const schema = z.object({
  etape: z.enum(["photo-perdue", "lecture", "analyse"]),
  message: z.string().max(300),
});

const propre = (v: string, max: number) => v.replace(/[^\p{L}\p{N}\p{P}\p{Zs}+=<>|^`~$]/gu, " ").slice(0, max);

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
  console.warn(`Simulateur, incident [${d.data.etape}] : ${propre(d.data.message, 300)} | ${propre(request.headers.get("user-agent") ?? "?", 180)}`);
  return new NextResponse(null, { status: 204 });
}
