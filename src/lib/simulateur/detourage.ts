// Détourage précis au toucher : modèle open source SlimSAM (Apache 2.0), exécuté dans le navigateur du visiteur.
//
// Le modèle « regarde » la photo une fois (encodeur, quelques secondes), puis chaque toucher donne en une fraction de seconde
// le contour exact de l'élément touché (porte, façade, crédence…). Rien n'est envoyé : la photo reste sur l'appareil.
// Fichiers du modèle : public/modeles/slimsam/ (Xenova/slimsam-77-uniform, version quantifiée) ; moteur : onnxruntime-web (MIT).
//
// Code sans dépendance au navigateur : le moteur ONNX est fourni par l'appelant (Web Worker du site, ou Node pour les tests).

import type { ImageRGBA } from "./rendu";

/** Sous-ensemble d'onnxruntime-web utilisé ici (même interface dans le navigateur et sous Node). */
export type MoteurOnnx = {
  Tensor: new (type: "float32" | "int64", data: Float32Array | BigInt64Array, dims: number[]) => unknown;
  InferenceSession: { create: (modele: string | Uint8Array, options?: object) => Promise<SessionOnnx> };
};
type SessionOnnx = { run: (entrees: Record<string, unknown>) => Promise<Record<string, { data: unknown; dims: readonly number[] }>> };

const COTE = 1024; // le modèle travaille sur une image de 1024 px de côté
const MASQUE = 256; // résolution des masques renvoyés
const MOYENNE = [0.485, 0.456, 0.406];
const ECART = [0.229, 0.224, 0.225];

export type Detoureur = { encodeur: SessionOnnx; decodeur: SessionOnnx; ort: MoteurOnnx };

/** Photo « lue » par le modèle : tout ce qu'il faut pour détourer instantanément à chaque toucher. */
export type Plongement = {
  emb: unknown;
  pos: unknown;
  /** Dimensions de la photo redimensionnée (côté long = 1024) */
  lw: number;
  lh: number;
};

export async function chargerDetoureur(ort: MoteurOnnx, encodeur: string | Uint8Array, decodeur: string | Uint8Array): Promise<Detoureur> {
  const options = { executionProviders: ["wasm"], graphOptimizationLevel: "all" };
  const [e, d] = await Promise.all([ort.InferenceSession.create(encodeur, options), ort.InferenceSession.create(decodeur, options)]);
  return { encodeur: e, decodeur: d, ort };
}

/** Redimensionne (côté long 1024, bilinéaire), normalise et place la photo dans un carré de 1024 (complété par des zéros). */
function pretraiter(img: ImageRGBA): { donnees: Float32Array; lw: number; lh: number } {
  const { width: W, height: H, data } = img;
  const k = COTE / Math.max(W, H);
  const lw = Math.round(W * k), lh = Math.round(H * k);
  const plan = COTE * COTE;
  const out = new Float32Array(3 * plan);
  for (let y = 0; y < lh; y++) {
    const sy = Math.min(H - 1, Math.max(0, (y + 0.5) / k - 0.5));
    const y0 = Math.floor(sy), y1 = Math.min(H - 1, y0 + 1), ty = sy - y0;
    for (let x = 0; x < lw; x++) {
      const sx = Math.min(W - 1, Math.max(0, (x + 0.5) / k - 0.5));
      const x0 = Math.floor(sx), x1 = Math.min(W - 1, x0 + 1), tx = sx - x0;
      const a = (y0 * W + x0) * 4, b = (y0 * W + x1) * 4, c = (y1 * W + x0) * 4, d = (y1 * W + x1) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const v = (data[a + ch] * (1 - tx) + data[b + ch] * tx) * (1 - ty) + (data[c + ch] * (1 - tx) + data[d + ch] * tx) * ty;
        out[ch * plan + y * COTE + x] = (v / 255 - MOYENNE[ch]) / ECART[ch];
      }
    }
  }
  return { donnees: out, lw, lh };
}

/** Lecture de la photo par le modèle (l'étape longue : une seule fois par photo). */
export async function encoder(d: Detoureur, img: ImageRGBA): Promise<Plongement> {
  const { donnees, lw, lh } = pretraiter(img);
  const r = await d.encodeur.run({ pixel_values: new d.ort.Tensor("float32", donnees, [1, 3, COTE, COTE]) });
  return { emb: r.image_embeddings, pos: r.image_positional_embeddings, lw, lh };
}

