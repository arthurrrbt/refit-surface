// Moteurs d'analyse du simulateur. L'interface ne parle qu'à ce module : changer de technologie
// (autre moteur, analyse par Claude en différé…) ne demande pas de toucher aux écrans.
//
// - « navigateur » : analyse et rendu dans un Web Worker, sur l'appareil du visiteur. Aucune clé d'API.
// - « serveur »    : contours des surfaces tracés sur le VPS de REFIT (services/detourage : Grounding DINO + SAM 2.1,
//                    modèles libres, sans API) ; le rendu reste calculé dans le navigateur. Repli sur « navigateur ».
// - « exemples »   : photos d'exemple dont l'analyse a été préparée par Claude (voir exemples.ts).
// - Moteur futur   : tout moteur qui respecte MoteurSimulateur (types.ts) peut être ajouté ici. Une analyse « par
//   Claude » en temps réel pour chaque visiteur exigerait l'API payante d'Anthropic : écartée à la demande du gérant.

import type { CoucheDemande, Demande, ImageRGBA, Reponse, ResultatAnalyse, ResultatPastilles, ResultatRendu } from "./protocole";
import type { Piece, Zone } from "./types";

type Attente = { ok: (v: unknown) => void; ko: (e: Error) => void; progres?: (etape: string, part: number) => void };

let worker: Worker | null = null;
let suivant = 1;
const attentes = new Map<number, Attente>();

function obtenir(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./navigateur.worker.ts", import.meta.url), { type: "module" });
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
    for (const a of attentes.values()) a.ko(new Error("Le calcul s'est interrompu. Rechargez la page et réessayez."));
    attentes.clear();
    worker = null;
  };
  worker = w;
  return w;
}

type SansId<T> = T extends { id: number } ? Omit<T, "id"> : never;

function appeler<T>(demande: SansId<Demande>, transfert: Transferable[] = [], progres?: Attente["progres"]): Promise<T> {
  return new Promise<T>((ok, ko) => {
    const id = suivant++;
    attentes.set(id, { ok: ok as (v: unknown) => void, ko, progres });
    obtenir().postMessage({ ...demande, id } as Demande, transfert);
  });
}

export const moteur = {
  analyser(petite: ImageRGBA, grande: ImageRGBA, options: { piece?: Piece; zonesFournies?: Zone[]; progres?: Attente["progres"] } = {}) {
    return appeler<ResultatAnalyse>(
      { type: "analyser", petite, grande, piece: options.piece, zonesFournies: options.zonesFournies },
      [petite.data.buffer, grande.data.buffer],
      options.progres,
    );
  },
  /** Zones du détourage serveur : le calcul ajoute les parcelles équivalentes (retouches au doigt possibles). */
  adopter(zones: Zone[]) {
    return appeler<Zone[]>({ type: "adopter", zones });
  },
  reetiqueter(piece: Piece) {
    return appeler<ResultatAnalyse>({ type: "reetiqueter", piece });
  },
  rendre(couches: CoucheDemande[]) {
    return appeler<ResultatRendu>({ type: "rendre", couches });
  },
  /** Parcelles de même couleur autour de celle touchée (sélection rapide d'une surface) */
  baguette(parcelle: number) {
    return appeler<number[]>({ type: "baguette", parcelle });
  },
  pastilles(ids: string[], taille: number) {
    return appeler<ResultatPastilles>({ type: "pastilles", ids, taille });
  },
};

/** Libellé honnête du moteur, affiché sous l'analyse. */
export const NOM_MOTEUR: Record<string, string> = {
  navigateur: "Analyse automatique, réalisée dans votre navigateur",
  serveur: "Surfaces repérées sur notre serveur (modèles libres Grounding DINO et SAM 2.1), puis photo effacée aussitôt ; le rendu est calculé dans votre navigateur",
  exemples: "Analyse préparée par Claude pour cette photo d'exemple",
  precis: "Détourage au toucher calculé dans votre navigateur (modèle libre SlimSAM)",
};
