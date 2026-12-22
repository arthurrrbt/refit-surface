// Analyse d'une photo de pièce, entièrement dans le navigateur (aucun envoi, aucun modèle téléchargé) :
//  1. découpage en « parcelles » de couleur homogène (superpixels SLIC) ;
//  2. fusion des parcelles voisines qui se ressemblent → grandes surfaces ;
//  3. reconnaissance des surfaces (façades, crédence, plan de travail, murs…) par leur forme, leur place et leur texture ;
//  4. lecture du style : couleurs dominantes, clair/sombre, chaud/froid, lumière.
// Code pur (tableaux de nombres) : il tourne dans un Web Worker et peut être testé hors navigateur.

import type { Analyse, CarteParcelles, Piece, Point, Quad, StylePhoto, SurfaceType, Zone } from "./types";
import { LIBELLES, PIECES, SURFACES_PAR_PIECE } from "./libelles";

export type ImageRGBA = { width: number; height: number; data: Uint8ClampedArray };
export type Progression = (etape: string, part: number) => void;

// ─── Couleurs : sRGB → Lab (distances proches de la perception) ───

const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
const fLab = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

export function versLab(img: ImageRGBA) {
  const n = img.width * img.height;
  const L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
  const d = img.data;
  for (let i = 0; i < n; i++) {
    const r = LIN[d[i * 4]], g = LIN[d[i * 4 + 1]], b = LIN[d[i * 4 + 2]];
    const x = fLab((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
    const y = fLab(r * 0.2126 + g * 0.7152 + b * 0.0722);
    const z = fLab((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
    L[i] = 116 * y - 16;
    A[i] = 500 * (x - y);
    B[i] = 200 * (y - z);
  }
  return { L, A, B };
}

export function labVersHex(l: number, a: number, b: number): string {
  const fy = (l + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = (t: number) => (t * t * t > 0.008856 ? t * t * t : (t - 16 / 116) / 7.787);
  const x = inv(fx) * 0.95047, y = inv(fy), z = inv(fz) * 1.08883;
  const lin = [x * 3.2406 - y * 1.5372 - z * 0.4986, -x * 0.9689 + y * 1.8758 + z * 0.0415, x * 0.0557 - y * 0.204 + z * 1.057];
  return (
    "#" +
    lin
      .map((c) => {
        const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(c, 0), 1 / 2.4) - 0.055;
        return Math.round(Math.min(1, Math.max(0, s)) * 255)
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}

// ─── 1. Superpixels SLIC ───

function slic(L: Float32Array, A: Float32Array, B: Float32Array, w: number, h: number, K: number, m: number, iterations: number) {
  const n = w * h;
  const S = Math.max(4, Math.sqrt(n / K));
  const cl: number[] = [], ca: number[] = [], cb: number[] = [], cx: number[] = [], cy: number[] = [];
  const grad = (x: number, y: number) => {
    const i = y * w + x;
    return Math.abs(L[i + 1] - L[i - 1]) + Math.abs(L[i + w] - L[i - w]);
  };
  for (let y = S / 2; y < h; y += S) {
    for (let x = S / 2; x < w; x += S) {
      // Germe déplacé vers le point le plus calme de son voisinage (évite de démarrer sur un bord)
      let bx = Math.round(x), by = Math.round(y), best = Infinity;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = Math.min(w - 2, Math.max(1, Math.round(x) + dx)), yy = Math.min(h - 2, Math.max(1, Math.round(y) + dy));
          const g = grad(xx, yy);
          if (g < best) { best = g; bx = xx; by = yy; }
        }
      }
      const i = by * w + bx;
      cl.push(L[i]); ca.push(A[i]); cb.push(B[i]); cx.push(bx); cy.push(by);
    }
  }
  const k = cl.length;
  const labels = new Int32Array(n).fill(-1);
  const dist = new Float32Array(n);
  const poids = (m / S) * (m / S);
  const sl = new Float64Array(k), sa = new Float64Array(k), sb = new Float64Array(k), sx = new Float64Array(k), sy = new Float64Array(k), sc = new Float64Array(k);
  for (let it = 0; it < iterations; it++) {
    dist.fill(Infinity);
    for (let c = 0; c < k; c++) {
      const x0 = Math.max(0, Math.floor(cx[c] - S)), x1 = Math.min(w, Math.ceil(cx[c] + S));
      const y0 = Math.max(0, Math.floor(cy[c] - S)), y1 = Math.min(h, Math.ceil(cy[c] + S));
      for (let y = y0; y < y1; y++) {
        const dy = y - cy[c];
        for (let x = x0; x < x1; x++) {
          const i = y * w + x;
          const dl = L[i] - cl[c], da = A[i] - ca[c], db = B[i] - cb[c], dx = x - cx[c];
          const D = dl * dl + da * da + db * db + (dx * dx + dy * dy) * poids;
          if (D < dist[i]) { dist[i] = D; labels[i] = c; }
        }
      }
    }
    sl.fill(0); sa.fill(0); sb.fill(0); sx.fill(0); sy.fill(0); sc.fill(0);
    for (let i = 0; i < n; i++) {
      const c = labels[i];
      if (c < 0) continue;
      sl[c] += L[i]; sa[c] += A[i]; sb[c] += B[i]; sx[c] += i % w; sy[c] += (i / w) | 0; sc[c]++;
    }
    for (let c = 0; c < k; c++) {
      if (!sc[c]) continue;
      cl[c] = sl[c] / sc[c]; ca[c] = sa[c] / sc[c]; cb[c] = sb[c] / sc[c]; cx[c] = sx[c] / sc[c]; cy[c] = sy[c] / sc[c];
    }
  }
  // Connexité : chaque parcelle doit être d'un seul tenant ; les miettes rejoignent une voisine
  const final = new Int32Array(n).fill(-1);
  const file = new Int32Array(n);
  const minTaille = Math.max(4, (S * S) / 4);
  let suivant = 0;
  for (let i = 0; i < n; i++) {
    if (final[i] >= 0) continue;
    const lab = labels[i];
    let tete = 0, queue = 0, voisine = -1;
    file[queue++] = i;
    final[i] = suivant;
    while (tete < queue) {
      const p = file[tete++];
      const x = p % w, y = (p / w) | 0;
      for (let v = 0; v < 4; v++) {
        const q = v === 0 ? (x > 0 ? p - 1 : -1) : v === 1 ? (x < w - 1 ? p + 1 : -1) : v === 2 ? (y > 0 ? p - w : -1) : y < h - 1 ? p + w : -1;
        if (q < 0) continue;
        if (final[q] < 0 && labels[q] === lab) { final[q] = suivant; file[queue++] = q; }
        else if (final[q] >= 0 && final[q] !== suivant) voisine = final[q];
      }
    }
    if (queue < minTaille && voisine >= 0) for (let j = 0; j < queue; j++) final[file[j]] = voisine;
    else suivant++;
  }
  return { etiquettes: final, nombre: suivant };
}

// ─── 2. Statistiques et fusion des parcelles ───

type Stats = {
  n: number; l: number; a: number; b: number; l2: number;
  x: number; y: number; x0: number; x1: number; y0: number; y1: number;
  gx: number; gy: number;
};

const nouvellesStats = (): Stats => ({ n: 0, l: 0, a: 0, b: 0, l2: 0, x: 0, y: 0, x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, gx: 0, gy: 0 });

function cumuler(s: Stats, t: Stats) {
  s.n += t.n; s.l += t.l; s.a += t.a; s.b += t.b; s.l2 += t.l2; s.x += t.x; s.y += t.y; s.gx += t.gx; s.gy += t.gy;
  s.x0 = Math.min(s.x0, t.x0); s.x1 = Math.max(s.x1, t.x1); s.y0 = Math.min(s.y0, t.y0); s.y1 = Math.max(s.y1, t.y1);
}

function ecartCouleur(s: Stats, t: Stats) {
  const dl = s.l / s.n - t.l / t.n, da = s.a / s.n - t.a / t.n, db = s.b / s.n - t.b / t.n;
  return Math.sqrt(dl * dl + da * da + db * db);
}

/** Écart-type de la luminosité : une surface unie a un écart faible, un carrelage ou une vue par la fenêtre un écart fort. */
const ecartTypeL = (s: Stats) => Math.sqrt(Math.max(0, s.l2 / s.n - (s.l / s.n) ** 2));

// ─── 3. Reconnaissance des surfaces ───

// Libellés et surfaces par pièce : dans ./libelles (léger, partagé avec le serveur et la prise de rendez-vous)
export { LIBELLES, PIECES, SURFACES_PAR_PIECE } from "./libelles";

type Region = {
  id: number;
  stats: Stats;
  parcelles: number[];
  // valeurs relatives (0 à 1)
  aire: number; cx: number; cy: number; x0: number; x1: number; y0: number; y1: number;
  L: number; a: number; b: number; ecartL: number; verticalite: number; texture: number;
};

function decrireRegion(id: number, s: Stats, parcelles: number[], w: number, h: number): Region {
  const g = s.gx + s.gy + 1e-6;
  return {
    id, stats: s, parcelles,
    aire: s.n / (w * h),
    cx: s.x / s.n / w, cy: s.y / s.n / h,
    x0: s.x0 / w, x1: (s.x1 + 1) / w, y0: s.y0 / h, y1: (s.y1 + 1) / h,
    L: s.l / s.n, a: s.a / s.n, b: s.b / s.n,
    ecartL: ecartTypeL(s),
    verticalite: s.gx / g,
    texture: g / s.n,
  };
}

/** Scores de chaque type pour une région (le plus haut l'emporte). Règles simples, lisibles et ajustables. */
function scorer(r: Region, toutes: Region[]): Partial<Record<SurfaceType | "sol" | "plafond", number>> {
  const bw = r.x1 - r.x0, bh = r.y1 - r.y0;
  const remplissage = r.aire / Math.max(1e-6, bw * bh);
  const allongement = bw / Math.max(1e-6, bh);
  const chroma = Math.hypot(r.a, r.b);
  const s: Partial<Record<SurfaceType | "sol" | "plafond", number>> = {};

  // Sol et plafond : jamais proposés (le film ne s'y pose pas), mais il faut les reconnaître pour les écarter
  if (r.y1 > 0.97 && r.cy > 0.75 && r.y0 > 0.6 && bw > 0.35) s.sol = 0.9;
  if (r.y0 < 0.03 && r.cy < 0.14 && bh < 0.3 && allongement > 2) s.plafond = 0.8;

  // Vitrage : très lumineux, souvent détaillé (vue extérieure) ou bleuté
  // (une surface blanche unie, comme un plan de travail clair, a peu de détails : elle n'est pas prise pour une vitre)
  if (r.L > 74 && r.cy < 0.7 && r.aire < 0.25 && (r.ecartL > 9 || (r.L > 88 && r.ecartL > 5)))
    s.vitrage = 0.35 + (r.ecartL > 9 ? 0.3 : 0) + (r.b < 2 ? 0.15 : 0) + (r.L > 88 ? 0.45 : r.L > 82 ? 0.15 : 0);

  // Plan de travail : bande fine et horizontale à mi-hauteur
  if (bh < 0.14 && bw > 0.22 && allongement > 3.5 && r.cy > 0.33 && r.cy < 0.82) s["plan-de-travail"] = 0.55 + Math.min(0.3, (allongement - 3.5) / 20);
  // Plan vu de biais (en L, en perspective) : bande à mi-hauteur où dominent les lignes horizontales
  else if (r.cy > 0.45 && r.cy < 0.8 && r.verticalite < 0.42 && bw > 0.3 && bh < 0.35) s["plan-de-travail"] = 0.5;

  // Crédence : bande horizontale au-dessus d'un plan de travail
  if (allongement > 1.6 && r.cy > 0.18 && r.cy < 0.62 && bh < 0.4 && r.y0 > 0.04) {
    const plan = toutes.find((t) => t !== r && t.y1 - t.y0 < 0.14 && t.x1 - t.x0 > 0.22 && Math.abs(t.y0 - r.y1) < 0.08 && t.x0 < r.x1 && t.x1 > r.x0);
    s.credence = 0.3 + (plan ? 0.4 : 0) + (r.ecartL > 6 ? 0.1 : 0);
  }

  // Façades de placards : rectangles marqués par des joints verticaux, en haut ou en bas
  if (r.aire > 0.015 && r.aire < 0.5) {
    const haut = r.cy < 0.45, bas = r.cy > 0.5;
    // (une texture très chargée trahit plutôt une vue extérieure, un carrelage ou des objets)
    if (haut || bas) s.facades = 0.25 + (r.verticalite > 0.52 ? 0.25 : 0) + (remplissage > 0.55 ? 0.15 : 0) + (r.texture > 2 && r.texture < 9 ? 0.1 : 0) - (r.texture > 10 ? 0.25 : 0) - (r.verticalite < 0.4 ? 0.1 : 0);
  }

  // Porte : haute et étroite
  if (bh > 0.45 && allongement < 0.65 && bw > 0.08 && remplissage > 0.55) s.portes = 0.55;

  // Murs : grande surface peu texturée
  if (r.aire > 0.05) s.murs = 0.3 + Math.min(0.35, r.aire) + (r.texture < 2.5 ? 0.1 : 0) + (r.y0 < 0.05 ? 0.1 : 0) - (r.cy > 0.6 ? 0.25 : 0);

  // Électroménager : rectangle gris neutre et compact
  if (chroma < 7 && r.L > 18 && r.L < 72 && remplissage > 0.75 && r.aire > 0.01 && r.aire < 0.1 && allongement > 0.5 && allongement < 1.8) s.electromenager = 0.3;

  // Meuble : surface moyenne dans la moitié basse
  if (r.cy > 0.45 && r.aire > 0.015) s.mobilier = 0.25 + (remplissage > 0.6 ? 0.1 : 0);

  return s;
}

/** Ramène un type à ce qui existe dans la pièce (ex. une « crédence » dans un salon devient un mur). */
function adapterAPiece(type: SurfaceType, piece: Piece): SurfaceType {
  const permis = SURFACES_PAR_PIECE[piece];
  if (permis.includes(type)) return type;
  const repli: Partial<Record<SurfaceType, SurfaceType[]>> = {
    credence: ["murs"],
    "plan-de-travail": ["mobilier", "murs"],
    facades: ["mobilier", "murs"],
    electromenager: ["mobilier", "autre"],
    mobilier: ["facades", "autre"],
    "tete-de-lit": ["murs"],
    etageres: ["mobilier"],
    ilot: ["mobilier"],
  };
  return repli[type]?.find((t) => permis.includes(t)) ?? "autre";
}

/** Matière actuelle supposée, en mots simples. */
function matiere(r: Region): string {
  const chroma = Math.hypot(r.a, r.b);
  if (r.L > 82 && chroma < 9) return "blanc";
  if (r.L < 25) return "très sombre";
  if (r.a > 4 && r.b > 14 && r.L > 30 && r.L < 78) return r.L > 62 ? "bois clair ou beige" : "bois foncé ou brun";
  if (chroma < 8) return r.L > 60 ? "gris clair" : "gris foncé";
  const angle = (Math.atan2(r.b, r.a) * 180) / Math.PI;
  const teinte = angle > 100 && angle < 200 ? "vert" : angle >= 200 || angle < -60 ? "bleu" : angle < 60 ? "rouge ou terracotta" : "jaune";
  return `${teinte} ${r.L > 60 ? "clair" : "soutenu"}`;
}

// ─── Contour et perspective d'une zone ───

/**
 * Plan de la surface. Une photo prise de face garde les verticales verticales : les bords gauche et droit
 * du plan sont donc verticaux, et seuls le haut et le bas suivent la perspective (pente des lignes horizontales).
 * Le fil du bois des façades reste ainsi bien vertical, même pour une surface en plusieurs morceaux.
 */
export function quadZone(carte: CarteParcelles, parcelles: Iterable<number>): Quad {
  const ens = new Set(parcelles);
  return quadGrille(carte.largeur, carte.hauteur, (i) => ens.has(carte.etiquettes[i]));
}

/** Même calcul pour une surface décrite point par point (grille w × h). */
export function quadGrille(w: number, h: number, dedans: (i: number) => boolean): Quad {
  const haut = new Int32Array(w).fill(-1), bas = new Int32Array(w).fill(-1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!dedans(y * w + x)) continue;
      if (haut[x] < 0) haut[x] = y;
      bas[x] = y;
    }
  }
  let x0 = -1, x1 = -1;
  for (let x = 0; x < w; x++) if (haut[x] >= 0) { if (x0 < 0) x0 = x; x1 = x; }
  if (x0 < 0) return [{ x: 0.3, y: 0.3 }, { x: 0.7, y: 0.3 }, { x: 0.7, y: 0.7 }, { x: 0.3, y: 0.7 }];
  const bande = Math.max(1, Math.round((x1 - x0) * 0.12));
  const bord = (de: number, a: number) => {
    let hMin = h, bMax = 0;
    for (let x = de; x <= a; x++) if (haut[x] >= 0) { hMin = Math.min(hMin, haut[x]); bMax = Math.max(bMax, bas[x]); }
    return { haut: hMin / h, bas: (bMax + 1) / h };
  };
  const g = bord(x0, x0 + bande), d = bord(x1 - bande, x1);
  const gx = x0 / w, dx = (x1 + 1) / w;
  return [{ x: gx, y: g.haut }, { x: dx, y: d.haut }, { x: dx, y: d.bas }, { x: gx, y: g.bas }];
}

export function quadPolygones(polygones: Point[][]): Quad {
  const pts = polygones.flat();
  if (!pts.length) return [{ x: 0.3, y: 0.3 }, { x: 0.7, y: 0.3 }, { x: 0.7, y: 0.7 }, { x: 0.3, y: 0.7 }];
  const x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x));
  const bande = (x1 - x0) * 0.15;
  const cote = (filtre: (p: Point) => boolean) => {
    const sel = pts.filter(filtre);
    return { haut: Math.min(...sel.map((p) => p.y)), bas: Math.max(...sel.map((p) => p.y)) };
  };
  const g = cote((p) => p.x <= x0 + bande), d = cote((p) => p.x >= x1 - bande);
  return [{ x: x0, y: g.haut }, { x: x1, y: d.haut }, { x: x1, y: d.bas }, { x: x0, y: g.bas }];
}

/** Parcelles couvertes à plus de moitié par des contours (pour retoucher au doigt une zone fournie en contours). */
export function parcellesDepuisPolygones(carte: CarteParcelles, polygones: Point[][]): number[] {
  const { largeur: w, hauteur: h, etiquettes } = carte;
  const dedans = new Map<number, number>(), total = new Map<number, number>();
  for (let y = 0; y < h; y++) {
    const py = (y + 0.5) / h;
    const xs: number[] = [];
    for (const poly of polygones) {
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i], b = poly[j];
        if (a.y > py !== b.y > py) xs.push(a.x + ((py - a.y) / (b.y - a.y)) * (b.x - a.x));
      }
    }
    xs.sort((p, q) => p - q);
    for (let x = 0; x < w; x++) {
      const px = (x + 0.5) / w;
      let n = 0;
      for (const v of xs) if (v < px) n++;
      const e = etiquettes[y * w + x];
      total.set(e, (total.get(e) ?? 0) + 1);
      if (n % 2) dedans.set(e, (dedans.get(e) ?? 0) + 1);
    }
  }
  return [...dedans.entries()].filter(([e, n]) => n / (total.get(e) ?? 1) > 0.5).map(([e]) => e);
}