export type PointDetourage = { x: number; y: number; positif: boolean };

/** Les trois propositions de contour du modèle pour un ou plusieurs points (du plus fin au plus large). */
export type Propositions = { masques: Float32Array[]; scores: number[] };

/** Détoure à partir de points en coordonnées relatives (0 à 1). */
export async function detourer(d: Detoureur, p: Plongement, points: PointDetourage[]): Promise<Propositions> {
  const n = points.length;
  const coords = new Float32Array(n * 2);
  const etiquettes = new BigInt64Array(n);
  points.forEach((pt, i) => {
    coords[i * 2] = pt.x * p.lw;
    coords[i * 2 + 1] = pt.y * p.lh;
    etiquettes[i] = pt.positif ? BigInt(1) : BigInt(0);
  });
  const r = await d.decodeur.run({
    input_points: new d.ort.Tensor("float32", coords, [1, 1, n, 2]),
    input_labels: new d.ort.Tensor("int64", etiquettes, [1, 1, n]),
    image_embeddings: p.emb,
    image_positional_embeddings: p.pos,
  });
  const brut = r.pred_masks.data as Float32Array;
  const nb = r.pred_masks.dims[2] ?? 3;
  const taille = MASQUE * MASQUE;
  const masques = Array.from({ length: nb }, (_, i) => brut.slice(i * taille, (i + 1) * taille));
  // Un toucher désigne UN élément : on ne garde que le morceau qui contient le point touché
  const touche = points.find((pt) => pt.positif);
  if (touche) {
    const gx = Math.floor(((touche.x * p.lw) / COTE) * MASQUE), gy = Math.floor(((touche.y * p.lh) / COTE) * MASQUE);
    for (const m of masques) nettoyerMasque(m, gx, gy);
  }
  return { masques, scores: Array.from(r.iou_scores.data as Float32Array) };
}

/**
 * Nettoie une proposition du modèle (grille 256 × 256, sur place) : garde le morceau d'un seul tenant qui contient le
 * point touché (ou, à défaut, le plus grand), efface les éclats isolés et rebouche les petits trous. Sans cela, une
 * proposition « mouchetée » donne un rendu flou par endroits.
 */
export function nettoyerMasque(m: Float32Array, gx: number, gy: number): void {
  const N = MASQUE, n = N * N;
  // Morceaux d'un seul tenant, pour le dedans (v > 0) comme pour le dehors
  const etiquette = new Int32Array(n).fill(-1);
  const tailles: number[] = [], dedans: boolean[] = [], auBord: boolean[] = [];
  const pile: number[] = [];
  for (let i = 0; i < n; i++) {
    if (etiquette[i] >= 0) continue;
    const dans = m[i] > 0, k = tailles.length;
    let t = 0, bord = false;
    etiquette[i] = k;
    pile.push(i);
    while (pile.length) {
      const j = pile.pop()!;
      t++;
      const x = j % N, y = (j - x) / N;
      if (x === 0 || y === 0 || x === N - 1 || y === N - 1) bord = true;
      for (const v of [x > 0 ? j - 1 : -1, x < N - 1 ? j + 1 : -1, j - N, j + N]) {
        if (v >= 0 && v < n && etiquette[v] < 0 && m[v] > 0 === dans) {
          etiquette[v] = k;
          pile.push(v);
        }
      }
    }
    tailles.push(t);
    dedans.push(dans);
    auBord.push(bord);
  }
  // Morceau touché : celui du point, sinon le plus proche dans un petit rayon, sinon le plus grand
  let garde = -1;
  const cx = Math.min(N - 1, Math.max(0, gx)), cy = Math.min(N - 1, Math.max(0, gy));
  for (let r = 0; r <= 4 && garde < 0; r++) {
    for (let y = Math.max(0, cy - r); y <= Math.min(N - 1, cy + r) && garde < 0; y++) {
      for (let x = Math.max(0, cx - r); x <= Math.min(N - 1, cx + r); x++) {
        const k = etiquette[y * N + x];
        if (dedans[k]) {
          garde = k;
          break;
        }
      }
    }
  }
  if (garde < 0) tailles.forEach((t, k) => dedans[k] && (garde < 0 || t > tailles[garde]) && (garde = k));
  if (garde < 0) return;
  const trouMax = Math.max(6, tailles[garde] * 0.01);
  for (let i = 0; i < n; i++) {
    const k = etiquette[i];
    if (dedans[k]) {
      if (k !== garde) m[i] = -8; // éclat isolé
    } else if (!auBord[k] && tailles[k] <= trouMax) m[i] = 8; // petit trou (rebouché même s'il borde un éclat effacé : sans effet visible)
  }
}

