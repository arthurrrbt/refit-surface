// Matières du simulateur, dessinées par calcul (aucune image de fabricant) : bois, marbre, béton, métal, textile…
// Chaque motif est « raccordable » : le bord droit continue le bord gauche, le bas continue le haut. On peut donc
// le répéter sur une grande surface sans couture visible. Code pur (sans navigateur) : utilisable dans un worker.
//
// Règle de construction : toute fonction de (u, v) est périodique de période 1 (bruits à périodes entières, sinus à
// fréquences entières, cellules sur grilles repliées). Un décalage de coordonnées par un autre champ périodique
// (« déformation ») garde cette propriété : c'est ce qui donne les veines tourbillonnantes du marbre sans couture.

import type { FinitionSimulateur } from "./types";

export type Texture = { taille: number; data: Uint8ClampedArray };

// ─── Bruit raccordable ───

function hash(ix: number, iy: number, graine: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(graine, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

const lisse = (t: number) => t * t * (3 - 2 * t);
const mod = (a: number, n: number) => ((a % n) + n) % n;
const fract = (t: number) => t - Math.floor(t);

/** Bruit de valeur périodique : période px cases en x, py cases en y (valeurs 0 à 1). */
function bruit(x: number, y: number, px: number, py: number, graine: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = lisse(x - ix);
  const fy = lisse(y - iy);
  const x0 = mod(ix, px), x1 = mod(ix + 1, px), y0 = mod(iy, py), y1 = mod(iy + 1, py);
  const a = hash(x0, y0, graine), b = hash(x1, y0, graine), c = hash(x0, y1, graine), d = hash(x1, y1, graine);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Somme de bruits de plus en plus fins (aspect naturel), toujours périodique. u, v entre 0 et 1. */
function fbm(u: number, v: number, px: number, py: number, octaves: number, graine: number): number {
  let somme = 0, amp = 0.5, total = 0, fx = px, fy = py;
  for (let o = 0; o < octaves; o++) {
    somme += amp * bruit(u * fx, v * fy, fx, fy, graine + o * 17);
    total += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return somme / total;
}

/** Bruit « en crête » : lignes fines là où le bruit passe par 0,5 (fissures, veines capillaires). */
function crete(u: number, v: number, p: number, octaves: number, graine: number, epaisseur: number): number {
  return 1 - marche(0, epaisseur, Math.abs(fbm(u, v, p, p, octaves, graine) - 0.5));
}

type Cellule = { d1: number; d2: number; id: number; dx: number; dy: number };

/** Cellules de Voronoï sur une grille n × n repliée (grains de liège, grain du cuir, éclats). */
function cellules(u: number, v: number, n: number, graine: number, etirement = 1): Cellule {
  const cx = u * n, cy = v * n;
  const ix = Math.floor(cx), iy = Math.floor(cy);
  let d1 = 9, d2 = 9, id = 0, bx = 0, by = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gx = mod(ix + dx, n), gy = mod(iy + dy, n);
      const px = ix + dx + 0.1 + 0.8 * hash(gx, gy, graine), py = iy + dy + 0.1 + 0.8 * hash(gx, gy, graine + 1);
      const ex = (cx - px) * etirement, ey = cy - py;
      const d = Math.sqrt(ex * ex + ey * ey);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = hash(gx, gy, graine + 2);
        bx = ex;
        by = ey;
      } else if (d < d2) d2 = d;
    }
  }
  return { d1, d2, id, dx: bx, dy: by };
}

// ─── Couleurs ───

type RGB = [number, number, number];

export function hexVersRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const melange = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const eclaire = (c: RGB, f: number): RGB => [c[0] * f, c[1] * f, c[2] * f];
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const marche = (a: number, b: number, t: number) => lisse(clamp01((t - a) / (b - a)));
const lum = (c: RGB) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;

// ─── Motifs ───

type Pixel = (u: number, v: number) => RGB;

function graineDe(f: FinitionSimulateur) {
  return f.id.split("").reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7) % 1000;
}