// ─── 4. Style de la photo ───

function lireStyle(L: Float32Array, A: Float32Array, B: Float32Array, piece: Piece | null): StylePhoto {
  const n = L.length;
  const pas = Math.max(1, Math.floor(n / 6000));
  const pts: [number, number, number][] = [];
  let sl = 0, sa = 0, sb = 0, sc = 0;
  const lums: number[] = [];
  for (let i = 0; i < n; i += pas) {
    pts.push([L[i], A[i], B[i]]);
    sl += L[i]; sa += A[i]; sb += B[i]; sc += Math.hypot(A[i], B[i]);
    lums.push(L[i]);
  }
  const m = pts.length;
  // K-moyennes (5 groupes) pour la palette
  const k = 5;
  lums.sort((x, y) => x - y);
  const centres = Array.from({ length: k }, (_, j) => {
    const cible = lums[Math.floor(((j + 0.5) / k) * m)];
    return pts.reduce((best, p) => (Math.abs(p[0] - cible) < Math.abs(best[0] - cible) ? p : best), pts[0]).slice() as [number, number, number];
  });
  const taille = new Array(k).fill(0);
  for (let it = 0; it < 8; it++) {
    const somme = centres.map(() => [0, 0, 0]);
    taille.fill(0);
    for (const p of pts) {
      let best = 0, bd = Infinity;
      for (let j = 0; j < k; j++) {
        const d = (p[0] - centres[j][0]) ** 2 + (p[1] - centres[j][1]) ** 2 + (p[2] - centres[j][2]) ** 2;
        if (d < bd) { bd = d; best = j; }
      }
      somme[best][0] += p[0]; somme[best][1] += p[1]; somme[best][2] += p[2]; taille[best]++;
    }
    for (let j = 0; j < k; j++) if (taille[j]) centres[j] = [somme[j][0] / taille[j], somme[j][1] / taille[j], somme[j][2] / taille[j]];
  }
  const palette = centres
    .map((c, j) => ({ c, t: taille[j] }))
    .filter((x) => x.t > 0)
    .sort((x, y) => y.t - x.t)
    .map((x) => labVersHex(x.c[0], x.c[1], x.c[2]));

  const lm = sl / m, am = sa / m, bm = sb / m, cm = sc / m;
  const p95 = lums[Math.floor(m * 0.95)], p50 = lums[Math.floor(m * 0.5)];
  const luminosite: StylePhoto["luminosite"] = lm > 62 ? "claire" : lm > 42 ? "moyenne" : "sombre";
  const temperature: StylePhoto["temperature"] = bm > 9 || (bm > 6 && am > 2) ? "chaude" : bm < 2 ? "froide" : "neutre";
  const saturation: StylePhoto["saturation"] = cm > 18 ? "coloree" : "neutre";
  const lumiere: StylePhoto["lumiere"] = p95 > 92 && p95 - p50 > 25 ? "vive" : p95 > 70 ? "douce" : "faible";

  const tons = temperature === "chaude" ? "tons chauds" : temperature === "froide" ? "tons froids" : "tons neutres";
  const clarte = luminosite === "claire" ? "claire" : luminosite === "sombre" ? "sombre" : "de clarté moyenne";
  const lum = lumiere === "vive" ? "lumière franche" : lumiere === "douce" ? "lumière douce" : "lumière plutôt faible";
  // La pièce n'est nommée que si elle a été reconnue ou choisie par le visiteur
  const nomPiece = piece ? PIECES[piece].split(",")[0] : "Pièce";
  return { palette, luminosite, temperature, saturation, lumiere, resume: `${nomPiece} ${clarte}, ${tons}, ${lum}` };
}

