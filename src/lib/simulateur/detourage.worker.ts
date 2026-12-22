// Web Worker du détourage précis : modèle SlimSAM (Apache 2.0) exécuté par onnxruntime-web (MIT), servis par le site.
// Chargé seulement quand un visiteur envoie sa propre photo. Chemins relatifs uniquement (worker compilé à part).

import * as ort from "onnxruntime-web/wasm";
import { agitation, chargerDetoureur, detourer, encoder, evider, segmenterTout, type Detoureur, type MoteurOnnx, type Plongement } from "./detourage";
import type { DemandeDetourage, ImageRGBA, Reponse, SegmentAuto } from "./protocole";

const ctx = self as unknown as {
  postMessage(message: Reponse, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent<DemandeDetourage>) => void) | null;
  crossOriginIsolated?: boolean;
};

// Seul le fichier .wasm est servi par le site ; son code d'amorçage (.mjs) est déjà inclus dans le paquet compilé.
// (Un simple préfixe "/modeles/ort/" ferait aussi chercher le .mjs à cette adresse, où il n'existe pas.)
ort.env.wasm.wasmPaths = { wasm: new URL("/modeles/ort/ort-wasm-simd-threaded.wasm", self.location.origin).href };
// Plusieurs cœurs seulement si la page est isolée (SharedArrayBuffer) ; sinon un seul, c'est plus lent mais sûr
ort.env.wasm.numThreads = ctx.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;

const MODELE = "/modeles/slimsam/";
// Tailles connues : la barre de progression reste juste même si le serveur compresse (pas de Content-Length)
const FICHIERS = { encodeur: ["vision_encoder_quantized.onnx", 8882165], decodeur: ["prompt_encoder_mask_decoder_quantized.onnx", 4903810] } as const;

let detoureur: Promise<Detoureur> | null = null;
let plongement: Plongement | null = null;
let image: ImageRGBA | null = null;