function motif(f: FinitionSimulateur): Pixel {
  const c = f.couleurs.map(hexVersRgb);
  const base = c[0];
  const sombre = c[1] ?? eclaire(base, 0.8);
  const clair = c[2] ?? eclaire(base, 1.1);
  const graine = graineDe(f);

  switch (f.famille) {
    case "bois":
      return bois(base, sombre, clair, graine, f.motif === "rustique");
    case "marbre":
      if (f.motif === "granit") return granit(c, graine);
      if (f.motif === "travertin") return travertin(base, sombre, clair, graine);
      return marbre(base, sombre, clair, graine);
    case "beton":
      if (f.motif === "terrazzo") return terrazzo(c, graine);
      return beton(base, sombre, clair, graine, f.motif === "cire");
    case "metal":
      if (f.motif === "oxyde") return oxyde(base, sombre, clair, graine);
      return metalBrosse(base, sombre, clair, graine);
    case "textile":
      if (f.motif === "cuir") return cuir(base, sombre, clair, graine);
      return tissu(base, sombre, clair, graine);
    case "organique":
      if (f.motif === "tresse") return tresse(base, sombre, clair, graine);
      return liege(base, sombre, clair, graine);
    case "uni":
    case "verre":
    default:
      // Film mat : une très légère irrégularité, sinon un aplat numérique paraît « collé » sur la photo
      return (u, v) => eclaire(base, 1 + (fbm(u, v, 3, 3, 2, graine) - 0.5) * 0.028 + (fbm(u, v, 64, 64, 1, graine + 3) - 0.5) * 0.012);
  }
}

/**
 * Bois tranché sur dosse : le fil court le long de u (le rendu le tourne selon la surface). Les cernes de croissance
 * sont des cônes emboîtés ; une coupe à plat les montre en arches en U (« cathédrales ») autour du cœur, et presque
 * droits en s'en éloignant. Cerne n° = N · √(d² + A·(1 + cos 2π(K·u + φ))), d = distance au cœur (repliée pour rester
 * raccordable). Un motif contient K = 3 cœurs différents (trois « flammes » de placage côte à côte) : des portes voisines
 * n'ont pas le même dessin. Les cernes des cœurs voisins se rejoignent par un minimum doux, sans couture.
 * Espacement irrégulier (bruit), pores allongés dans le fil, fibres fines, nœuds pour les bois rustiques.
 */
