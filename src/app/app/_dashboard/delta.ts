/** Pastille d'évolution d'une tuile du tableau de bord (ex. « +18 % » en vert, « −4 pts » en orange). */
export type Delta = { text: string; tone: "up" | "down" | "flat" };

/**
 * Compare la période affichée à la période précédente de même durée.
 * - mode "percent" : évolution relative d'un nombre ou d'un montant (rendez-vous, devis, euros) ;
 * - mode "points" : écart entre deux taux compris entre 0 et 1 (taux de signature), en points.
 * Retourne null quand aucune pastille ne doit s'afficher.
 */
export function formatDelta(current: number | null, previous: number | null, mode: "percent" | "points"): Delta | null {
  // TODO(human) : calculer la pastille. Cas à trancher : pas de valeur (null), période précédente à 0,
  // aucune évolution, arrondi et signe (utiliser « − » typographique pour les baisses).
  void current;
  void previous;
  void mode;
  return null;
}
