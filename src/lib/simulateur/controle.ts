// Contrôle qualité du rendu, AVANT de le montrer au client. Code pur (tableaux de nombres) : exécuté dans le Web
// Worker juste après le calcul, et testable hors navigateur.
//
// Avant le rendu (contours) :
//   1. Surface vide ou minuscule (< 0,1 % de la photo) : non habillée.
//   2. Surface aberrante (> 85 % de la photo : le contour a « débordé » sur toute la pièce) : non habillée.
//   3. Chevauchements : un point n'appartient qu'à une surface (la dernière choisie l'emporte), jamais deux matières
//      mélangées.
//   4. Accroche des bords : les bords du contour doivent tomber sur de vrais bords de la photo (gradient de luminosité
//      plus fort que la moyenne). Sinon, on le signale : le contour est sans doute à retoucher.
// Après le rendu (image) :
//   5. Rien n'a changé hors des surfaces : chaque point hors contour doit être identique à la photo d'origine ;
//      un écart est corrigé en recopiant l'original.
//   6. Couleur fidèle : la teinte moyenne posée (a*, b* dans l'espace Lab, sans la luminosité qui suit l'éclairage)
//      doit rester proche de celle de la finition éclairée par la pièce ; sinon on la recale.
//   7. Pas de zones brûlées ni bouchées : trop de points saturés (blanc pur ou noir pur) sur une surface claire ou
//      moyenne → compression douce des hautes lumières.

import type { Couche, PhotoPreparee } from "./rendu";
import { LIBELLES } from "./libelles";
import { hexVersRgb } from "./textures";

export type Controle = { nom: string; ok: boolean; corrige: boolean; detail: string };

const AIRE_MIN = 0.001;
const AIRE_MAX = 0.85;

type RGB = [number, number, number];

function versLab([r, g, b]: RGB): RGB {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const R = lin(r), G = lin(g), B = lin(b);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

const nomCouche = (c: Couche) => `${LIBELLES[c.surface] ?? "Surface"} (${c.finition.nom})`;

/** Contrôles 1 à 4 : renvoie les couches à rendre (masques corrigés) et le compte rendu. */
export function controlerAvant(photo: PhotoPreparee, couches: Couche[]): { couches: Couche[]; controles: Controle[] } {
  const { width: W, height: H, lum } = photo;
  const n = W * H;
  const controles: Controle[] = [];

  // 1 et 2 : tailles
  const gardees: Couche[] = [];
  const vides: string[] = [], aberrantes: string[] = [];
  for (const c of couches) {
    let s = 0;
    for (let i = 0; i < n; i++) s += c.masque[i];
    const aire = s / n;
    if (aire < AIRE_MIN) vides.push(nomCouche(c));
    else if (aire > AIRE_MAX) aberrantes.push(nomCouche(c));
    else gardees.push(c);
  }
  controles.push({
    nom: "Surfaces détectées",
    ok: !vides.length,
    corrige: vides.length > 0,
    detail: vides.length ? `Trop petite pour être habillée : ${vides.join(", ")}.` : "Chaque surface choisie a un contour.",
  });
  controles.push({
    nom: "Aucun débordement global",
    ok: !aberrantes.length,
    corrige: aberrantes.length > 0,
    detail: aberrantes.length ? `Contour couvrant presque toute la photo, écarté : ${aberrantes.join(", ")}.` : "Aucun contour ne couvre la pièce entière.",
  });

  // 3 : chevauchements — en partant de la dernière couche (posée par-dessus), chaque couche plus ancienne perd ce que
  // les suivantes recouvrent déjà
  let chevauche = 0;
  if (gardees.length > 1) {
    const pris = new Float32Array(n);
    for (let k = gardees.length - 1; k >= 0; k--) {
      const m = gardees[k].masque;
      let copie: Float32Array | null = null;
      for (let i = 0; i < n; i++) {
        if (m[i] <= 0) continue;
        const libre = 1 - pris[i];
        if (m[i] > libre + 0.02) {
          copie ??= m.slice();
          copie[i] = Math.max(0, libre);
          chevauche++;
        }
      }
      if (copie) gardees[k] = { ...gardees[k], masque: copie };
      const mm = gardees[k].masque;
      for (let i = 0; i < n; i++) pris[i] = Math.min(1, pris[i] + mm[i]);
    }
  }
  controles.push({
    nom: "Pas de mélange entre surfaces",
    ok: chevauche === 0,
    corrige: chevauche > 0,
    detail: chevauche ? `${chevauche} points partagés entre deux surfaces, attribués à la dernière choisie.` : "Chaque point de la photo n'a qu'une finition.",
  });

  // 4 : accroche des bords (gradient au bord du contour comparé au gradient moyen de la photo)
  let gradMoyen = 0, nb = 0;
  for (let y = 1; y < H - 1; y += 2) {
    for (let x = 1; x < W - 1; x += 2) {
      const i = y * W + x;
      gradMoyen += Math.abs(lum[i + 1] - lum[i - 1]) + Math.abs(lum[i + W] - lum[i - W]);
      nb++;
    }
  }
  gradMoyen /= Math.max(1, nb);
  const flous: string[] = [];
  for (const c of gardees) {
    const m = c.masque;
    let g = 0, b = 0;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        // Bord du contour, hors bords de la photo (une surface coupée par le cadre n'a pas de « vrai » bord là)
        if (m[i] < 0.25 || m[i] > 0.75 || x < 3 || y < 3 || x > W - 4 || y > H - 4) continue;
        g += Math.abs(lum[i + 1] - lum[i - 1]) + Math.abs(lum[i + W] - lum[i - W]);
        b++;
      }
    }
    if (b > 50 && g / b < gradMoyen * 1.1) flous.push(nomCouche(c));
  }
  controles.push({
    nom: "Contours calés sur la photo",
    ok: !flous.length,
    corrige: false,
    detail: flous.length
      ? `Contour peu marqué, à vérifier (touchez « Ajouter » ou « Retirer » pour l'ajuster) : ${flous.join(", ")}.`
      : "Les bords des surfaces suivent les arêtes réelles de la pièce.",
  });
  return { couches: gardees, controles };
}

