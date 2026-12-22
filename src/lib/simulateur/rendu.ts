// Rendu de la simulation : pose de la matière choisie dans le contour de chaque surface,
// en perspective, en gardant les ombres, la lumière et les reliefs (joints de portes, poignées) de la photo.
// Code pur (tableaux de nombres) : utilisé dans le Web Worker et testable hors navigateur.

import type { CarteParcelles, FinitionSimulateur, Point, Quad, SurfaceType } from "./types";
import { pyramide, texture, type Texture } from "./textures";

export type ImageRGBA = { width: number; height: number; data: Uint8ClampedArray };

export type PhotoPreparee = {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  /** Luminosité (0 à 1) */
  lum: Float32Array;
  /** Luminosité adoucie : la lumière et les ombres de la pièce, sans les détails */
  lumFlou: Float32Array;
  lumMoyenne: number;
  /** Luminosité des surfaces les plus éclairées de la pièce (9e décile) : référence d'exposition */
  lumHaute: number;
  /** Photo floutée (calculée à la demande, pour les films de vitrage) */
  flouRGB?: [Float32Array, Float32Array, Float32Array];
  /** Couleur de la lumière de la pièce (facteurs R, V, B autour de 1), calculée à la demande */
  lumiere?: [number, number, number];
  /** Bruit (grain) de l'appareil photo, en écart type de luminosité, calculé à la demande */
  grain?: number;
};

// ─── Flou rapide (moyenne glissante, deux passes ≈ flou gaussien) ───