function bois(base: RGB, sombre: RGB, clair: RGB, graine: number, rustique: boolean): Pixel {
  const K = 3;
  // Cernes par motif : ≈ 60 à 80 par flamme, soit un espacement réaliste de 7 à 9 mm
  const N = (55 + hash(3, 1, graine) * 20) * K;
  const coeurs = Array.from({ length: K }, (_, k) => ({
    c: (k + 0.5 + (hash(1, k + 2, graine) - 0.5) * 0.45) / K,
    phase: hash(2, k + 2, graine),
    A: (0.004 + hash(4, k + 2, graine) * 0.006) / (K * K),
    g: graine + 101 * (k + 1),
  }));
  const noeuds = rustique
    ? Array.from({ length: 6 }, (_, k) => ({ x: hash(k, 7, graine), y: hash(k, 8, graine), r: (0.01 + hash(k, 9, graine) * 0.012) / K }))
    : [];
  const sombreFort = melange(sombre, [20, 12, 6], 0.25);
  const lisse = 0.35; // largeur (en cernes) du raccord entre deux flammes

  return (u, v) => {
    // Minimum doux des cernes de chaque cœur : raccord continu entre deux flammes voisines
    let somme = 0;
    for (const h of coeurs) {
      // Le cœur ondule doucement le long du fil
      let d = v - h.c - (fbm(u, 0.5, 2 * K, 1, 2, h.g + 3) - 0.5) * (0.12 / K);
      d -= Math.round(d);
      const arche = h.A * (1 + Math.cos(2 * Math.PI * (K * u + h.phase))) * (0.6 + 0.8 * fbm(u, v, K, 2 * K, 2, h.g + 4));
      somme += Math.exp(-(N * Math.sqrt(d * d + arche)) / lisse);
    }
    let cerne = -lisse * Math.log(somme + 1e-300) + (fbm(u, v, 2 * K, 8 * K, 4, graine + 31) - 0.5) * 2.2;
    let noyau = 0;
    for (const n of noeuds) {
      let dx = u - n.x, dy = v - n.y;
      dx -= Math.round(dx);
      dy -= Math.round(dy);
      const dd = Math.sqrt((dx / 2.6) ** 2 + dy ** 2);
      cerne += Math.exp(-(dd * dd) / (n.r * n.r * 9)) * 3;
      noyau = Math.max(noyau, 1 - marche(n.r * 0.55, n.r, dd));
    }
    // Profil d'un cerne : bois de printemps clair, puis bois d'été plus foncé, transition douce (pas un trait)
    const t = fract(cerne);
    const ete = Math.pow(0.5 - 0.5 * Math.cos(2 * Math.PI * t), 2.4);
    const lisere = Math.pow(marche(0.8, 0.97, t) * (1 - marche(0.97, 1, t)), 1.5);
    // Contraste des cernes variable d'une zone à l'autre (comme sur une vraie planche)
    const force = 0.55 + 0.6 * fbm(u, v, 2 * K, 3 * K, 2, graine + 17);
    const fibres = fbm(u, v, 4 * K, 500, 2, graine + 9) - 0.5;
    const pores = marche(0.68, 0.82, fbm(u, v, 12 * K, 500, 2, graine + 21));
    const nuage = fbm(u, v, 2 * K, 3 * K, 3, graine + 13) - 0.5;
    let col = melange(clair, base, clamp01(0.5 + nuage * 1.1));
    col = melange(col, sombre, clamp01((ete * 0.4 + lisere * 0.2) * force + fibres * 0.45));
    col = melange(col, sombreFort, pores * 0.22);
    if (noyau > 0) col = melange(col, sombreFort, noyau * 0.85);
    return col;
  };
}

/** Marbre : fond nuageux, une famille de veines principales déformées (tourbillons) et un réseau de veines capillaires. */
function marbre(base: RGB, veine: RGB, nuance: RGB, graine: number): Pixel {
  const sombreFond = lum(base) < 0.3;
  return (u, v) => {
    const wx = fbm(u, v, 2, 2, 4, graine + 1) - 0.5;
    const wy = fbm(u, v, 2, 2, 4, graine + 2) - 0.5;
    const du = u + wx * 0.45, dv = v + wy * 0.45;
    const t = fbm(du, dv, 2, 2, 5, graine);
    // Veines principales : lignes diagonales légèrement ondulées, cœur net et bord fondu dans la pierre
    const champ = Math.abs(Math.sin(Math.PI * (du + 2 * dv + t * 1.3)));
    const largeur = 0.04 + 0.07 * fbm(u, v, 3, 3, 2, graine + 6);
    const coeurVeine = 1 - marche(0, largeur, champ);
    const fondu = 1 - marche(0, largeur * 5, champ);
    // Veines secondaires plus fines, qui s'estompent par endroits
    const champ2 = Math.abs(Math.sin(Math.PI * (3 * du - dv + fbm(du, dv, 3, 3, 4, graine + 4) * 1.8)));
    const secondaire = (1 - marche(0, 0.025, champ2)) * marche(0.35, 0.65, fbm(u, v, 2, 2, 2, graine + 7));
    const capillaire = crete(du, dv, 4, 4, graine + 20, 0.008) * marche(0.5, 0.8, fbm(u, v, 3, 3, 2, graine + 22));
    const nuage = fbm(du, dv, 2, 2, 5, graine + 8);
    let col = melange(base, nuance, clamp01((nuage - 0.38) * 1.6));
    col = melange(col, veine, clamp01(fondu * 0.14 + coeurVeine * 0.62 + secondaire * 0.35 + capillaire * (sombreFond ? 0.35 : 0.22)));
    // Petits cristaux brillants
    if (hash(Math.floor(u * 700), Math.floor(v * 700), graine) < 0.004) col = melange(col, [255, 255, 255], 0.25);
    return col;
  };
}

