// Contrat du simulateur : l'interface ne connaît que ces types. Le moteur qui analyse la photo
// (navigateur aujourd'hui, Claude ou un autre demain) peut changer sans toucher à l'interface.

export type Famille = "bois" | "uni" | "marbre" | "beton" | "metal" | "textile" | "organique" | "verre";

export type SurfaceType =
  | "murs"
  | "facades"
  | "plan-de-travail"
  | "credence"
  | "portes"
  | "ilot"
  | "etageres"
  | "electromenager"
  | "tete-de-lit"
  | "mobilier"
  | "vitrage"
  | "autre";

export type Piece = "cuisine" | "salle-de-bain" | "salon" | "chambre" | "entree" | "commerce" | "bateau";

export type FinitionSimulateur = {
  /** Identifiant REFIT stable (repris dans la demande de rendez-vous) */
  id: string;
  nom: string;
  famille: Famille;
  /** Couleurs du dessin : [fond, nuance sombre (veines, fil du bois), nuance claire, …] */
  couleurs: string[];
  /** Motif particulier dans la famille (terrazzo, cuir, dépoli…) */
  motif?: "terrazzo" | "oxyde" | "cuir" | "tresse" | "depoli" | "cannele" | "miroir" | "teinte" | "rustique" | "granit" | "travertin" | "cire";
  ton: "clair" | "moyen" | "sombre";
  temperature: "chaude" | "neutre" | "froide";
  /** Surfaces pour lesquelles la finition est proposée en priorité */
  surfaces: readonly SurfaceType[];
  /** Référence fabricant (vide tant que le gérant ne l'a pas renseignée) */
  coverStyl: string;
  fabricant?: "Cover Styl'" | "Solar Screen";
};

/** Point en coordonnées relatives à la photo (0 à 1). */
export type Point = { x: number; y: number };
/** Quatre coins du plan de la surface : haut-gauche, haut-droite, bas-droite, bas-gauche (perspective). */
export type Quad = [Point, Point, Point, Point];

/** Un élément détouré par le modèle à l'endroit touché : ajouté à la surface, ou retiré d'elle. */
export type PieceDetouree = {
  point: Point;
  /** Propositions du modèle, de la plus serrée à la plus large (grille 256 × 256, valeurs « logit » : positif = dedans) */
  masques: Float32Array[];
  /** Proposition retenue */
  niveau: number;
  /** Vrai : l'élément est retiré de la surface (four, torchon, prise…) */
  retire: boolean;
};

export type ContourDetoure = {
  /** Éléments appliqués dans l'ordre, après la base de la surface (parcelles ou contours) */
  pieces: PieceDetouree[];
  /** Partie de la grille occupée par la photo (côté long = 1024) */
  lw: number;
  lh: number;
};

export type Zone = {
  /** Nom affiché quand plusieurs surfaces ont la même nature (« Façades de placards (partie haute) ») */
  nom?: string;
  id: string;
  type: SurfaceType;
  /**
   * Forme de la zone, au choix (ou les deux, réunies) :
   * - parcelles de la carte de l'analyse (moteur du navigateur : suit les bords réels de l'image) ;
   * - contours en coordonnées relatives (zone dessinée à la main, ou fournie par un autre moteur),
   *   remplissage pair-impair (un contour intérieur fait un trou).
   */
  parcelles?: number[];
  polygones?: Point[][];
  /**
   * Éléments détourés par le détourage précis (modèle SlimSAM) aux endroits touchés : ils s'ajoutent à la base de la
   * surface (parcelles, contours) ou s'en retirent. Sans base, la surface est faite de ces seuls éléments.
   */
  detoure?: ContourDetoure;
  quad: Quad;
  /** Part de la photo couverte (0 à 1) */
  aire: number;
  /** Assurance de la détection (0 à 1) : sous 0,5, l'étiquette est présentée comme une supposition */
  confiance: number;
  /** Matière actuelle supposée (« bois clair », « blanc »…) et sa couleur moyenne */
  matiereActuelle?: string;
  couleur?: string;
};

export type StylePhoto = {
  /** Couleurs dominantes, de la plus présente à la moins présente */
  palette: string[];
  luminosite: "claire" | "moyenne" | "sombre";
  temperature: "chaude" | "neutre" | "froide";
  /** Couleurs franches ou plutôt neutres */
  saturation: "neutre" | "coloree";
  lumiere: "vive" | "douce" | "faible";
  /** Résumé lisible : « Cuisine claire aux tons chauds, lumière naturelle douce » */
  resume: string;
};

/** Carte des parcelles (superpixels) : numéro de parcelle pour chaque point de l'image réduite. */
export type CarteParcelles = { largeur: number; hauteur: number; etiquettes: Int32Array };

export type Analyse = {
  moteur: string;
  carte?: CarteParcelles;
  piece: Piece;
  /** La pièce a-t-elle été reconnue (true) ou choisie par défaut (false) ? */
  pieceDetectee: boolean;
  zones: Zone[];
  style: StylePhoto;
  /** Zone proposée en premier */
  zonePrincipale?: string;
  dureeMs: number;
};

export type Suggestion = { finition: FinitionSimulateur; raison: string };

/** Moteur d'analyse : seule pièce à remplacer pour changer de technologie (voir moteur.ts). */
export interface MoteurSimulateur {
  id: string;
  nom: string;
  analyser(photo: ImageData, options: { piece?: Piece; signal?: AbortSignal }): Promise<Analyse>;
}

/** Projet transmis du simulateur au rendez-vous (photos compressées en JPEG, données lisibles par le gérant). */
export type ProjetSimulateur = {
  creeLe: string;
  piece: Piece;
  /** Une entrée par surface habillée */
  choix: { surface: SurfaceType; libelle: string; finitionId: string; finitionNom: string; reference: string }[];
  photoOriginale: string; // data:image/jpeg;base64,…
  photoSimulee: string;
};