function flouBoite(src: Float32Array, w: number, h: number, r: number): Float32Array {
  if (r < 1) return src.slice();
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let s = 0;
    for (let k = -r; k <= r; k++) s += src[o + Math.min(w - 1, Math.max(0, k))];
    for (let x = 0; x < w; x++) {
      tmp[o + x] = s / n;
      s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += tmp[Math.min(h - 1, Math.max(0, k)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = s / n;
      s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

const flou = (src: Float32Array, w: number, h: number, r: number) => flouBoite(flouBoite(src, w, h, r), w, h, r);

export function preparer(photo: ImageRGBA): PhotoPreparee {
  const { width: w, height: h, data } = photo;
  const lum = new Float32Array(w * h);
  let somme = 0;
  for (let i = 0; i < w * h; i++) {
    lum[i] = (data[i * 4] * 0.2126 + data[i * 4 + 1] * 0.7152 + data[i * 4 + 2] * 0.0722) / 255;
    somme += lum[i];
  }
  const r = Math.max(2, Math.round(Math.max(w, h) * 0.012));
  const lumFlou = flou(lum, w, h, r);
  const echantillon: number[] = [];
  for (let i = 0; i < w * h; i += 97) echantillon.push(lumFlou[i]);
  echantillon.sort((a, b) => a - b);
  const lumHaute = Math.max(0.2, echantillon[Math.floor(echantillon.length * 0.9)] ?? 0.8);
  return { width: w, height: h, data, lum, lumFlou, lumMoyenne: somme / (w * h), lumHaute };
}

function flouRGB(p: PhotoPreparee) {
  if (!p.flouRGB) {
    const { width: w, height: h, data } = p;
    const r = Math.max(3, Math.round(Math.max(w, h) * 0.014));
    p.flouRGB = [0, 1, 2].map((c) => {
      const canal = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) canal[i] = data[i * 4 + c];
      return flou(canal, w, h, r);
    }) as [Float32Array, Float32Array, Float32Array];
  }
  return p.flouRGB;
}

/**
 * Couleur de la lumière : moyenne des zones claires et peu colorées (murs blancs, plafond, plans éclairés), qui
 * renvoient la couleur de l'éclairage. Une lampe chaude donne R > B : la nouvelle matière doit la recevoir aussi, sinon
 * elle paraît « plaquée » en lumière blanche de studio. Écart limité à ±12 % et appliqué aux deux tiers.
 */
export function couleurLumiere(p: PhotoPreparee): [number, number, number] {
  if (!p.lumiere) {
    const { width: w, height: h, data, lumFlou, lumHaute } = p;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < w * h; i += 3) {
      if (lumFlou[i] < lumHaute * 0.85) continue;
      const R = data[i * 4], G = data[i * 4 + 1], B = data[i * 4 + 2];
      const max = Math.max(R, G, B), min = Math.min(R, G, B);
      if (max < 40 || max > 250 || max - min > max * 0.3) continue; // ni saturé ni coloré (pas un mur vert)
      r += R; g += G; b += B; n++;
    }
    if (n < 50) p.lumiere = [1, 1, 1];
    else {
      const m = (r + g + b) / (3 * n);
      p.lumiere = [r, g, b].map((c) => 1 + (Math.min(1.12, Math.max(0.88, c / n / m)) - 1) * 0.66) as [number, number, number];
    }
  }
  return p.lumiere;
}

/**
 * Grain de l'appareil : écart entre chaque point et la moyenne de ses voisins, pris dans les zones les plus calmes
 * (30e centile de |écart| : pour un bruit gaussien d'écart type σ, ce centile vaut 0,385 σ). La matière dessinée est
 * parfaitement propre ; sans ce grain, elle trancherait sur le reste de la photo.
 */
function grainPhoto(p: PhotoPreparee): number {
  if (p.grain === undefined) {
    const { width: w, height: h, lum } = p;
    const ecarts: number[] = [];
    for (let y = 1; y < h - 1; y += 3) {
      for (let x = 1; x < w - 1; x += 3) {
        const i = y * w + x;
        const moy = (lum[i - 1] + lum[i + 1] + lum[i - w] + lum[i + w]) / 4;
        ecarts.push(Math.abs(lum[i] - moy));
      }
    }
    ecarts.sort((a, b) => a - b);
    const c30 = ecarts[Math.floor(ecarts.length * 0.3)] ?? 0;
    // L'écart à la moyenne de 4 voisins a un écart type de σ·√(1 + 1/4)
    p.grain = Math.min(0.03, Math.max(0.002, c30 / 0.385 / Math.sqrt(1.25)));
  }
  return p.grain;
}

/** Bruit gaussien approché (somme de trois uniformes) et reproductible pour un point donné. */
function gauss(i: number): number {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  const a = ((h ^= h >>> 13) >>> 0) / 4294967296;
  h = Math.imul(h, 0xc2b2ae35);
  const b = ((h ^= h >>> 16) >>> 0) / 4294967296;
  h = Math.imul(h, 0x27d4eb2f);
  const c = ((h ^= h >>> 15) >>> 0) / 4294967296;
  return (a + b + c - 1.5) * 2;
}

// ─── Lecture de la texture avec anti-crénelage (pyramide, filtrage trilinéaire) ───

const pyramides = new WeakMap<Texture, Texture[]>();
function pyramideDe(t: Texture) {
  let p = pyramides.get(t);
  if (!p) pyramides.set(t, (p = pyramide(t)));
  return p;
}

const lu: [number, number, number] = [0, 0, 0];
/** Lecture bilinéaire répétée sans couture d'un niveau de la pyramide, ajoutée à `lu` avec le poids w. */
function lireNiveau(t: Texture, s: number, q: number, w: number) {
  const ts = t.taille, tm = ts - 1, d = t.data;
  s -= 0.5;
  q -= 0.5;
  const sx = Math.floor(s), sy = Math.floor(q), fx = s - sx, fy = q - sy;
  const a0 = ((sy & tm) * ts + (sx & tm)) << 2, a1 = ((sy & tm) * ts + ((sx + 1) & tm)) << 2;
  const a2 = (((sy + 1) & tm) * ts + (sx & tm)) << 2, a3 = (((sy + 1) & tm) * ts + ((sx + 1) & tm)) << 2;
  const w0 = (1 - fx) * (1 - fy) * w, w1 = fx * (1 - fy) * w, w2 = (1 - fx) * fy * w, w3 = fx * fy * w;
  lu[0] += d[a0] * w0 + d[a1] * w1 + d[a2] * w2 + d[a3] * w3;
  lu[1] += d[a0 + 1] * w0 + d[a1 + 1] * w1 + d[a2 + 1] * w2 + d[a3 + 1] * w3;
  lu[2] += d[a0 + 2] * w0 + d[a1 + 2] * w1 + d[a2 + 2] * w2 + d[a3 + 2] * w3;
}

/**
 * Lecture filtrée : `empreinte` = nombre de points de texture couverts par un point de la photo. Au loin (ou sur une
 * petite surface), un point de photo couvre plusieurs veines : on lit un niveau réduit de la pyramide au lieu d'un seul
 * point, ce qui supprime le moirage et le scintillement (même principe que le « mipmapping » des cartes graphiques).
 */
function lireFiltre(niv: Texture[], s: number, q: number, empreinte: number) {
  lu[0] = lu[1] = lu[2] = 0;
  const lod = Math.min(niv.length - 1, Math.max(0, Math.log2(Math.max(1, empreinte))));
  const l0 = Math.floor(lod), fr = lod - l0;
  const e0 = 1 / (1 << l0);
  lireNiveau(niv[l0], s * e0, q * e0, 1 - fr);
  if (fr > 0.001 && l0 + 1 < niv.length) lireNiveau(niv[l0 + 1], s * e0 * 0.5, q * e0 * 0.5, fr);
  return lu;
}

// ─── Masques (part de chaque point couverte par la surface, de 0 à 1) ───

/** Masque d'une surface faite de parcelles de l'analyse, agrandi à la taille du rendu. */
export function masqueParcelles(carte: CarteParcelles, parcelles: Iterable<number>, W: number, H: number): Float32Array {
  const ens = new Set(parcelles);
  const { largeur: cw, hauteur: ch, etiquettes } = carte;
  const petit = new Float32Array(cw * ch);
  for (let i = 0; i < cw * ch; i++) petit[i] = ens.has(etiquettes[i]) ? 1 : 0;
  const out = new Float32Array(W * H);
  // Agrandissement bilinéaire (bords déjà adoucis avant l'affinage)
  for (let y = 0; y < H; y++) {
    const fy = Math.min(ch - 1, Math.max(0, ((y + 0.5) * ch) / H - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(ch - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.min(cw - 1, Math.max(0, ((x + 0.5) * cw) / W - 0.5));
      const x0 = Math.floor(fx), x1 = Math.min(cw - 1, x0 + 1), tx = fx - x0;
      const a = petit[y0 * cw + x0], b = petit[y0 * cw + x1], c = petit[y1 * cw + x0], d = petit[y1 * cw + x1];
      out[y * W + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
    }
  }
  return out;
}

/** Masque d'une surface décrite par des contours (remplissage pair-impair : un contour intérieur fait un trou). */
export function masquePolygones(polygones: Point[][], W: number, H: number): Float32Array {
  const out = new Float32Array(W * H);
  const sous = 4; // 4 lignes de balayage par rangée de points : bords nets sans crénelage
  const croisements: number[] = [];
  for (let y = 0; y < H; y++) {
    for (let s = 0; s < sous; s++) {
      const py = (y + (s + 0.5) / sous) / H;
      croisements.length = 0;
      for (const poly of polygones) {
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const a = poly[i], b = poly[j];
          if (a.y > py !== b.y > py) croisements.push(((a.x + ((py - a.y) / (b.y - a.y)) * (b.x - a.x)) * W));
        }
      }
      croisements.sort((p, q) => p - q);
      for (let k = 0; k + 1 < croisements.length; k += 2) {
        const x0 = Math.max(0, croisements[k]), x1 = Math.min(W, croisements[k + 1]);
        for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
          const couvert = Math.min(x + 1, x1) - Math.max(x, x0);
          if (couvert > 0) out[y * W + x] += couvert / sous;
        }
      }
    }
  }
  return out;
}

/**
 * Retire les îlots : petits morceaux de masque détachés de la surface (reflet sur un plan de travail pris pour une
 * façade, tache sur un mur). Un morceau est retiré s'il fait moins de 0,15 % de la photo ET moins de 8 % du plus grand
 * morceau : une série de portes séparées (chacune bien plus grande) est conservée.
 */
export function sansIlots(m: Float32Array, W: number, H: number): Float32Array {
  const n = W * H;
  const etiq = new Int32Array(n).fill(-1);
  const tailles: number[] = [];
  const pile = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (m[i] < 0.5 || etiq[i] >= 0) continue;
    const id = tailles.length;
    let haut = 0, taille = 0;
    pile[haut++] = i;
    etiq[i] = id;
    while (haut) {
      const k = pile[--haut];
      taille++;
      const x = k % W;
      if (x > 0 && m[k - 1] >= 0.5 && etiq[k - 1] < 0) { etiq[k - 1] = id; pile[haut++] = k - 1; }
      if (x < W - 1 && m[k + 1] >= 0.5 && etiq[k + 1] < 0) { etiq[k + 1] = id; pile[haut++] = k + 1; }
      if (k >= W && m[k - W] >= 0.5 && etiq[k - W] < 0) { etiq[k - W] = id; pile[haut++] = k - W; }
      if (k < n - W && m[k + W] >= 0.5 && etiq[k + W] < 0) { etiq[k + W] = id; pile[haut++] = k + W; }
    }
    tailles.push(taille);
  }
  if (tailles.length < 2) return m;
  const plusGrand = Math.max(...tailles);
  const retire = tailles.map((t) => t < n * 0.0015 && t < plusGrand * 0.08);
  if (!retire.some(Boolean)) return m;
  const out = m.slice();
  for (let i = 0; i < n; i++) if (etiq[i] >= 0 && retire[etiq[i]]) out[i] = 0;
  // Le bord flou (valeurs sous 0,5) autour d'un îlot retiré disparaît avec lui
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (out[i] <= 0 || out[i] >= 0.5) continue;
      let garde = false;
      for (let dy = -2; dy <= 2 && !garde; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          if (out[yy * W + xx] >= 0.5) { garde = true; break; }
        }
      }
      if (!garde) out[i] = 0;
    }
  }
  return out;
}

