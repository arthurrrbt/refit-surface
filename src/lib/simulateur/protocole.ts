// Messages échangés entre la page et le Web Worker du simulateur (calculs en arrière-plan : la page ne fige jamais).

import type { Analyse, Piece, Point, Quad, SurfaceType, Zone } from "./types";
import type { Controle } from "./controle";

export type ImageRGBA = { width: number; height: number; data: Uint8ClampedArray };

export type CoucheDemande = {
  /** Identifie le contour (pour réutiliser un masque déjà calculé) */
  cle: string;
  parcelles?: number[];
  polygones?: Point[][];
  /** Éléments du détourage précis, appliqués dans l'ordre après les parcelles et les contours : ajoutés ou retirés */
  detoure?: { lw: number; lh: number; pieces: { logits: Float32Array; retire: boolean }[] };
  quad: Quad;
  finitionId: string;
  surface: SurfaceType;
};

export type Demande =
  | { type: "analyser"; id: number; petite: ImageRGBA; grande: ImageRGBA; piece?: Piece; zonesFournies?: Zone[] }
  | { type: "reetiqueter"; id: number; piece: Piece }
  /** Zones venues d'un autre moteur (serveur) : complétées par les parcelles équivalentes de la photo déjà analysée */
  | { type: "adopter"; id: number; zones: Zone[] }
  | { type: "rendre"; id: number; couches: CoucheDemande[] }
  | { type: "pastilles"; id: number; ids: string[]; taille: number }
  | { type: "baguette"; id: number; parcelle: number };

export type ResultatAnalyse = Analyse;
/** Image calculée, avec le compte rendu des contrôles qualité faits avant de la montrer. */
export type ResultatRendu = { width: number; height: number; data: Uint8ClampedArray; controles?: Controle[] };
export type ResultatPastilles = { id: string; data: Uint8ClampedArray }[];

export type Reponse =
  | { type: "progres"; id: number; etape: string; part: number }
  | { type: "ok"; id: number; resultat: unknown }
  | { type: "erreur"; id: number; message: string };

// ─── Détourage précis (second Web Worker, chargé seulement pour une photo du visiteur) ───

export type PointTouche = { x: number; y: number; positif: boolean };

export type DemandeDetourage =
  | { type: "preparer"; id: number; image: ImageRGBA }
  | { type: "detourer"; id: number; points: PointTouche[] }
  | { type: "segmenterTout"; id: number };

/** Un élément trouvé par la segmentation automatique (logits 256 × 256, disjoint des éléments précédents). */
export type SegmentAuto = {
  logits: Float32Array;
  /** Sûreté du modèle (IoU prédite) et stabilité du contour (0 à 1) */
  score: number;
  stabilite: number;
  /** Part de la photo couverte */
  aire: number;
  /** Point qui a fait naître l'élément (relatif à la photo) */
  point: { x: number; y: number };
  /** Couleur moyenne (R, V, B) et irrégularité de la luminosité (écart type) : sert à reconnaître un objet posé devant une surface */
  couleur: [number, number, number];
  grain: number;
};
export type ResultatSegmentation = { segments: SegmentAuto[]; lw: number; lh: number; appels: number; dureeMs: number };

/** Propositions du modèle pour les points touchés, du contour le plus serré au plus large (logits 256 × 256). */
export type ResultatDetourage = { masques: Float32Array[]; scores: number[]; aires: number[]; lw: number; lh: number };