// ─── Analyse complète ───

export type Segmentation = {
  carte: CarteParcelles;
  regions: Region[];
  lab: { L: Float32Array; A: Float32Array; B: Float32Array };
  /** Couleur moyenne de chaque parcelle et ses voisines (avec le contraste de leur frontière) */
  parcelles: { L: number; a: number; b: number; voisins: [number, number][] }[];
};

/** Étapes 1 et 2 (les plus longues) : à garder en mémoire pour réétiqueter si le client change de pièce. */
export function segmenter(img: ImageRGBA, progres?: Progression): Segmentation {
  const { width: w, height: h } = img;
  progres?.("Lecture des couleurs", 0.1);
  const lab = versLab(img);
  const { L, A, B } = lab;
  progres?.("Repérage des surfaces", 0.25);
  const { etiquettes, nombre } = slic(L, A, B, w, h, 420, 11, 7);
  progres?.("Repérage des surfaces", 0.55);

  // Statistiques par parcelle et gradients (joints, veines)
  const stats = Array.from({ length: nombre }, nouvellesStats);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const s = stats[etiquettes[i]];
      s.n++; s.l += L[i]; s.a += A[i]; s.b += B[i]; s.l2 += L[i] * L[i]; s.x += x; s.y += y;
      if (x < s.x0) s.x0 = x; if (x > s.x1) s.x1 = x; if (y < s.y0) s.y0 = y; if (y > s.y1) s.y1 = y;
      if (x > 0 && x < w - 1 && y > 0 && y < h - 1) {
        s.gx += Math.abs(L[i + 1] - L[i - 1]);
        s.gy += Math.abs(L[i + w] - L[i - w]);
      }
    }
  }
  // Frontières entre parcelles : longueur et contraste moyen
  const frontieres = new Map<number, { longueur: number; contraste: number }>();
  const cle = (p: number, q: number) => (p < q ? p * 100000 + q : q * 100000 + p);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      for (const j of [x < w - 1 ? i + 1 : -1, y < h - 1 ? i + w : -1]) {
        if (j < 0 || etiquettes[j] === etiquettes[i]) continue;
        const k = cle(etiquettes[i], etiquettes[j]);
        const f = frontieres.get(k) ?? { longueur: 0, contraste: 0 };
        f.longueur++;
        f.contraste += Math.sqrt((L[i] - L[j]) ** 2 + (A[i] - A[j]) ** 2 + (B[i] - B[j]) ** 2);
        frontieres.set(k, f);
      }
    }
  }

  const parcelles = stats.map((st) => ({ L: st.l / Math.max(1, st.n), a: st.a / Math.max(1, st.n), b: st.b / Math.max(1, st.n), voisins: [] as [number, number][] }));
  for (const [k, f] of frontieres) {
    const p = Math.floor(k / 100000), q = k % 100000;
    parcelles[p].voisins.push([q, f.contraste / f.longueur]);
    parcelles[q].voisins.push([p, f.contraste / f.longueur]);
  }

  // Fusion : on réunit d'abord les voisines les plus proches, jusqu'à un seuil de différence
  const parent = Array.from({ length: nombre }, (_, i) => i);
  const racine = (i: number): number => (parent[i] === i ? i : (parent[i] = racine(parent[i])));
  const groupe = stats.map((s) => ({ ...s }));
  const voisins = Array.from({ length: nombre }, () => new Map<number, { longueur: number; contraste: number }>());
  for (const [k, f] of frontieres) {
    const p = Math.floor(k / 100000), q = k % 100000;
    voisins[p].set(q, { ...f });
    voisins[q].set(p, { ...f });
  }
  const totalN = w * h;
  const cout = (p: number, q: number) => {
    const f = voisins[p].get(q)!;
    const bord = f.contraste / f.longueur;
    const petit = Math.min(groupe[p].n, groupe[q].n) / totalN;
    // Les petites régions fusionnent plus facilement (reflets, ombres, poignées)
    const facteur = petit < 0.004 ? 0.55 : petit < 0.012 ? 0.8 : 1;
    return (0.62 * ecartCouleur(groupe[p], groupe[q]) + 0.38 * bord) * facteur;
  };
  const fusionner = (p: number, q: number) => {
    // q rejoint p
    parent[q] = p;
    cumuler(groupe[p], groupe[q]);
    for (const [r, f] of voisins[q]) {
      if (r === p) continue;
      const g = voisins[p].get(r);
      if (g) { g.longueur += f.longueur; g.contraste += f.contraste; }
      else voisins[p].set(r, { ...f });
      voisins[r].delete(q);
      voisins[r].set(p, voisins[p].get(r)!);
    }
    voisins[p].delete(q);
    voisins[q].clear();
  };
  const passe = (seuil: number, filtre?: (p: number, q: number) => boolean) => {
    for (;;) {
      let bp = -1, bq = -1, bc = Infinity;
      for (let p = 0; p < nombre; p++) {
        if (parent[p] !== p) continue;
        for (const q of voisins[p].keys()) {
          if (q <= p || (filtre && !filtre(p, q))) continue;
          const c = cout(p, q);
          if (c < bc) { bc = c; bp = p; bq = q; }
        }
      }
      if (bp < 0 || bc > seuil) break;
      fusionner(bp, bq);
    }
  };
  passe(9.5);
  progres?.("Repérage des surfaces", 0.75);
  // Les miettes restantes (< 0,8 % de l'image) rejoignent leur voisine la plus proche
  passe(28, (p, q) => Math.min(groupe[p].n, groupe[q].n) / totalN < 0.008);

  const membres = new Map<number, number[]>();
  for (let i = 0; i < nombre; i++) {
    const r = racine(i);
    const liste = membres.get(r) ?? [];
    liste.push(i);
    membres.set(r, liste);
  }
  const regions = [...membres.entries()].map(([r, parcelles]) => decrireRegion(r, groupe[r], parcelles, w, h));
  return { carte: { largeur: w, hauteur: h, etiquettes }, regions, lab, parcelles };
}