/**
 * Affinage du contour par filtre guidé (He et al.) : le bord du masque se cale sur les vrais bords de la photo
 * (arête d'un meuble, joint de carrelage), au lieu de suivre la grille de l'analyse.
 */
export function affiner(masque: Float32Array, p: PhotoPreparee, finesse = 1): Float32Array {
  const { width: w, height: h, lum: I } = p;
  const r = Math.max(2, Math.round(Math.max(w, h) * 0.006 * finesse));
  const eps = 0.002;
  const n = w * h;
  const Ip = new Float32Array(n), II = new Float32Array(n);
  for (let i = 0; i < n; i++) { Ip[i] = I[i] * masque[i]; II[i] = I[i] * I[i]; }
  const mI = flouBoite(I, w, h, r), mP = flouBoite(masque, w, h, r), mIp = flouBoite(Ip, w, h, r), mII = flouBoite(II, w, h, r);
  const a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = mII[i] - mI[i] * mI[i];
    a[i] = (mIp[i] - mI[i] * mP[i]) / (v + eps);
    b[i] = mP[i] - a[i] * mI[i];
  }
  const mA = flouBoite(a, w, h, r), mB = flouBoite(b, w, h, r);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const q = mA[i] * I[i] + mB[i];
    // Bord net mais sans escalier
    const t = Math.min(1, Math.max(0, (q - 0.28) / 0.44));
    out[i] = t * t * (3 - 2 * t);
  }
  return out;
}