/** Luminosité moyenne de chaque case de la grille 256 (carré de 1024 du modèle). */
function luminosite256(p: Plongement, img: ImageRGBA): Float32Array {
  const k = p.lw / img.width;
  const out = new Float32Array(256 * 256), n = new Float32Array(256 * 256);
  for (let y = 0; y < img.height; y++) {
    const gy = Math.min(255, Math.floor((y * k) / 4));
    for (let x = 0; x < img.width; x++) {
      const gx = Math.min(255, Math.floor((x * k) / 4));
      const o = (y * img.width + x) * 4;
      out[gy * 256 + gx] += 0.2126 * img.data[o] + 0.7152 * img.data[o + 1] + 0.0722 * img.data[o + 2];
      n[gy * 256 + gx]++;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = n[i] ? out[i] / n[i] : 0;
  return out;
}

/** Couleur moyenne et irrégularité de luminosité d'un élément, lues sur la photo (grille 256 du carré de 1024). */
function apparence(logits: Float32Array, p: Plongement, img: ImageRGBA): Pick<SegmentAuto, "couleur" | "grain"> {
  const k = p.lw / img.width; // photo → carré de 1024
  let r = 0, g = 0, b = 0, l = 0, l2 = 0, n = 0;
  for (let i = 0; i < logits.length; i++) {
    if (logits[i] <= 0) continue;
    const x = Math.min(img.width - 1, Math.floor((((i % 256) + 0.5) * 4) / k));
    const y = Math.min(img.height - 1, Math.floor(((Math.floor(i / 256) + 0.5) * 4) / k));
    const o = (y * img.width + x) * 4;
    const R = img.data[o], G = img.data[o + 1], B = img.data[o + 2];
    const L = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    r += R; g += G; b += B; l += L; l2 += L * L; n++;
  }
  if (!n) return { couleur: [0, 0, 0], grain: 0 };
  return { couleur: [r / n, g / n, b / n], grain: Math.sqrt(Math.max(0, l2 / n - (l / n) ** 2)) };
}
// Les demandes passent l'une après l'autre (un détourage attend la fin de la lecture de la photo)
let file: Promise<unknown> = Promise.resolve();

async function telecharger(nom: string, taille: number, progres: (octets: number) => void): Promise<Uint8Array> {
  const r = await fetch(MODELE + nom);
  if (!r.ok || !r.body) throw new Error(`Modèle indisponible (${r.status})`);
  const lecteur = r.body.getReader();
  const morceaux: Uint8Array[] = [];
  let recu = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    morceaux.push(value);
    recu += value.length;
    progres(Math.min(recu, taille));
  }
  const tout = new Uint8Array(recu);
  let k = 0;
  for (const m of morceaux) {
    tout.set(m, k);
    k += m.length;
  }
  return tout;
}

function charger(progres: (etape: string, part: number) => void): Promise<Detoureur> {
  if (detoureur) return detoureur;
  const total = FICHIERS.encodeur[1] + FICHIERS.decodeur[1];
  const recus = { encodeur: 0, decodeur: 0 };
  const signaler = () => progres("Téléchargement du détourage précis", (0.6 * (recus.encodeur + recus.decodeur)) / total);
  detoureur = Promise.all([
    telecharger(FICHIERS.encodeur[0], FICHIERS.encodeur[1], (o) => ((recus.encodeur = o), signaler())),
    telecharger(FICHIERS.decodeur[0], FICHIERS.decodeur[1], (o) => ((recus.decodeur = o), signaler())),
  ]).then(([e, d]) => chargerDetoureur(ort as unknown as MoteurOnnx, e, d));
  // Un échec (réseau coupé) n'est pas définitif : la prochaine photo retentera
  detoureur.catch(() => (detoureur = null));
  return detoureur;
}

ctx.onmessage = (e) => {
  const d = e.data;
  const progres = (etape: string, part: number) => ctx.postMessage({ type: "progres", id: d.id, etape, part });
  file = file.then(async () => {
    try {
      if (d.type === "preparer") {
        plongement = null;
        const m = await charger(progres);
        progres("Lecture de la photo", 0.65);
        const debut = performance.now();
        plongement = await encoder(m, d.image);
        image = d.image;
        ctx.postMessage({ type: "ok", id: d.id, resultat: { lw: plongement.lw, lh: plongement.lh, dureeMs: Math.round(performance.now() - debut) } });
      } else if (d.type === "segmenterTout") {
        if (!plongement || !detoureur || !image) throw new Error("Photo pas encore lue par le détourage.");
        const p = plongement, img = image;
        const debut = performance.now();
        const dt = await detoureur;
        const { elements, appels } = await segmenterTout(dt, p, {}, (part) => progres("Découpage automatique de la photo", part * 0.92));
        // Évidement des objets chargés (four encastré…) englobés dans un grand élément
        await evider(dt, p, elements, agitation(luminosite256(p, img)));
        progres("Découpage automatique de la photo", 1);
        const segments: SegmentAuto[] = elements.map((e) => ({ logits: e.logits, score: e.score, stabilite: e.stabilite, aire: e.aire, point: e.point, ...apparence(e.logits, p, img) }));
        ctx.postMessage(
          { type: "ok", id: d.id, resultat: { segments, lw: p.lw, lh: p.lh, appels, dureeMs: Math.round(performance.now() - debut) } },
          segments.map((x) => x.logits.buffer as ArrayBuffer),
        );
      } else if (d.type === "detourer") {
        if (!plongement || !detoureur) throw new Error("Photo pas encore lue par le détourage.");
        const r = await detourer(await detoureur, plongement, d.points);
        // Du contour le plus serré au plus large (le modèle ne les rend pas toujours dans cet ordre)
        const aire = (m: Float32Array) => m.reduce((n, v) => n + (v > 0 ? 1 : 0), 0);
        const ordre = r.masques.map((m, i) => ({ m, s: r.scores[i], a: aire(m) })).sort((p, q) => p.a - q.a);
        const masques = ordre.map((o) => o.m);
        ctx.postMessage(
          {
            type: "ok",
            id: d.id,
            resultat: {
              masques,
              scores: ordre.map((o) => o.s),
              // Part de la photo couverte (la grille 256 couvre le carré de 1024, photo comprise)
              aires: ordre.map((o) => o.a / (256 * 256 * (plongement!.lw / 1024) * (plongement!.lh / 1024))),
              lw: plongement.lw,
              lh: plongement.lh,
            },
          },
          masques.map((m) => m.buffer as ArrayBuffer),
        );
      }
    } catch (err) {
      ctx.postMessage({ type: "erreur", id: d.id, message: err instanceof Error ? err.message : "Erreur inconnue" });
    }
  });
};
