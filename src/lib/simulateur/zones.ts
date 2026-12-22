// Outils communs sur les surfaces : cases de la carte couvertes par chaque surface, points d'ancrage pour le détourage
// précis, accord entre une proposition du modèle et une surface repérée par l'analyse.
//
// Une surface = une base facultative (parcelles de l'analyse) + des éléments détourés par le modèle, appliqués dans
// l'ordre : chaque élément est ajouté à la surface (une porte, un pan de mur) ou retiré d'elle (le four, un torchon).

import { quadGrille } from "./analyse";
import type { CarteParcelles, Point, Quad, Zone } from "./types";

const GRILLE = 256; // résolution des masques du détourage
const COTE = 1024; // carré de travail du modèle

/** Une proposition du modèle ramenée à une grille w × h (1 = dedans). */
export function grillePiece(logits: Float32Array, lw: number, lh: number, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  const fx = (lw / COTE) * GRILLE, fy = (lh / COTE) * GRILLE;
  for (let y = 0; y < h; y++) {
    const gy = Math.min(GRILLE - 1, Math.floor(((y + 0.5) / h) * fy));
    for (let x = 0; x < w; x++) {
      const gx = Math.min(GRILLE - 1, Math.floor(((x + 0.5) / w) * fx));
      out[y * w + x] = logits[gy * GRILLE + gx] > 0 ? 1 : 0;
    }
  }
  return out;
}

/** Cases de la carte couvertes par une surface (1 = dedans), sans tenir compte des autres surfaces. */
export function grilleZone(carte: CarteParcelles, z: Zone): Uint8Array {
  const { largeur: w, hauteur: h, etiquettes } = carte;
  const out = new Uint8Array(w * h);
  if (z.parcelles?.length) {
    const p = new Set(z.parcelles);
    for (let i = 0; i < w * h; i++) if (p.has(etiquettes[i])) out[i] = 1;
  }
  const d = z.detoure;
  if (d) {
    for (const piece of d.pieces) {
      const g = grillePiece(piece.masques[piece.niveau] ?? piece.masques[0], d.lw, d.lh, w, h);
      for (let i = 0; i < w * h; i++) if (g[i]) out[i] = piece.retire ? 0 : 1;
    }
  }
  return out;
}

/**
 * Numéro de la surface (index dans zones) qui couvre chaque point de la carte, -1 sinon.
 * Les surfaces détourées au toucher passent devant les autres (elles sont plus précises et voulues par le visiteur),
 * comme au rendu.
 */
export function appartenance(carte: CarteParcelles, zones: Zone[]): Int16Array {
  const n = carte.largeur * carte.hauteur;
  const out = new Int16Array(n).fill(-1);
  const ordre = zones.map((z, k) => ({ z, k })).sort((a, b) => Number(Boolean(a.z.detoure)) - Number(Boolean(b.z.detoure)));
  for (const { z, k } of ordre) {
    const g = grilleZone(carte, z);
    for (let i = 0; i < n; i++) if (g[i]) out[i] = k;
  }
  return out;
}

/** Perspective et part de la photo d'une surface, d'après ses cases sur la carte. */
export function formeGrille(grille: Uint8Array, w: number, h: number): { quad: Quad; aire: number } {
  let n = 0;
  for (let i = 0; i < w * h; i++) n += grille[i];
  return { quad: quadGrille(w, h, (i) => grille[i] === 1), aire: n / (w * h) };
}

/**
 * Proposition retenue par défaut après un toucher : la plus sûre selon le modèle, et jamais une proposition plus
 * étendue que `plafond` (part de la photo) s'il en existe une autre — elle engloberait souvent toute la pièce.
 * À sûreté presque égale : la plus serrée pour un ajout (rien ne déborde, le visiteur peut toujours « élargir »),
 * la plus large pour un retrait (on veut enlever l'objet entier — le four, pas seulement sa vitre).
 */
export function niveauParDefaut(scores: number[], aires: number[], { plafond = 0.5, large = false } = {}): number {
  const permis = scores.map((_, i) => i).filter((i) => aires[i] <= plafond);
  const candidats = permis.length ? permis : scores.map((_, i) => i);
  const max = Math.max(...candidats.map((i) => scores[i]));
  const proches = candidats.filter((i) => scores[i] >= max - 0.02);
  return proches.reduce((a, b) => ((large ? aires[b] > aires[a] : aires[b] < aires[a]) ? b : a));
}