/**
 * Affinage cantonné au voisinage du bord : le contour se cale sur les vrais bords de la photo, mais ne peut jamais
 * s'étendre (ou se creuser) au-delà d'une bande étroite. Sur un bord peu contrasté (façade noire contre un sol sombre),
 * le filtre guidé seul « coulerait » sur la surface voisine.
 */
export function affinerBord(masque: Float32Array, p: PhotoPreparee, finesse = 1, bande = 0.005): Float32Array {
  const fin = affiner(masque, p, finesse);
  const { width: w, height: h } = p;
  const voisinage = flouBoite(masque, w, h, Math.max(2, Math.round(Math.max(w, h) * bande)));
  for (let i = 0; i < fin.length; i++) {
    const v = voisinage[i];
    if (v <= 0.002) fin[i] = 0;
    else if (v >= 0.998) fin[i] = 1;
  }
  return fin;
}

// ─── Perspective ───

type Mat = [number, number, number, number, number, number, number, number, number];

/** Homographie qui envoie le carré unité (u, v) sur les quatre coins (en points de l'image). */
function carreVersQuad(q: [number, number][]): Mat {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const hh = (dx1 * dy3 - dx3 * dy1) / det;
  return [x1 - x0 + g * x1, x3 - x0 + hh * x3, x0, y1 - y0 + g * y1, y3 - y0 + hh * y3, y0, g, hh, 1];
}

