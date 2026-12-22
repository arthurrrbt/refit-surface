// Côté page : pilote le Web Worker du détourage précis (voir detourage.worker.ts).
// Tout est facultatif : si l'appareil ne peut pas faire tourner le modèle, le simulateur garde le moteur classique.

import type { DemandeDetourage, ImageRGBA, PointTouche, Reponse, ResultatDetourage, ResultatSegmentation } from "./protocole";

export type EtatDetourage =
  | { etat: "inactif" }
  | { etat: "preparation"; texte: string; part: number }
  | { etat: "pret"; dureeMs: number }
  | { etat: "indisponible"; raison: string };

type Attente = { ok: (v: unknown) => void; ko: (e: Error) => void; progres?: (etape: string, part: number) => void };

let worker: Worker | null = null;
let suivant = 1;
const attentes = new Map<number, Attente>();

function obtenir(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./detourage.worker.ts", import.meta.url), { type: "module" });
  w.onmessage = (e: MessageEvent<Reponse>) => {
    const r = e.data;
    const a = attentes.get(r.id);
    if (!a) return;
    if (r.type === "progres") a.progres?.(r.etape, r.part);
    else {
      attentes.delete(r.id);
      if (r.type === "ok") a.ok(r.resultat);
      else a.ko(new Error(r.message));
    }
  };
  w.onerror = () => {
    for (const a of attentes.values()) a.ko(new Error("Le détourage précis s'est interrompu."));
    attentes.clear();
    worker = null;
  };
  worker = w;
  return w;
}

type SansId<T> = T extends { id: number } ? Omit<T, "id"> : never;

function appeler<T>(demande: SansId<DemandeDetourage>, transfert: Transferable[] = [], progres?: Attente["progres"]): Promise<T> {
  return new Promise<T>((ok, ko) => {
    const id = suivant++;
    attentes.set(id, { ok: ok as (v: unknown) => void, ko, progres });
    obtenir().postMessage({ ...demande, id } as DemandeDetourage, transfert);
  });
}

/**
 * L'appareil peut-il faire tourner le modèle ? Ordinateurs seulement : son encodeur demande plusieurs centaines de Mo
 * (attention sur 4 096 zones de l'image), ce qui fait planter l'onglet d'un téléphone ou d'une tablette (Safari :
 * « Un problème est survenu »). Sur téléphone, les contours viennent du serveur REFIT, ou de l'analyse du navigateur.
 */
export function detourageEnvisageable(): boolean {
  if (typeof WebAssembly !== "object" || typeof Worker === "undefined") return false;
  const n = navigator as Navigator & { deviceMemory?: number };
  const mobile =
    /iPhone|iPad|iPod|Android|Mobile|Silk|Kindle/i.test(n.userAgent) ||
    (/Macintosh/.test(n.userAgent) && n.maxTouchPoints > 1) || // iPad qui se présente comme un Mac
    matchMedia("(pointer: coarse)").matches; // écran tactile comme pointeur principal
  if (mobile) return false;
  // Mémoire annoncée (Chrome, Edge) : 4 Go au moins ; non annoncée (Safari, Firefox sur ordinateur) : on essaie
  return n.deviceMemory === undefined || n.deviceMemory >= 4;
}

export const detoureur = {
  /** Télécharge le modèle (une seule fois) puis lit la photo : quelques secondes, en arrière-plan. */
  preparer(image: ImageRGBA, progres?: Attente["progres"]) {
    return appeler<{ lw: number; lh: number; dureeMs: number }>({ type: "preparer", image }, [image.data.buffer], progres);
  },
  /** Contour de ce qui se trouve sous les points touchés (positifs : à inclure ; négatifs : à exclure). */
  detourer(points: PointTouche[]) {
    return appeler<ResultatDetourage>({ type: "detourer", points });
  },
  /** Découpe toute la photo en éléments (quelques secondes, en arrière-plan). */
  segmenterTout(progres?: Attente["progres"]) {
    return appeler<ResultatSegmentation>({ type: "segmenterTout" }, [], progres);
  },
};