/** Granit : grains de minéraux de tailles et de couleurs différentes. */
function granit(c: RGB[], graine: number): Pixel {
  const [base, sombre = eclaire(c[0], 0.6), clair = eclaire(c[0], 1.3)] = c;
  const noir: RGB = [18, 18, 20], blanc: RGB = [235, 235, 232];
  return (u, v) => {
    const gros = cellules(u, v, 70, graine);
    const fin = cellules(u, v, 190, graine + 5);
    let col = melange(base, clair, clamp01((fbm(u, v, 4, 4, 3, graine + 9) - 0.4) * 0.8));
    if (gros.id < 0.28) col = melange(col, sombre, 0.75);
    else if (gros.id > 0.86) col = melange(col, clair, 0.6);
    if (fin.id < 0.12) col = melange(col, noir, 0.7);
    else if (fin.id > 0.93) col = melange(col, blanc, 0.55);
    return eclaire(col, 0.94 + 0.12 * marche(0, 0.5, gros.d2 - gros.d1));
  };
}

/** Travertin : strates horizontales et petites cavités allongées. */
function travertin(base: RGB, sombre: RGB, clair: RGB, graine: number): Pixel {
  return (u, v) => {
    const deformation = (fbm(u, v, 2, 3, 3, graine) - 0.5) * 0.25;
    const strates = fbm(0.5, v + deformation, 1, 14, 4, graine + 3);
    const veinage = 0.5 + 0.5 * Math.sin(2 * Math.PI * (v * 26 + deformation * 6));
    let col = melange(base, strates > 0.5 ? clair : sombre, Math.min(1, Math.abs(strates - 0.5) * 2.2));
    col = melange(col, sombre, Math.pow(veinage, 8) * 0.25);
    const trou = marche(0.76, 0.82, fbm(u, v, 16, 110, 2, graine + 8));
    col = melange(col, eclaire(sombre, 0.8), trou * 0.5);
    return col;
  };
}

/** Béton : nuages larges et doux, taches, pores ; béton ciré et enduits : traces de taloche en arcs. */
function beton(base: RGB, sombre: RGB, clair: RGB, graine: number, cire: boolean): Pixel {
  return (u, v) => {
    const wx = fbm(u, v, 2, 2, 3, graine + 30) - 0.5, wy = fbm(u, v, 2, 2, 3, graine + 31) - 0.5;
    const du = u + wx * 0.3, dv = v + wy * 0.3;
    const grand = fbm(du, dv, 3, 3, 5, graine) - 0.5;
    const tache = marche(0.62, 0.8, fbm(u, v, 5, 5, 3, graine + 4));
    const fin = fbm(u, v, 48, 48, 2, graine + 2) - 0.5;
    let col = melange(base, grand > 0 ? clair : sombre, Math.min(1, Math.abs(grand) * 1.25) + fin * 0.22);
    col = melange(col, sombre, tache * 0.22);
    if (cire) {
      // Passes de taloche : arcs larges qui se chevauchent, plus clairs sur le bord de chaque passe
      // Passes de taloche : nappes allongées et courbes, plus claires et lissées là où l'outil a appuyé
      const passe = fbm(du + 0.15 * Math.sin(2 * Math.PI * (dv * 2)), dv, 3, 5, 4, graine + 40);
      const lisse = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * (du * 3 + dv * 2 + passe * 2.5)), 3);
      col = melange(col, clair, lisse * 0.2);
      col = melange(col, sombre, marche(0.6, 0.75, passe) * 0.15);
    } else {
      const pore = cellules(u, v, 120, graine + 7);
      if (pore.id < 0.05) col = melange(col, eclaire(sombre, 0.7), (1 - marche(0.05, 0.22, pore.d1)) * 0.8);
    }
    return col;
  };
}