function inverser(m: Mat): Mat {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C || 1e-9;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}

// ─── Réglages par surface ───

/** Fil du bois vertical (façades, portes) ou horizontal (plan de travail, étagères). */
const FIL_VERTICAL: SurfaceType[] = ["facades", "portes", "tete-de-lit", "electromenager", "murs", "autre"];

/** Part des reliefs de la photo conservée : forte sur des façades (joints, poignées), faible sur un carrelage recouvert. */
const DETAIL: Record<SurfaceType, number> = {
  facades: 0.75, portes: 0.7, electromenager: 0.6, mobilier: 0.6, ilot: 0.6, etageres: 0.5, "tete-de-lit": 0.5,
  credence: 0.3, murs: 0.35, "plan-de-travail": 0.4, vitrage: 0, autre: 0.5,
};

const REFLET: Record<FinitionSimulateur["famille"], number> = {
  bois: 0.3, uni: 0.45, marbre: 0.6, beton: 0.2, metal: 0.7, textile: 0.08, organique: 0.12, verre: 0,
};

/**
 * Taille d'un motif complet, en part du grand côté de la photo (≈ 1 m dans une cuisine photographiée de face).
 * Bois : trois « flammes » de placage d'environ 50 cm par motif, cernes espacés de moins d'un centimètre.
 */
const ECHELLE: Record<FinitionSimulateur["famille"], number> = {
  bois: 0.48, uni: 0.5, marbre: 0.55, beton: 0.5, metal: 0.4, textile: 0.22, organique: 0.3, verre: 0.5,
};

export type Couche = {
  masque: Float32Array;
  quad: Quad;
  finition: FinitionSimulateur;
  surface: SurfaceType;
};

/** Plancher de luminosité : sur une matière très sombre, le bruit de l'appareil photo n'est pas amplifié. */
const PLANCHER = 0.05;
/** Écart de luminosité (en log) sous lequel une variation est du grain de matière, pas un relief. */
const SEUIL_GRAIN = 0.22;

const dist = (a: Point, b: Point, W: number, H: number) => Math.hypot((a.x - b.x) * W, (a.y - b.y) * H);