/** Contrôles 5 à 7 sur l'image calculée (corrigée sur place). */
export function controlerApres(photo: PhotoPreparee, couches: Couche[], out: Uint8ClampedArray, lumiere: RGB = [1, 1, 1]): Controle[] {
  const { width: W, height: H, data } = photo;
  const n = W * H;
  const controles: Controle[] = [];

  // 5 : rien n'a changé hors des surfaces
  const couvert = new Float32Array(n);
  for (const c of couches) for (let i = 0; i < n; i++) couvert[i] += c.masque[i];
  let restaures = 0;
  for (let i = 0; i < n; i++) {
    if (couvert[i] > 0.004) continue;
    const o = i * 4;
    if (out[o] !== data[o] || out[o + 1] !== data[o + 1] || out[o + 2] !== data[o + 2]) {
      out[o] = data[o];
      out[o + 1] = data[o + 1];
      out[o + 2] = data[o + 2];
      restaures++;
    }
  }
  controles.push({
    nom: "Reste de la photo intact",
    ok: restaures === 0,
    corrige: restaures > 0,
    detail: restaures ? `${restaures} points modifiés hors des surfaces, remis comme à l'origine.` : "Seules les surfaces choisies ont changé.",
  });

  // 6 et 7 : couleur fidèle, pas de zones brûlées
  const recalees: string[] = [], adoucies: string[] = [];
  for (const c of couches) {
    if (c.finition.famille === "verre") continue; // un film transforme la vue : pas de « couleur attendue »
    const m = c.masque;
    let r = 0, g = 0, b = 0, k = 0, satures = 0;
    for (let i = 0; i < n; i++) {
      if (m[i] < 0.9) continue;
      const o = i * 4;
      r += out[o];
      g += out[o + 1];
      b += out[o + 2];
      k++;
      if (Math.max(out[o], out[o + 1], out[o + 2]) >= 254 || Math.min(out[o], out[o + 1], out[o + 2]) <= 0) satures++;
    }
    if (k < 100) continue;
    // Teinte attendue : couleur moyenne de la finition, sous la lumière de la pièce
    const cs = c.finition.couleurs.map(hexVersRgb);
    const poids = cs.length === 1 ? [1] : cs.map((_, j) => (j === 0 ? 0.6 : 0.4 / (cs.length - 1)));
    const attendu = [0, 1, 2].map((ch) => cs.reduce((s, col, j) => s + col[ch] * poids[j], 0) * lumiere[ch]) as RGB;
    const moyen: RGB = [r / k, g / k, b / k];
    const la = versLab(attendu), lm = versLab(moyen);
    const ecart = Math.hypot(la[1] - lm[1], la[2] - lm[2]);
    if (ecart > 10) {
      // Recalage de la teinte : gain par canal vers la teinte attendue, à luminosité égale
      const lumA = 0.2126 * attendu[0] + 0.7152 * attendu[1] + 0.0722 * attendu[2];
      const lumM = 0.2126 * moyen[0] + 0.7152 * moyen[1] + 0.0722 * moyen[2];
      const gains = [0, 1, 2].map((ch) => ((attendu[ch] / Math.max(1, lumA)) * lumM) / Math.max(1, moyen[ch]));
      for (let i = 0; i < n; i++) {
        const w = m[i];
        if (w < 0.01) continue;
        const o = i * 4;
        for (let ch = 0; ch < 3; ch++) out[o + ch] = out[o + ch] * (1 + (gains[ch] - 1) * w);
      }
      recalees.push(nomCouche(c));
    }
    // Zones brûlées : au-delà de 6 % de points saturés (hors finitions noires ou blanches, où c'est normal)
    const lumFin = 0.2126 * attendu[0] + 0.7152 * attendu[1] + 0.0722 * attendu[2];
    if (satures / k > 0.06 && lumFin > 40 && lumFin < 225) {
      for (let i = 0; i < n; i++) {
        const w = m[i];
        if (w < 0.01) continue;
        const o = i * 4;
        for (let ch = 0; ch < 3; ch++) {
          const v = out[o + ch];
          // Genou doux : au-dessus de 200, la valeur est comprimée vers 250 au lieu d'être écrêtée
          const doux = v > 200 ? 200 + (50 * (v - 200)) / (v - 200 + 50) : v;
          out[o + ch] = v + (doux - v) * w;
        }
      }
      adoucies.push(nomCouche(c));
    }
  }
  controles.push({
    nom: "Couleur fidèle à la finition",
    ok: !recalees.length,
    corrige: recalees.length > 0,
    detail: recalees.length ? `Teinte recalée sur la finition : ${recalees.join(", ")}.` : "La teinte posée correspond à la finition choisie, sous la lumière de la pièce.",
  });
  controles.push({
    nom: "Lumière naturelle",
    ok: !adoucies.length,
    corrige: adoucies.length > 0,
    detail: adoucies.length ? `Reflets trop forts adoucis : ${adoucies.join(", ")}.` : "Ni zone brûlée ni zone bouchée.",
  });
  return controles;
}