/**
 * Agrandit un masque du modèle (256 × 256, valeurs « logit ») à la taille voulue, bords adoucis d'un pixel.
 * Le masque couvre le carré de 1024 : seule la partie occupée par la photo est reprise.
 */
export function agrandirMasque(logits: Float32Array, p: Pick<Plongement, "lw" | "lh">, W: number, H: number): Float32Array {
  const out = new Float32Array(W * H);
  const fx = (p.lw / COTE) * MASQUE, fy = (p.lh / COTE) * MASQUE; // étendue utile dans la grille 256
  for (let y = 0; y < H; y++) {
    const sy = Math.min(MASQUE - 1, Math.max(0, ((y + 0.5) / H) * fy - 0.5));
    const y0 = Math.floor(sy), y1 = Math.min(MASQUE - 1, y0 + 1), ty = sy - y0;
    for (let x = 0; x < W; x++) {
      const sx = Math.min(MASQUE - 1, Math.max(0, ((x + 0.5) / W) * fx - 0.5));
      const x0 = Math.floor(sx), x1 = Math.min(MASQUE - 1, x0 + 1), tx = sx - x0;
      const v =
        (logits[y0 * MASQUE + x0] * (1 - tx) + logits[y0 * MASQUE + x1] * tx) * (1 - ty) +
        (logits[y1 * MASQUE + x0] * (1 - tx) + logits[y1 * MASQUE + x1] * tx) * ty;
      // Transition franche mais sans escalier : le modèle donne un bord net, on l'adoucit sur ~1 pixel
      out[y * W + x] = Math.min(1, Math.max(0, 0.5 + v * 0.35));
    }
  }
  return out;
}


// ─── Segmentation automatique (« segment everything », méthode du générateur automatique de masques de SAM) ───
//
// 1. Une grille de points couvre la photo ; on la parcourt du plus grossier au plus fin (pas de 8, 4, 2 puis 1 case).
// 2. Pour chaque point qui ne tombe pas déjà dans un élément trouvé, le modèle propose trois contours.
// 3. On ne garde qu'un contour sûr (IoU prédite ≥ 0,8) et stable : stabilité = |m > +1| / |m > −1|, c.-à-d. l'accord
//    entre le contour pris un peu plus serré et un peu plus large (≥ 0,88) ; un contour qui « bouge » est douteux.
// 4. Suppression des doublons : un contour dont moins de la moitié est neuve est écarté ; sinon on lui retire ce qui
//    appartient déjà aux éléments précédents (les éléments restent disjoints, comme les pièces d'un puzzle).
// Sauter les points déjà couverts divise le nombre d'appels au modèle par 5 à 10 sur une photo de cuisine.

export type ElementAuto = { logits: Float32Array; score: number; stabilite: number; aire: number; point: { x: number; y: number }; cases: number };

export function stabilite(m: Float32Array, decalage = 1): number {
  let serre = 0, large = 0;
  for (let i = 0; i < m.length; i++) {
    if (m[i] > decalage) serre++;
    if (m[i] > -decalage) large++;
  }
  return large ? serre / large : 0;
}