/** Compose la photo simulée : chaque couche pose sa finition dans son masque. */
export function rendre(p: PhotoPreparee, couches: Couche[]): Uint8ClampedArray {
  const { width: W, height: H, data, lum } = p;
  const out = new Uint8ClampedArray(data);
  const rayon = Math.max(2, Math.round(Math.max(W, H) * 0.012));

  for (const c of couches) {
    const { masque, finition: f, surface } = c;
    // Lumière locale de la surface SEULE : moyenne floue limitée au masque. Avec le flou de toute la photo, un plan
    // de travail clair « éclairait » le bord des façades sombres voisines et y laissait un liseré clair (et l'inverse).
    const pese = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) pese[i] = lum[i] * masque[i];
    const somme = flou(pese, W, H, rayon), poids = flou(masque, W, H, rayon);
    const lumFlou = pese; // on réutilise le tableau
    for (let i = 0; i < W * H; i++) lumFlou[i] = poids[i] > 0.02 ? somme[i] / poids[i] : p.lumFlou[i];
    // Cadre utile du masque et lumière moyenne de la surface
    let x0 = W, x1 = 0, y0 = H, y1 = 0, sm = 0, sl = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const m = masque[y * W + x];
        if (m < 0.01) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        sm += m; sl += m * lumFlou[y * W + x];
      }
    }
    if (!sm) continue;
    const moyLb = Math.max(0.04, sl / sm);
    // Plancher adapté : sur une ancienne matière très sombre, un même bruit fait de grands écarts relatifs
    const plancher = Math.max(PLANCHER, moyLb * 0.5);
    // Énergie locale du grain de l'ancienne matière : écart type local de l'écart de lumière (dans le masque).
    // Un relief réel (joint, arête, poignée) ressort nettement de ce fond ; le veinage d'un bois, lui, en fait partie.
    const e2 = new Float32Array(W * H);
    if (f.famille !== "verre") {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * W + x;
          if (masque[i] < 0.01) continue;
          const e = Math.log((lum[i] + plancher) / (lumFlou[i] + plancher));
          e2[i] = e * e * masque[i];
        }
      }
    }
    const energie = flou(e2, W, H, rayon);
    // Exposition de la surface : une crédence à l'ombre des placards reste un peu plus sombre qu'une façade en pleine
    // lumière. Effet volontairement modéré : une surface sombre est le plus souvent une matière foncée (meubles noirs),
    // pas un manque de lumière, et on ne connaît pas la couleur d'origine.
    const expo = 0.8 + 0.22 * Math.min(1, Math.sqrt(moyLb / p.lumHaute));

    const [hg, hd, bd, bg] = c.quad;
    const inv = inverser(carreVersQuad([hg, hd, bd, bg].map((q) => [q.x * W, q.y * H] as [number, number])));
    const largeurQ = (dist(hg, hd, W, H) + dist(bg, bd, W, H)) / 2;
    const hauteurQ = (dist(hg, bg, W, H) + dist(hd, bd, W, H)) / 2;
    const T = Math.max(W, H) * ECHELLE[f.famille];
    const repU = Math.max(0.2, largeurQ / T), repV = Math.max(0.2, hauteurQ / T);
    const vertical = FIL_VERTICAL.includes(surface);
    // Texture fine (1024) quand un motif couvre beaucoup de points de la photo : veines nettes même en grand format
    // (toujours fine pour le bois : ses cernes serrés demandent la définition)
    const tex = texture(f, T > 700 || f.famille === "bois" ? 1024 : 512);
    const niv = pyramideDe(tex);
    const ts = tex.taille;
    const [lr, lg, lbl] = couleurLumiere(p);
    const sigma = grainPhoto(p) * 255;
    const kDetail = DETAIL[surface];
    const reflet = REFLET[f.famille];

    const verre = f.famille === "verre";
    const flouC = verre ? flouRGB(p) : undefined;
    const teinte = verre ? f.couleurs[0] : "";
    const tr = verre ? parseInt(teinte.slice(1, 3), 16) : 0, tg = verre ? parseInt(teinte.slice(3, 5), 16) : 0, tb = verre ? parseInt(teinte.slice(5, 7), 16) : 0;

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * W + x;
        const m = masque[i];
        if (m < 0.01) continue;
        let r: number, g: number, b: number;

        if (verre && flouC) {
          // Films de vitrage : on transforme la vue à travers la vitre au lieu d'y poser une matière opaque
          const o = i * 4;
          if (f.motif === "depoli" || f.motif === "cannele") {
            let fr = flouC[0][i], fg = flouC[1][i], fb = flouC[2][i];
            let voile = 0.5;
            if (f.motif === "cannele") {
              const pas = Math.max(6, W * 0.012);
              const phase = (x % pas) / pas;
              const decal = Math.round(Math.sin(phase * Math.PI * 2) * pas * 0.35);
              const j = y * W + Math.min(W - 1, Math.max(0, x + decal));
              fr = flouC[0][j]; fg = flouC[1][j]; fb = flouC[2][j];
              voile = 0.28 + 0.12 * Math.cos(phase * Math.PI * 2);
            }
            r = fr + (tr - fr) * voile; g = fg + (tg - fg) * voile; b = fb + (tb - fb) * voile;
          } else if (f.motif === "miroir") {
            r = data[o] * 0.4 + tr * 0.5; g = data[o + 1] * 0.4 + tg * 0.5; b = data[o + 2] * 0.4 + tb * 0.5;
          } else {
            r = data[o] * 0.5 + tr * 0.12; g = data[o + 1] * 0.5 + tg * 0.12; b = data[o + 2] * 0.52 + tb * 0.12;
          }
        } else {
          // Position dans le plan de la surface (perspective), au point et à ses voisins de droite et du dessous :
          // l'écart donne l'empreinte du point dans la texture (pour le filtrage)
          const X = inv[0] * x + inv[1] * y + inv[2];
          const Y = inv[3] * x + inv[4] * y + inv[5];
          const Z = inv[6] * x + inv[7] * y + inv[8] || 1e-9;
          const Zx = Z + inv[6] || 1e-9, Zy = Z + inv[7] || 1e-9;
          const u = X / Z, v = Y / Z;
          const ux = (X + inv[0]) / Zx, vx = (Y + inv[3]) / Zx;
          const uy = (X + inv[1]) / Zy, vy = (Y + inv[4]) / Zy;
          const eu = Math.hypot((ux - u) * repU, (vx - v) * repV), ev = Math.hypot((uy - u) * repU, (vy - v) * repV);
          const s = (vertical ? v * repV : u * repU) * ts;
          const t = (vertical ? u * repU : v * repV) * ts;
          const c = lireFiltre(niv, s, t, Math.max(eu, ev) * ts);
          // Couleur de la lumière de la pièce
          r = c[0] * lr;
          g = c[1] * lg;
          b = c[2] * lbl;

          // Lumière de la pièce : ombres douces, reliefs (joints, poignées) et reflets conservés
          const L = lum[i], Lb = lumFlou[i];
          const ombre = Math.min(1.5, Math.max(0.35, (Lb + 0.02) / (moyLb + 0.02))) * expo;
          // Reliefs : seuls les écarts marqués (joints, arêtes, poignées) passent ; le grain de l'ancienne matière
          // (veinage d'un bois noir, texture d'un stratifié) est effacé, sinon il ressort à travers la nouvelle finition.
          const ecart = Math.log((L + plancher) / (Lb + plancher));
          const ecartType = Math.sqrt(energie[i] / Math.max(0.05, poids[i]));
          const seuil = Math.max(SEUIL_GRAIN, 2.2 * ecartType);
          const net = Math.sign(ecart) * Math.max(0, Math.abs(ecart) - seuil);
          const detail = Math.exp(Math.max(-1.2, Math.min(0.55, net)) * kDetail);
          // Reflets : seulement ceux qui ressortent du grain (une fenêtre qui se reflète, pas les fibres d'un bois)
          const brillance = net > 0 ? Math.max(0, L - Lb - 0.06) * reflet * 255 * Math.min(1, net / 0.25) : 0;
          const k = ombre * detail;
          // Grain de l'appareil photo, identique à celui du reste de l'image
          const n = gauss(i) * sigma;
          r = r * k + brillance + n; g = g * k + brillance + n; b = b * k + brillance + n;
        }

        const o = i * 4;
        out[o] = out[o] + (r - out[o]) * m;
        out[o + 1] = out[o + 1] + (g - out[o + 1]) * m;
        out[o + 2] = out[o + 2] + (b - out[o + 2]) * m;
      }
    }
  }
  return out;
}