// ─── Répartition des éléments de la segmentation automatique entre les surfaces ───

/** Couleur RVB (0-255) → Lab (CIE 1976, blanc D65) : les distances y suivent à peu près la perception. */
export function versLab([r, g, b]: [number, number, number]): [number, number, number] {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const R = lin(r), G = lin(g), B = lin(b);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

/** Écart de couleur ΔE*ab : moins de 10, même teinte à l'œil ; plus de 20, deux matières différentes. */
export const ecartCouleur = (a: [number, number, number], b: [number, number, number]) => {
  const p = versLab(a), q = versLab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};

export type ElementSurface = { logits: Float32Array; point: Point; couleur: [number, number, number]; aire: number; grain: number };

export type Repartition = {
  /** Pour chaque surface (index dans zones) : éléments retenus et part de la surface qu'ils couvrent */
  parZone: Map<number, { elements: ElementSurface[]; couverture: number }>;
  /** Morceaux d'une autre couleur trouvés dans une surface de l'analyse : ils deviennent des surfaces à part */
  nouvelles: { base: number; elements: ElementSurface[] }[];
  /** Surfaces presque entièrement couvertes par les éléments d'une autre : c'était le même objet, coupé par l'analyse */
  absorbees: number[];
};

type Candidat = { e: ElementSurface; g: Uint8Array; cases: number };

/**
 * Sol : touche le bas de la photo, centré dans le bas, et s'élargit vers le bas (perspective d'un plan horizontal vu
 * de haut). Un bas de placard touche aussi le bas, mais garde la même largeur. REFIT n'habille pas les sols.
 */
function estUnSol(g: Uint8Array, w: number, h: number): boolean {
  let n = 0, sy = 0, yMin = h, yMax = -1;
  for (let i = 0; i < w * h; i++) {
    if (!g[i]) continue;
    const y = Math.floor(i / w);
    n++;
    sy += y;
    if (y < yMin) yMin = y;
    if (y > yMax) yMax = y;
  }
  if (!n || yMax < h - 2 || sy / n / h < 0.65) return false;
  const largeur = (y0: number, y1: number) => {
    let x0 = w, x1 = -1;
    for (let y = y0; y <= y1; y++) {
      for (let x = 0; x < w; x++) {
        if (!g[y * w + x]) continue;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
      }
    }
    return x1 >= x0 ? x1 - x0 + 1 : 0;
  };
  const bande = Math.max(1, Math.round((yMax - yMin) * 0.15));
  const haut = largeur(yMin, yMin + bande), bas = largeur(yMax - bande, yMax);
  return haut > 0 && bas >= haut * 1.25 && bas >= w * 0.3;
}

/**
 * Chaque élément va à la surface de l'analyse qui en contient la majorité (vote). Dans une surface, l'élément le plus
 * grand donne l'apparence de référence. Puis :
 *  - un élément bien plus « chargé » que la référence (boutons, vitre, reflets : un four, un micro-ondes) n'est pas
 *    habillé, même de couleur proche ;
 *  - les éléments sont regroupés par couleur (ΔE ≤ 14 de proche en proche) : le groupe principal reste la surface ;
 *    un autre groupe assez grand devient une surface à part (l'analyse avait mêlé deux matières), un petit est un
 *    objet posé devant (vaisselle, ustensiles) et n'est pas habillé ;
 *  - un groupe qui a la forme d'un sol est écarté.
 * Les éléments sont disjoints : aucun débordement d'une surface sur l'autre.
 */
export function repartir(carte: CarteParcelles, zones: Zone[], elements: ElementSurface[], lw: number, lh: number): Repartition {
  const { largeur: w, hauteur: h } = carte;
  const n = w * h;
  const appart = appartenance(carte, zones);
  const candidats = new Map<number, Candidat[]>();
  for (const e of elements) {
    const g = grillePiece(e.logits, lw, lh, w, h);
    const votes = new Map<number, number>();
    let cases = 0;
    for (let i = 0; i < n; i++) {
      if (!g[i]) continue;
      cases++;
      if (appart[i] >= 0) votes.set(appart[i], (votes.get(appart[i]) ?? 0) + 1);
    }
    if (!cases) continue;
    let k = -1, v = 0;
    for (const [kk, vv] of votes) {
      if (vv > v) {
        k = kk;
        v = vv;
      }
    }
    // Majorité dans la surface ; ou bonne part dedans sans déborder sur une autre surface : l'élément complète alors
    // une surface que l'analyse avait mal délimitée (portes laissées hors de toute surface)
    let autres = 0;
    for (const [kk, vv] of votes) if (kk !== k) autres += vv;
    if (k < 0 || (v / cases < 0.5 && !(v / cases >= 0.2 && autres / cases <= 0.15))) continue;
    if (!candidats.has(k)) candidats.set(k, []);
    candidats.get(k)!.push({ e, g, cases });
  }
  const parZone: Repartition["parZone"] = new Map();
  const nouvelles: Repartition["nouvelles"] = [];
  const couvertes: Uint8Array[] = [];
  const grilleDe = (liste: Candidat[]) => {
    const g = new Uint8Array(n);
    for (const c of liste) for (let i = 0; i < n; i++) if (c.g[i]) g[i] = 1;
    return g;
  };
  for (const [k, liste] of candidats) {
    const z = zones[k];
    if (z.detoure || !z.parcelles?.length) continue; // surface déjà détourée (au toucher) : on n'y touche pas
    liste.sort((a, b) => b.cases - a.cases);
    // Les éléments en forme de sol sont écartés d'emblée (avant de choisir la référence)
    // (seulement pour un « mur » ou une surface indéterminée : une rangée de placards bas vue en biais s'élargit aussi vers le bas)
    const solPossible = z.type === "murs" || z.type === "autre";
    const horsSol = solPossible ? liste.filter((c) => !estUnSol(c.g, w, h)) : liste;
    if (!horsSol.length) continue;
    const ref = horsSol[0];
    const calmes = horsSol.filter((c) => c === ref || c.e.grain <= Math.max(ref.e.grain * 1.8, ref.e.grain + 10));
    // Ce qui est écarté (sol, appareils, objets) ne compte pas contre la couverture de la surface
    const ecartes = liste.filter((c) => !calmes.includes(c));
    // Groupes de couleur (liaison simple)
    const groupes: Candidat[][] = [];
    for (const c of calmes) {
      const proches = groupes.filter((gr) => gr.some((x) => ecartCouleur(x.e.couleur, c.e.couleur) <= 14));
      if (!proches.length) groupes.push([c]);
      else {
        const fusion = proches.flat().concat(c);
        for (const gr of proches) groupes.splice(groupes.indexOf(gr), 1);
        groupes.push(fusion);
      }
    }
    const taille = (gr: Candidat[]) => gr.reduce((t, c) => t + c.cases, 0);
    const sansSol = groupes.filter((gr) => !solPossible || !estUnSol(grilleDe(gr), w, h)).sort((a, b) => taille(b) - taille(a));
    if (!sansSol.length) continue;
    const zoneG = grilleZone(carte, z);
    let total = 0;
    for (let i = 0; i < n; i++) total += zoneG[i];
    const principal = sansSol[0];
    // La part de la surface occupée par les sols et les autres matières n'est pas comptée contre la couverture
    const exclus = grilleDe(groupes.filter((gr) => gr !== principal).flat().concat(ecartes));
    const gp = grilleDe(principal);
    let utile = 0, couvert = 0;
    for (let i = 0; i < n; i++) {
      if (!zoneG[i] || (exclus[i] && !gp[i])) continue;
      utile++;
      if (gp[i]) couvert++;
    }
    parZone.set(k, { elements: principal.map((c) => c.e), couverture: utile ? couvert / utile : 0 });
    couvertes.push(gp);
    for (const gr of sansSol.slice(1)) {
      if (taille(gr) < total * 0.12) continue; // petit : un objet posé devant
      nouvelles.push({ base: k, elements: gr.map((c) => c.e) });
      couvertes.push(grilleDe(gr));
    }
  }
  // Absorption : une surface que les éléments retenus d'AUTRES surfaces recouvrent à 70 % ou plus
  const absorbees: number[] = [];
  zones.forEach((z, k) => {
    if (parZone.has(k) || z.detoure || !z.parcelles?.length) return;
    const zoneG = grilleZone(carte, z);
    let total = 0, pris = 0;
    for (let i = 0; i < n; i++) {
      if (!zoneG[i]) continue;
      total++;
      if (couvertes.some((g) => g[i])) pris++;
    }
    if (total && pris >= total * 0.7) absorbees.push(k);
  });
  return { parZone, nouvelles, absorbees };
}
