/** Pastille d'évolution d'une tuile du tableau de bord (ex. « +18 % » en vert, « −4 pts » en orange). */
export type Delta = { text: string; tone: "up" | "down" | "flat" };

const MINUS = "−"; // signe moins typographique « − »
const NNBSP = " "; // espace fine insécable avant « % » (typographie française)

/**
 * Compare la période affichée à la période précédente de même durée.
 * - mode "percent" : évolution relative d'un nombre ou d'un montant (rendez-vous, devis, euros) ;
 * - mode "points" : écart entre deux taux compris entre 0 et 1 (taux de signature), en points.
 * Règles : pas de pastille si une valeur manque ou si les deux périodes sont vides ;
 * « nouveau » si la période précédente était à 0 ; « = » (gris) quand l'évolution arrondie est nulle.
 */
export function formatDelta(current: number | null, previous: number | null, mode: "percent" | "points"): Delta | null {
  if (current === null || previous === null) return null;
  if (current === 0 && previous === 0) return null; // aucune activité sur les deux périodes : rien à comparer

  let change: number;
  let unit: string;
  if (mode === "points") {
    change = Math.round((current - previous) * 100);
    unit = " pts";
  } else {
    if (previous === 0) return { text: "nouveau", tone: "up" };
    change = Math.round(((current - previous) / previous) * 100);
    unit = `${NNBSP}%`;
  }

  if (change === 0) return { text: "=", tone: "flat" };
  return { text: `${change > 0 ? "+" : MINUS}${Math.abs(change)}${unit}`, tone: change > 0 ? "up" : "down" };
}