/** Terrazzo : éclats de couleurs de formes irrégulières sur un fond légèrement nuageux. */
function terrazzo(c: RGB[], graine: number): Pixel {
  const fond = c[0];
  const eclats = c.slice(1);
  return (u, v) => {
    let col = melange(fond, eclaire(fond, 0.94), fbm(u, v, 4, 4, 3, graine));
    for (const [n, seuil, g] of [[14, 0.5, 11], [34, 0.62, 23]] as const) {
      const e = cellules(u, v, n, graine + g, 1.3);
      if (e.id < seuil) continue;
      const r = 0.18 + 0.22 * hash(Math.floor(e.id * 9973), 1, graine) + (fbm(u, v, 40, 40, 1, graine + g) - 0.5) * 0.12;
      if (e.d1 < r) col = eclats[Math.floor(fract(e.id * 7.31) * eclats.length)];
    }
    if (hash(Math.floor(u * 400), Math.floor(v * 400), graine + 2) < 0.02) col = eclaire(col, 0.9);
    return col;
  };
}

/** Métal brossé : stries fines dans le sens du brossage et reflets allongés. */
function metalBrosse(base: RGB, sombre: RGB, clair: RGB, graine: number): Pixel {
  return (u, v) => {
    const stries = fbm(u, v, 3, 300, 3, graine) - 0.5;
    const rayure = marche(0.78, 0.9, fbm(u, v, 1, 500, 1, graine + 3));
    const reflet = fbm(u, v, 1, 3, 3, graine + 5);
    let col = melange(base, stries > 0 ? clair : sombre, Math.abs(stries) * 1.5);
    col = melange(col, clair, clamp01((reflet - 0.45) * 0.9) + rayure * 0.25);
    return col;
  };
}

function oxyde(base: RGB, sombre: RGB, clair: RGB, graine: number): Pixel {
  return (u, v) => {
    const a = fbm(u, v, 4, 4, 5, graine), b = fbm(u, v, 12, 12, 3, graine + 1);
    const coulure = marche(0.55, 0.8, fbm(u, v, 10, 2, 3, graine + 2));
    let col = melange(melange(base, sombre, clamp01((a - 0.4) * 2)), clair, clamp01((b - 0.6) * 2.5));
    col = melange(col, sombre, coulure * 0.3);
    return col;
  };
}

/** Cuir : grain en cellules (pleine fleur) avec des plis creusés et une patine. */
function cuir(base: RGB, sombre: RGB, clair: RGB, graine: number): Pixel {
  return (u, v) => {
    const g = cellules(u, v, 70, graine);
    const pli = 1 - marche(0, 0.14, g.d2 - g.d1);
    const bombe = 1 - marche(0, 0.6, g.d1);
    const patine = fbm(u, v, 3, 3, 4, graine + 3);
    let col = melange(base, clair, clamp01((patine - 0.5) * 0.8 + bombe * 0.12));
    col = melange(col, sombre, clamp01(pli * 0.6 + (0.5 - patine) * 0.3));
    return col;
  };
}

/** Tissu : toile tissée, fils irréguliers (flammes du lin) et chiné. */
function tissu(base: RGB, sombre: RGB, clair: RGB, graine: number): Pixel {
  const N = 110;
  return (u, v) => {
    const cu = u * N, cv = v * N;
    const iu = Math.floor(cu), iv = Math.floor(cv);
    const fu = cu - iu, fv = cv - iv;
    const dessus = (iu + iv) % 2 === 0; // armure toile : le fil de chaîne passe dessus une case sur deux
    const epaisChaine = 0.75 + 0.25 * fbm(u, v, 2, N, 1, graine + 1);
    const epaisTrame = 0.75 + 0.25 * fbm(u, v, N, 2, 1, graine + 2);
    const profilC = Math.sin(Math.PI * clamp01((fu - (1 - epaisChaine) / 2) / epaisChaine));
    const profilT = Math.sin(Math.PI * clamp01((fv - (1 - epaisTrame) / 2) / epaisTrame));
    const relief = dessus ? profilC * (0.6 + 0.4 * Math.sin(Math.PI * fv)) : profilT * (0.6 + 0.4 * Math.sin(Math.PI * fu));
    const chine = dessus ? hash(mod(iu, N), 3, graine) : hash(mod(iv, N), 7, graine);
    const flamme = marche(0.72, 0.85, fbm(u, v, 1, 60, 2, graine + 5));
    let col = melange(sombre, base, clamp01(0.5 + relief * 0.5));
    col = melange(col, chine > 0.5 ? clair : sombre, Math.abs(chine - 0.5) * 0.35);
    col = melange(col, clair, flamme * 0.2);
    return col;
  };
}