export async function segmenterTout(
  d: Detoureur,
  p: Plongement,
  { cote = 24, appelsMax = 150, dureeMax = 12000, sureteMin = 0.8, stabiliteMin = 0.88, aireMax = 0.6 } = {},
  progres?: (part: number) => void,
): Promise<{ elements: ElementAuto[]; appels: number }> {
  const N = MASQUE;
  const gw = Math.ceil((p.lw / COTE) * N), gh = Math.ceil((p.lh / COTE) * N);
  const surface = gw * gh;
  const pris = new Uint8Array(N * N);
  const elements: ElementAuto[] = [];
  const vus = new Set<number>();
  const points: [number, number][] = [];
  for (const pas of [8, 4, 2, 1]) {
    for (let j = 0; j < cote; j += pas) {
      for (let i = 0; i < cote; i += pas) {
        const k = j * cote + i;
        if (vus.has(k)) continue;
        vus.add(k);
        points.push([(i + 0.5) / cote, (j + 0.5) / cote]);
      }
    }
  }
  const debut = Date.now();
  let appels = 0;
  for (let n = 0; n < points.length; n++) {
    const [x, y] = points[n];
    const gx = Math.min(gw - 1, Math.floor(x * gw)), gy = Math.min(gh - 1, Math.floor(y * gh));
    if (pris[gy * N + gx]) continue;
    if (appels >= appelsMax || Date.now() - debut > dureeMax) break;
    appels++;
    progres?.(Math.min(1, n / points.length));
    const r = await detourer(d, p, [{ x, y, positif: true }]);
    // Choix du contour : le plus sûr parmi les contours fiables ; à sûreté presque égale, le plus grand (une façade
    // entière plutôt que son panneau central)
    let choix = -1;
    const mesures = r.masques.map((m, k) => {
      let c = 0;
      for (let yy = 0; yy < gh; yy++) for (let xx = 0; xx < gw; xx++) if (m[yy * N + xx] > 0) c++;
      return { k, cases: c, aire: c / surface, stab: stabilite(m), score: r.scores[k] };
    });
    const fiables = mesures.filter((m) => m.score >= sureteMin && m.stab >= stabiliteMin && m.aire <= aireMax && m.cases > 6);
    if (!fiables.length) continue;
    const meilleur = Math.max(...fiables.map((m) => m.score));
    for (const m of fiables) if (m.score >= meilleur - 0.03 && (choix < 0 || m.cases > mesures[choix].cases)) choix = m.k;
    const m = r.masques[choix];
    let neuves = 0;
    for (let i = 0; i < N * N; i++) if (m[i] > 0 && !pris[i]) neuves++;
    if (neuves < mesures[choix].cases * 0.5) continue;
    let cases = 0;
    for (let i = 0; i < N * N; i++) {
      if (m[i] <= 0) continue;
      if (pris[i]) m[i] = Math.min(m[i], -4);
      else {
        pris[i] = 1;
        cases++;
      }
    }
    elements.push({ logits: m, score: mesures[choix].score, stabilite: mesures[choix].stab, aire: cases / surface, point: { x, y }, cases });
  }
  progres?.(1);
  return { elements, appels };
}

// ─── Évidement : retirer d'un grand élément les objets « chargés » qu'il englobe (four, micro-ondes, hotte vitrée) ───
//
// Le modèle rend parfois en un seul morceau une rangée de façades ET le four encastré. Un four se distingue par ses
// contours nombreux et contrastés (vitre, boutons, poignée) : on calcule l'agitation de la photo (moyenne locale du
// gradient de luminosité), on « touche » les endroits les plus agités du morceau, et si l'objet détouré à cet endroit
// est nettement plus agité que le reste (×1,6), on le retire — exactement ce que ferait le visiteur avec « Retirer ».

/** Gradient de luminosité moyen par case de la grille 256 (lum256 : luminosité moyenne de chaque case), adouci. */
export function agitation(lum256: Float32Array): Float32Array {
  const N = MASQUE, g = new Float32Array(N * N);
  for (let y = 1; y < N - 1; y++) {
    for (let x = 1; x < N - 1; x++) {
      const i = y * N + x;
      g[i] = Math.hypot(lum256[i + 1] - lum256[i - 1], lum256[i + N] - lum256[i - N]);
    }
  }
  // Moyenne glissante 7 × 7 (deux passes)
  const r = 3, tmp = new Float32Array(N * N), out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let s = 0, c = 0;
      for (let d = -r; d <= r; d++) {
        if (x + d < 0 || x + d >= N) continue;
        s += g[y * N + x + d];
        c++;
      }
      tmp[y * N + x] = s / c;
    }
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let s = 0, c = 0;
      for (let d = -r; d <= r; d++) {
        if (y + d < 0 || y + d >= N) continue;
        s += tmp[(y + d) * N + x];
        c++;
      }
      out[y * N + x] = s / c;
    }
  }
  return out;
}

