// Noms des surfaces et des pièces du simulateur (fichier léger : utilisable côté serveur et dans la prise de rendez-vous).

import type { Piece, SurfaceType } from "./types";

export const LIBELLES: Record<SurfaceType, string> = {
  murs: "Murs",
  facades: "Façades de placards",
  "plan-de-travail": "Plan de travail",
  credence: "Crédence",
  portes: "Portes",
  ilot: "Îlot",
  etageres: "Étagères",
  electromenager: "Électroménager",
  "tete-de-lit": "Tête de lit",
  mobilier: "Meuble",
  vitrage: "Vitrage",
  autre: "Autre surface",
};

export const PIECES: Record<Piece, string> = {
  cuisine: "Cuisine",
  "salle-de-bain": "Salle de bain",
  salon: "Salon, séjour",
  chambre: "Chambre",
  entree: "Entrée, couloir",
  commerce: "Commerce, bureau",
  bateau: "Bateau, van",
};

/** Surfaces proposées selon la pièce (les autres restent accessibles en changeant l'étiquette). */
export const SURFACES_PAR_PIECE: Record<Piece, SurfaceType[]> = {
  cuisine: ["facades", "credence", "plan-de-travail", "murs", "ilot", "portes", "electromenager", "vitrage", "autre"],
  "salle-de-bain": ["murs", "facades", "portes", "vitrage", "mobilier", "autre"],
  salon: ["murs", "mobilier", "portes", "etageres", "vitrage", "autre"],
  chambre: ["murs", "tete-de-lit", "facades", "portes", "mobilier", "vitrage", "autre"],
  entree: ["murs", "portes", "facades", "mobilier", "vitrage", "autre"],
  commerce: ["mobilier", "murs", "portes", "vitrage", "facades", "autre"],
  bateau: ["facades", "plan-de-travail", "murs", "mobilier", "portes", "vitrage", "autre"],
};

export const TYPES_SURFACE = Object.keys(LIBELLES) as [SurfaceType, ...SurfaceType[]];
export const TYPES_PIECE = Object.keys(PIECES) as [Piece, ...Piece[]];