/** Liège : granulés agglomérés de tons différents, interstices sombres. */
function liege(base: RGB, sombre: RGB, clair: RGB, graine: number): Pixel {
  return (u, v) => {
    const g = cellules(u, v, 90, graine);
    const g2 = cellules(u, v, 200, graine + 4);
    let col = melange(sombre, clair, g.id);
    col = melange(col, base, 0.45);
    col = melange(col, g2.id > 0.5 ? clair : sombre, Math.abs(g2.id - 0.5) * 0.4);
    const interstice = 1 - marche(0, 0.12, g.d2 - g.d1);
    col = melange(col, eclaire(sombre, 0.65), interstice * 0.55);
    return col;
  };
}

/** Rotin / paille tressés : brins qui passent dessus et dessous, ombre dans les croisements. */
function tresse(base: RGB, sombre: RGB, clair: RGB, graine: number): Pixel {
  const N = 12;
  return (u, v) => {
    const cu = u * N, cv = v * N;
    const iu = Math.floor(cu), iv = Math.floor(cv);
    const fu = cu - iu, fv = cv - iv;
    const sens = (iu + iv) % 2 === 0;
    const travers = sens ? fv : fu;
    const long = sens ? fu : fv;
    const brins = 0.5 + 0.5 * Math.cos(2 * Math.PI * travers * 3);
    const bombe = Math.sin(Math.PI * long);
    const fibre = fbm(sens ? u : v, sens ? v : u, 2, 90, 2, graine) - 0.5;
    let col = melange(base, clair, clamp01(bombe * 0.4 + fibre * 0.5));
    col = melange(col, sombre, clamp01((1 - brins) * 0.55));
    const bord = Math.min(fu, 1 - fu, fv, 1 - fv);
    return eclaire(col, 0.62 + 0.38 * marche(0, 0.12, bord));
  };
}

const cache = new Map<string, Texture>();

/** Motif de la finition (mis en cache). 512 points de côté par défaut. */
export function texture(f: FinitionSimulateur, taille = 512): Texture {
  const cle = `${f.id}:${taille}:${f.couleurs.join()}:${f.motif ?? ""}`;
  const deja = cache.get(cle);
  if (deja) return deja;
  const px = motif(f);
  const data = new Uint8ClampedArray(taille * taille * 4);
  for (let j = 0; j < taille; j++) {
    for (let i = 0; i < taille; i++) {
      const [r, g, b] = px((i + 0.5) / taille, (j + 0.5) / taille);
      const k = (j * taille + i) * 4;
      data[k] = r;
      data[k + 1] = g;
      data[k + 2] = b;
      data[k + 3] = 255;
    }
  }
  const t = { taille, data };
  cache.set(cle, t);
  return t;
}

// ─── Pyramide de textures (anti-crénelage du rendu) ───

/** Niveaux de la texture, chacun deux fois plus petit (moyenne 2 × 2) : niveau 0 = pleine résolution. */
export function pyramide(t: Texture): Texture[] {
  const niveaux = [t];
  while (niveaux[niveaux.length - 1].taille > 4) {
    const p = niveaux[niveaux.length - 1];
    const n = p.taille / 2;
    const data = new Uint8ClampedArray(n * n * 4);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const a = ((2 * y) * p.taille + 2 * x) * 4, b = a + 4, c = a + p.taille * 4, d = c + 4;
        const o = (y * n + x) * 4;
        for (let k = 0; k < 3; k++) data[o + k] = (p.data[a + k] + p.data[b + k] + p.data[c + k] + p.data[d + k]) / 4;
        data[o + 3] = 255;
      }
    }
    niveaux.push({ taille: n, data });
  }
  return niveaux;
}

