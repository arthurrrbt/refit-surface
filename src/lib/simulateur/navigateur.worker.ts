// Web Worker du simulateur : analyse et rendu tournent ici, hors de la page, pour qu'elle reste fluide.
// Chemins relatifs uniquement (le worker est compilé à part).

import { analyser, baguette, etiqueter, parcellesDepuisPolygones, type Segmentation } from "./analyse";
import { agrandirMasque } from "./detourage";
import { controlerApres, controlerAvant } from "./controle";
import { affinerBord, couleurLumiere, sansIlots, masqueParcelles, masquePolygones, preparer, rendre, type Couche, type PhotoPreparee } from "./rendu";
import { pastille } from "./textures";
import { finitions } from "../../content/simulateur/finitions";
import type { CoucheDemande, Demande, Reponse } from "./protocole";

const ctx = self as unknown as {
  postMessage(message: Reponse, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent<Demande>) => void) | null;
};

let segmentation: Segmentation | null = null;
let photo: PhotoPreparee | null = null;
const masques = new Map<string, Float32Array>();

function masque(cle: string, parcelles: number[] | undefined, polygones: { x: number; y: number }[][] | undefined, detoure?: CoucheDemande["detoure"]): Float32Array {
  const deja = masques.get(cle);
  if (deja) return deja;
  if (!photo) throw new Error("Aucune photo chargée.");
  const { width: W, height: H } = photo;
  const base = Boolean(parcelles?.length || polygones?.length);
  const brut = parcelles?.length && segmentation ? masqueParcelles(segmentation.carte, parcelles, W, H) : new Float32Array(W * H);
  if (polygones?.length) {
    const poly = masquePolygones(polygones, W, H);
    for (let i = 0; i < brut.length; i++) brut[i] = Math.max(brut[i], poly[i]);
  }
  // Éléments du détourage précis : chacun s'ajoute à la surface ou s'en retire
  for (const piece of detoure?.pieces ?? []) {
    const m = agrandirMasque(piece.logits, detoure!, W, H);
    if (piece.retire) for (let i = 0; i < brut.length; i++) brut[i] = Math.min(brut[i], 1 - m[i]);
    else for (let i = 0; i < brut.length; i++) brut[i] = Math.max(brut[i], m[i]);
  }
  // Sans base, le contour est déjà calé sur l'objet : on n'affine que le dernier pixel du bord. Les îlots (taches
  // détachées de la surface) sont retirés avant et après l'affinage, qui peut en faire naître sur un bord contrasté.
  const propre = sansIlots(brut, W, H);
  const fin = sansIlots(detoure && !base ? affinerBord(propre, photo, 0.6, 0.004) : affinerBord(propre, photo), W, H);
  masques.set(cle, fin);
  // On ne garde que les derniers contours (mémoire du téléphone)
  if (masques.size > 10) masques.delete(masques.keys().next().value!);
  return fin;
}

ctx.onmessage = (e) => {
  const d = e.data;
  const progres = (etape: string, part: number) => ctx.postMessage({ type: "progres", id: d.id, etape, part });
  try {
    if (d.type === "analyser") {
      segmentation = null;
      photo = null;
      masques.clear();
      const r = analyser(d.petite, d.piece, progres);
      segmentation = r.segmentation;
      let zones = r.zones;
      if (d.zonesFournies) {
        // Zones préparées par Claude : contour précis (polygones) pour le rendu, et parcelles équivalentes pour
        // l'affichage et les retouches au doigt
        zones = d.zonesFournies.map((z) => ({ ...z, parcelles: z.polygones ? parcellesDepuisPolygones(r.segmentation.carte, z.polygones) : z.parcelles }));
      }
      progres("Préparation du rendu", 0.93);
      photo = preparer(d.grande);
      const { segmentation: _s, ...analyse } = r;
      void _s;
      ctx.postMessage({ type: "ok", id: d.id, resultat: { ...analyse, zones } });
    } else if (d.type === "adopter") {
      if (!segmentation) throw new Error("Aucune photo analysée.");
      const carte = segmentation.carte;
      ctx.postMessage({ type: "ok", id: d.id, resultat: d.zones.map((z) => ({ ...z, parcelles: z.polygones ? parcellesDepuisPolygones(carte, z.polygones) : z.parcelles })) });
    } else if (d.type === "reetiqueter") {
      if (!segmentation) throw new Error("Aucune photo analysée.");
      ctx.postMessage({ type: "ok", id: d.id, resultat: { ...etiqueter(segmentation, d.piece), moteur: "navigateur", dureeMs: 0 } });
    } else if (d.type === "rendre") {
      if (!photo) throw new Error("Aucune photo chargée.");
      const couches: Couche[] = d.couches.map((c) => {
        const finition = finitions.find((f) => f.id === c.finitionId);
        if (!finition) throw new Error(`Finition inconnue : ${c.finitionId}`);
        return { masque: masque(c.cle, c.parcelles, c.polygones, c.detoure), quad: c.quad, finition, surface: c.surface };
      });
      // Contrôle qualité avant et après le calcul : le client ne voit qu'une image vérifiée (et corrigée si besoin)
      const avant = controlerAvant(photo, couches);
      const data = rendre(photo, avant.couches);
      const controles = [...avant.controles, ...controlerApres(photo, avant.couches, data, couleurLumiere(photo))];
      ctx.postMessage({ type: "ok", id: d.id, resultat: { width: photo.width, height: photo.height, data, controles } }, [data.buffer]);
    } else if (d.type === "baguette") {
      if (!segmentation) throw new Error("Aucune photo analysée.");
      ctx.postMessage({ type: "ok", id: d.id, resultat: baguette(segmentation, d.parcelle) });
    } else if (d.type === "pastilles") {
      // Échantillon « photographié » : motif à l'échelle d'un échantillon, lumière douce, vue de fenêtre pour les films
      const resultat = d.ids.map((id) => ({ id, data: pastille(finitions.find((x) => x.id === id)!, d.taille) }));
      ctx.postMessage({ type: "ok", id: d.id, resultat }, resultat.map((r) => r.data.buffer));
    }
  } catch (err) {
    ctx.postMessage({ type: "erreur", id: d.id, message: err instanceof Error ? err.message : "Erreur inconnue" });
  }
};
