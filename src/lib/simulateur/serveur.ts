// Détourage sur le serveur de REFIT (route /api/simulateur/detourage → service services/detourage sur le VPS).
// La photo (JPEG, 1024 px de côté) est analysée puis effacée aussitôt ; seuls les contours reviennent. Tout échec
// (serveur occupé, trop lent, hors ligne) renvoie null : le simulateur garde alors l'analyse de son navigateur.

import { libererCanevas } from "./photo";
import type { ImageRGBA } from "./protocole";
import { LIBELLES, SURFACES_PAR_PIECE } from "./libelles";
import type { Piece, Point, SurfaceType, Zone } from "./types";

/** Au-delà, le visiteur a assez attendu : on garde l'analyse du navigateur. Laisse le temps d'attendre la photo
 * d'un autre visiteur (≈ 20 s) puis de calculer la sienne (≈ 20 s). */
export const ATTENTE_MAX_SERVEUR_MS = 55_000;
/** Serveur occupé par la photo d'un autre visiteur (réponse 409) : nouvel essai après ce délai. */
const REESSAI_MS = 3_000;
/** Durée d'un calcul sur le serveur : plus de nouvel essai s'il ne reste pas ce temps avant la fin de l'attente. */
const CALCUL_MS = 22_000;

/** Photo → JPEG, à faire AVANT de transférer ses pixels au calcul en arrière-plan (ils n'y sont plus lisibles ensuite). */
export function versJpeg(img: ImageRGBA, qualite = 0.88): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  return new Promise((ok, ko) =>
    c.toBlob(
      (b) => {
        libererCanevas(c);
        if (b) ok(b);
        else ko(new Error("Image illisible"));
      },
      "image/jpeg",
      qualite,
    ),
  );
}

type ZoneServeur = { type: SurfaceType; polygones: Point[][]; aire: number; confiance: number; couleur?: string };

const estPoint = (p: unknown): p is Point =>
  typeof p === "object" && p !== null && Number.isFinite((p as Point).x) && Number.isFinite((p as Point).y);

/** Réponse du serveur relue avec méfiance : un contour mal formé est écarté plutôt que de casser le simulateur. */
function lire(brut: unknown): ZoneServeur[] {
  const zones = (brut as { zones?: unknown })?.zones;
  if (!Array.isArray(zones)) return [];
  return zones.flatMap((z): ZoneServeur[] => {
    if (typeof z !== "object" || z === null) return [];
    const { type, polygones, aire, confiance, couleur } = z as Record<string, unknown>;
    if (typeof type !== "string" || !(type in LIBELLES) || !Array.isArray(polygones)) return [];
    const polys = polygones.filter((p): p is Point[] => Array.isArray(p) && p.length >= 3 && p.every(estPoint));
    if (!polys.length) return [];
    return [{
      type: type as SurfaceType,
      polygones: polys,
      aire: typeof aire === "number" ? aire : 0,
      confiance: typeof confiance === "number" ? confiance : 0.7,
      couleur: typeof couleur === "string" && /^#[0-9a-f]{6}$/i.test(couleur) ? couleur : undefined,
    }];
  });
}

/**
 * Contours des surfaces tracés par le serveur, ou null (le simulateur garde son propre résultat). `annulation` arrête
 * l'attente (autre photo choisie, analyse abandonnée).
 */
export async function detourerSurServeur(jpeg: Blob, piece: Piece, annulation?: AbortSignal): Promise<Zone[] | null> {
  // AbortController + minuteur plutôt qu'AbortSignal.timeout / AbortSignal.any, absents des anciens Safari
  const arret = new AbortController();
  const minuteur = setTimeout(() => arret.abort(), ATTENTE_MAX_SERVEUR_MS);
  const annuler = () => arret.abort();
  annulation?.addEventListener("abort", annuler, { once: true });
  if (annulation?.aborted) arret.abort();
  const debut = Date.now();
  try {
    let r: Response;
    for (;;) {
      r = await fetch(`/api/simulateur/detourage?piece=${encodeURIComponent(piece)}`, {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: jpeg,
        signal: arret.signal,
      });
      if (r.status !== 409) break;
      // Un calcul lancé trop tard serait abandonné avant sa fin : temps de serveur perdu pour le visiteur suivant
      if (Date.now() - debut + REESSAI_MS + CALCUL_MS > ATTENTE_MAX_SERVEUR_MS) return null;
      // Une photo à la fois sur le serveur : on attend son tour (dans la limite d'attente)
      await new Promise<void>((ok, ko) => {
        const t = setTimeout(ok, REESSAI_MS);
        arret.signal.addEventListener("abort", () => (clearTimeout(t), ko(new Error("annulé"))), { once: true });
      });
    }
    if (!r.ok) return null;
    const zones = lire(await r.json());
    if (!zones.length) return null;
    return zones.map((z) => ({
      id: `s-${z.type}`,
      type: z.type,
      polygones: z.polygones,
      // Emplacement provisoire : recalculé d'après la forme (avecForme) une fois les parcelles connues
      quad: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
      aire: z.aire,
      confiance: z.confiance,
      couleur: z.couleur,
    }));
  } catch {
    return null;
  } finally {
    clearTimeout(minuteur);
    annulation?.removeEventListener("abort", annuler);
  }
}

/** Surface proposée en premier : la plus utile pour la pièce (façades d'une cuisine, murs d'un salon…). */
export function zonePrincipale(zones: Zone[], piece: Piece): string | undefined {
  for (const type of SURFACES_PAR_PIECE[piece]) {
    const z = zones.find((x) => x.type === type);
    if (z) return z.id;
  }
  return zones[0]?.id;
}