// ─── Pastilles du nuancier : un échantillon « photographié » ───

/** Part du motif montrée dans une pastille (un échantillon fait environ 10 à 30 cm). */
const CADRAGE: Record<FinitionSimulateur["famille"], number> = {
  bois: 0.17, uni: 1, marbre: 0.7, beton: 0.6, metal: 0.45, textile: 0.3, organique: 0.4, verre: 1,
};
/** Brillance de l'échantillon (reflet doux de la lumière en haut à gauche). */
const BRILLANT: Record<FinitionSimulateur["famille"], number> = {
  bois: 0.05, uni: 0.06, marbre: 0.12, beton: 0.03, metal: 0.18, textile: 0, organique: 0.02, verre: 0,
};

/**
 * Pastille de n × n points : le motif à l'échelle d'un échantillon, éclairé comme une photo (lumière douce venant
 * du haut à gauche, léger vignettage). Les films pour vitrages sont montrés devant une vue de fenêtre.
 */
export function pastille(f: FinitionSimulateur, n: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(n * n * 4);
  if (f.famille === "verre") return pastilleVerre(f, n, out);
  const t = texture(f, 256);
  const part = CADRAGE[f.famille];
  const ts = t.taille, tm = ts - 1;
  const brillant = BRILLANT[f.famille];
  const metal = f.famille === "metal";
  // Sur-échantillonnage 2 × 2 : bords nets sans escalier
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < 2; sy++) {
        for (let sx = 0; sx < 2; sx++) {
          const s = ((x + (sx + 0.5) / 2) / n) * part * ts, q = ((y + (sy + 0.5) / 2) / n) * part * ts;
          const ix = Math.floor(s), iy = Math.floor(q), fx = s - ix, fy = q - iy;
          const a0 = ((iy & tm) * ts + (ix & tm)) * 4, a1 = ((iy & tm) * ts + ((ix + 1) & tm)) * 4;
          const a2 = (((iy + 1) & tm) * ts + (ix & tm)) * 4, a3 = (((iy + 1) & tm) * ts + ((ix + 1) & tm)) * 4;
          const w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
          r += t.data[a0] * w0 + t.data[a1] * w1 + t.data[a2] * w2 + t.data[a3] * w3;
          g += t.data[a0 + 1] * w0 + t.data[a1 + 1] * w1 + t.data[a2 + 1] * w2 + t.data[a3 + 1] * w3;
          b += t.data[a0 + 2] * w0 + t.data[a1 + 2] * w1 + t.data[a2 + 2] * w2 + t.data[a3 + 2] * w3;
        }
      }
      const u = x / n, v = y / n;
      const lumiere = 1.05 - 0.13 * (u * 0.6 + v * 0.4);
      const bord = Math.min(u, 1 - u, v, 1 - v);
      const vignette = 0.93 + 0.07 * marche(0, 0.18, bord);
      // Reflet : tache douce (finitions satinées) ou bande verticale (métal brossé)
      const d = metal ? Math.abs(u - 0.32) * 2.2 : Math.hypot(u - 0.22, v - 0.2) * 1.6;
      const reflet = brillant * 255 * Math.exp(-d * d * 3);
      const k = lumiere * vignette;
      const o = (y * n + x) * 4;
      out[o] = (r / 4) * k + reflet;
      out[o + 1] = (g / 4) * k + reflet;
      out[o + 2] = (b / 4) * k + reflet;
      out[o + 3] = 255;
    }
  }
  return out;
}