/**
 * « Baguette magique » : depuis la parcelle touchée, ajoute les parcelles voisines de même couleur, sans franchir
 * de bord net (joint, arête de meuble). La couleur de départ sert de référence : pas de dérive de proche en proche.
 */
export function baguette(seg: Segmentation, depart: number, seuil = 10, aireMax = 0.45): number[] {
  const P = seg.parcelles;
  const ref = P[depart];
  if (!ref) return [];
  const total = P.length;
  const pris = new Set([depart]);
  const file = [depart];
  while (file.length && pris.size < total * aireMax) {
    const p = file.shift()!;
    for (const [q, bord] of P[p].voisins) {
      if (pris.has(q)) continue;
      const e = Math.hypot(P[q].L - ref.L, P[q].a - ref.a, P[q].b - ref.b);
      if (e < seuil && bord < seuil * 1.8) {
        pris.add(q);
        file.push(q);
      }
    }
  }
  return [...pris];
}

/** Étapes 3 et 4 : étiquettes des surfaces, pièce, style. Rapide : rejouée quand le client change de pièce. */
export function etiqueter(seg: Segmentation, pieceForcee?: Piece): Omit<Analyse, "moteur" | "dureeMs"> {
  const { regions, carte } = seg;
  const scores = regions.map((r) => scorer(r, regions));

  // Pièce : un plan de travail avec des façades autour → cuisine ; sinon on propose la cuisine par défaut sans l'affirmer
  const aPlan = scores.some((s) => (s["plan-de-travail"] ?? 0) > 0.6);
  const aFacades = scores.filter((s) => (s.facades ?? 0) > 0.5).length;
  const piece: Piece = pieceForcee ?? "cuisine"; // la cuisine est la demande la plus fréquente : proposée par défaut, sans l'affirmer
  const pieceDetectee = !pieceForcee && aPlan && aFacades > 0;

  type Candidat = { region: Region; type: SurfaceType; confiance: number };
  const candidats: Candidat[] = [];
  regions.forEach((r, i) => {
    const s = scores[i];
    if (r.aire < 0.012) return;
    const classes = Object.entries(s).sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0));
    const [premier, second] = classes;
    if (!premier) {
      if (r.aire > 0.03) candidats.push({ region: r, type: adapterAPiece("autre", piece), confiance: 0.2 });
      return;
    }
    if (premier[0] === "sol" || premier[0] === "plafond") return;
    const type = adapterAPiece(premier[0] as SurfaceType, piece);
    const marge = (premier[1] ?? 0) - (second?.[1] ?? 0);
    candidats.push({ region: r, type, confiance: Math.max(0.15, Math.min(0.95, (premier[1] ?? 0) * 0.7 + marge)) });
  });

  // Les régions de même type et de couleur proche forment une seule surface (toutes les façades d'un coup)
  const zones: Zone[] = [];
  const pris = new Set<Candidat>();
  candidats
    .sort((x, y) => y.region.aire - x.region.aire)
    .forEach((c) => {
      if (pris.has(c)) return;
      pris.add(c);
      const lot = [c];
      for (const d of candidats) {
        if (pris.has(d) || d.type !== c.type || c.type === "autre") continue;
        if (ecartCouleur(c.region.stats, d.region.stats) < 26) { lot.push(d); pris.add(d); }
      }
      const parcelles = lot.flatMap((x) => x.region.parcelles);
      const aire = lot.reduce((t, x) => t + x.region.aire, 0);
      zones.push({
        id: `z${zones.length + 1}`,
        type: c.type,
        parcelles,
        quad: quadZone(carte, parcelles),
        aire,
        confiance: lot.reduce((t, x) => t + x.confiance * x.region.aire, 0) / aire,
        matiereActuelle: matiere(c.region),
        couleur: labVersHex(c.region.L, c.region.a, c.region.b),
      });
    });
  zones.splice(10);

  // Plusieurs surfaces de même nature : on les distingue par leur teinte ou leur position
  for (const type of new Set(zones.map((z) => z.type))) {
    const lot = zones.filter((z) => z.type === type);
    if (lot.length < 2) continue;
    const info = (z: Zone) => {
      const r = regions.find((x) => z.parcelles?.includes(x.parcelles[0]));
      return { L: r?.L ?? 50, cy: r?.cy ?? 0.5 };
    };
    const infos = lot.map(info);
    const ecartL = Math.max(...infos.map((i) => i.L)) - Math.min(...infos.map((i) => i.L));
    lot.forEach((z, k) => {
      const i = infos[k];
      const precision =
        lot.length === 2 && ecartL > 20
          ? i.L === Math.max(...infos.map((x) => x.L)) ? "teinte claire" : "teinte foncée"
          : lot.length === 2 && Math.abs(infos[0].cy - infos[1].cy) > 0.15
            ? i.cy === Math.min(...infos.map((x) => x.cy)) ? "partie haute" : "partie basse"
            : String(k + 1);
      z.nom = `${LIBELLES[type]} (${precision})`;
    });
  }

  // Surface proposée en premier : la plus « transformable » de la pièce
  const priorite: SurfaceType[] = piece === "cuisine" ? ["facades", "credence", "plan-de-travail", "murs"] : ["murs", "facades", "mobilier", "portes", "tete-de-lit"];
  const principale =
    priorite.map((t) => zones.filter((z) => z.type === t).sort((x, y) => y.aire - x.aire)[0]).find(Boolean) ?? zones[0];

  return { piece, pieceDetectee, zones, style: lireStyle(seg.lab.L, seg.lab.A, seg.lab.B, pieceForcee || pieceDetectee ? piece : null), zonePrincipale: principale?.id, carte };
}

export function analyser(img: ImageRGBA, piece?: Piece, progres?: Progression): Analyse & { segmentation: Segmentation } {
  const debut = Date.now();
  const segmentation = segmenter(img, progres);
  progres?.("Lecture du style", 0.85);
  const r = etiqueter(segmentation, piece);
  progres?.("Terminé", 1);
  return { ...r, moteur: "navigateur", dureeMs: Date.now() - debut, segmentation };
}