export async function evider(d: Detoureur, p: Plongement, elements: ElementAuto[], agite: Float32Array, { aireMin = 0.04, touchersMax = 2 } = {}): Promise<number> {
  const N = MASQUE;
  let retraits = 0;
  for (const e of elements) {
    if (e.aire < aireMin) continue;
    const dedans = new Uint8Array(N * N);
    let nDedans = 0;
    for (let i = 0; i < N * N; i++) {
      if (e.logits[i] <= 0) continue;
      dedans[i] = 1;
      nDedans++;
    }
    // Cœur du morceau (à 3 cases du bord) : les bords sont toujours « agités », on ne les touche pas
    const coeur = new Uint8Array(N * N);
    let somme = 0, nCoeur = 0;
    for (let y = 3; y < N - 3; y++) {
      for (let x = 3; x < N - 3; x++) {
        const i = y * N + x;
        if (!dedans[i] || !dedans[i - 3] || !dedans[i + 3] || !dedans[i - 3 * N] || !dedans[i + 3 * N]) continue;
        coeur[i] = 1;
        somme += agite[i];
        nCoeur++;
      }
    }
    if (nCoeur < 50) continue;
    const moyenne = somme / nCoeur;
    for (let t = 0; t < touchersMax; t++) {
      let best = -1;
      for (let i = 0; i < N * N; i++) if (coeur[i] && agite[i] > moyenne * 2.2 && (best < 0 || agite[i] > agite[best])) best = i;
      if (best < 0) break;
      const bx = best % N, by = Math.floor(best / N);
      // On ne retouchera pas autour de ce point
      for (let y = Math.max(0, by - 12); y <= Math.min(N - 1, by + 12); y++) for (let x = Math.max(0, bx - 12); x <= Math.min(N - 1, bx + 12); x++) coeur[y * N + x] = 0;
      // Zone agitée d'un seul tenant autour du point (vitre + cadre + boutons d'un four) : on touche son centre ET le
      // point le plus agité, pour que le modèle rende l'appareil entier et pas seulement un bouton
      let x0 = bx, x1 = bx, y0 = by, y1 = by;
      const vu = new Uint8Array(N * N), pile = [best];
      vu[best] = 1;
      while (pile.length) {
        const i = pile.pop()!;
        const x = i % N, y = Math.floor(i / N);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (const j of [i - 1, i + 1, i - N, i + N]) {
          if (j < 0 || j >= N * N || vu[j] || !dedans[j] || agite[j] < moyenne * 1.6) continue;
          vu[j] = 1;
          pile.push(j);
        }
      }
      const versPoint = (gx: number, gy: number) => ({ x: (((gx + 0.5) / N) * COTE) / p.lw, y: (((gy + 0.5) / N) * COTE) / p.lh, positif: true });
      const point = versPoint(bx, by);
      const centre = versPoint((x0 + x1) / 2, (y0 + y1) / 2);
      const essais = [await detourer(d, p, [centre, point]), await detourer(d, p, [centre])];
      let choix = -1, choixCases = 0, r = essais[0];
      for (const rr of essais) {
        rr.masques.forEach((m, k) => {
          if (rr.scores[k] < 0.75 || stabilite(m) < 0.8) return;
          let c = 0, inter = 0;
          for (let i = 0; i < N * N; i++) {
            if (m[i] <= 0) continue;
            c++;
            if (dedans[i]) inter++;
          }
          if (!c || inter / c < 0.85 || c < nDedans * 0.01 || c > nDedans * 0.45) return;
          if (c > choixCases) {
            choix = k;
            choixCases = c;
            r = rr;
          }
        });
      }
      if (choix < 0) continue;
      const m = r.masques[choix];
      let sObj = 0, nObj = 0, sReste = 0, nReste = 0;
      for (let i = 0; i < N * N; i++) {
        if (!dedans[i]) continue;
        if (m[i] > 0) {
          sObj += agite[i];
          nObj++;
        } else {
          sReste += agite[i];
          nReste++;
        }
      }
      if (!nObj || !nReste || sObj / nObj < 1.6 * (sReste / nReste)) continue;
      for (let i = 0; i < N * N; i++) {
        if (m[i] <= 0 || !dedans[i]) continue;
        e.logits[i] = Math.min(e.logits[i], -m[i]);
        dedans[i] = 0;
        coeur[i] = 0;
        e.cases--;
      }
      retraits++;
    }
  }
  return retraits;
}