/** Vue de fenêtre dessinée (ciel, toits, arbre), puis transformée comme par le film (même logique que le rendu). */
function pastilleVerre(f: FinitionSimulateur, n: number, out: Uint8ClampedArray): Uint8ClampedArray {
  const vue = new Float32Array(n * n * 3);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n, v = y / n;
      let col: RGB = melange([120, 170, 220], [205, 225, 240], v / 0.6);
      const toit = 0.58 + 0.06 * Math.sin(u * 9) + (u > 0.55 && u < 0.8 ? -0.12 : 0);
      if (v > toit) col = melange([150, 140, 130], [95, 88, 82], clamp01((v - toit) * 3));
      if (u > 0.55 && u < 0.8 && v > toit && fract(v * 14) < 0.35 && fract(u * 12) < 0.5) col = [70, 80, 95];
      const arbre = Math.hypot((u - 0.22) * 1.2, v - 0.5);
      if (arbre < 0.2 + (fbm(u, v, 8, 8, 2, 3) - 0.5) * 0.12) col = melange([60, 95, 55], [95, 130, 70], fbm(u, v, 12, 12, 2, 5));
      if (u > 0.21 && u < 0.24 && v > 0.6) col = [80, 60, 45];
      const o = (y * n + x) * 3;
      vue[o] = col[0];
      vue[o + 1] = col[1];
      vue[o + 2] = col[2];
    }
  }
  const teinte = hexVersRgb(f.couleurs[0]);
  const floue = flouCarre(vue, n, Math.max(2, Math.round(n * 0.06)));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const o3 = (y * n + x) * 3;
      const u = x / n, v = y / n;
      let r: number, g: number, b: number;
      if (f.motif === "depoli" || f.motif === "cannele") {
        let j = o3, voile = 0.5;
        if (f.motif === "cannele") {
          const pas = Math.max(5, n * 0.09);
          const phase = (x % pas) / pas;
          const xx = Math.min(n - 1, Math.max(0, Math.round(x + Math.sin(phase * Math.PI * 2) * pas * 0.35)));
          j = (y * n + xx) * 3;
          voile = 0.28 + 0.12 * Math.cos(phase * Math.PI * 2);
        }
        r = floue[j] + (teinte[0] - floue[j]) * voile;
        g = floue[j + 1] + (teinte[1] - floue[j + 1]) * voile;
        b = floue[j + 2] + (teinte[2] - floue[j + 2]) * voile;
      } else if (f.motif === "miroir") {
        const reflet = 0.5 + 0.5 * Math.sin((u + v) * 7);
        r = vue[o3] * 0.35 + teinte[0] * 0.55 + reflet * 22;
        g = vue[o3 + 1] * 0.35 + teinte[1] * 0.55 + reflet * 22;
        b = vue[o3 + 2] * 0.35 + teinte[2] * 0.55 + reflet * 22;
      } else {
        r = vue[o3] * 0.5 + teinte[0] * 0.12;
        g = vue[o3 + 1] * 0.5 + teinte[1] * 0.12;
        b = vue[o3 + 2] * 0.52 + teinte[2] * 0.12;
      }
      // Montant de fenêtre en haut et à gauche, pour lire « vitre »
      const cadre = u < 0.05 || v < 0.05;
      const o = (y * n + x) * 4;
      out[o] = cadre ? 235 : r;
      out[o + 1] = cadre ? 235 : g;
      out[o + 2] = cadre ? 232 : b;
      out[o + 3] = 255;
      void v;
    }
  }
  return out;
}

/** Flou de boîte (deux passes) sur une image RGB n × n. */
function flouCarre(src: Float32Array, n: number, r: number): Float32Array {
  let a = src;
  for (let passe = 0; passe < 2; passe++) {
    const tmp = new Float32Array(a.length), res = new Float32Array(a.length);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        for (let k = 0; k < 3; k++) {
          let s = 0, c = 0;
          for (let d = -r; d <= r; d++) {
            const xx = x + d;
            if (xx < 0 || xx >= n) continue;
            s += a[(y * n + xx) * 3 + k];
            c++;
          }
          tmp[(y * n + x) * 3 + k] = s / c;
        }
      }
    }
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        for (let k = 0; k < 3; k++) {
          let s = 0, c = 0;
          for (let d = -r; d <= r; d++) {
            const yy = y + d;
            if (yy < 0 || yy >= n) continue;
            s += tmp[(yy * n + x) * 3 + k];
            c++;
          }
          res[(y * n + x) * 3 + k] = s / c;
        }
      }
    }
    a = res;
  }
  return a;
}
