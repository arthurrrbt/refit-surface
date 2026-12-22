// Suggestions de finitions : des règles simples et lisibles (pas de boîte noire), chacune avec sa raison.
// Elles croisent la surface choisie, sa couleur actuelle et l'ambiance de la photo (clarté, tons chauds ou froids).

import { finitions } from "@/content/simulateur/finitions";
import { plusDemandes } from "@/content/simulateur/plus-demandes";
import type { Famille, FinitionSimulateur, Piece, StylePhoto, Suggestion, SurfaceType, Zone } from "./types";

/** Familles les mieux adaptées à chaque surface (bonus de score). */
const AFFINITE: Partial<Record<SurfaceType, Partial<Record<Famille, number>>>> = {
  facades: { bois: 1, uni: 0.9, metal: 0.25, beton: 0.3 },
  portes: { bois: 1, uni: 0.8, textile: 0.3 },
  credence: { marbre: 1.2, beton: 0.8, metal: 0.45, uni: 0.3 },
  "plan-de-travail": { marbre: 1, bois: 0.9, beton: 0.8, uni: 0.3 },
  ilot: { bois: 0.9, marbre: 0.9, uni: 0.7, metal: 0.5 },
  murs: { uni: 0.6, beton: 0.7, bois: 0.6, textile: 0.7, marbre: 0.3, organique: 0.4 },
  "tete-de-lit": { textile: 1.2, bois: 0.8, organique: 0.6 },
  mobilier: { bois: 0.8, marbre: 0.7, metal: 0.5, uni: 0.6, organique: 0.4 },
  etageres: { bois: 1, uni: 0.6, metal: 0.4 },
  electromenager: { metal: 1, uni: 0.8 },
  vitrage: { verre: 1 },
  autre: { bois: 0.6, uni: 0.6, marbre: 0.5 },
};

const NOM_SURFACE: Record<SurfaceType, string> = {
  murs: "vos murs", facades: "vos façades", "plan-de-travail": "votre plan de travail", credence: "votre crédence",
  portes: "vos portes", ilot: "votre îlot", etageres: "vos étagères", electromenager: "votre électroménager",
  "tete-de-lit": "votre tête de lit", mobilier: "ce meuble", vitrage: "votre vitrage", autre: "cette surface",
};

function luminance(hex?: string): number {
  if (!hex) return 0.5;
  const n = parseInt(hex.slice(1), 16);
  return (((n >> 16) & 255) * 0.2126 + ((n >> 8) & 255) * 0.7152 + (n & 255) * 0.0722) / 255;
}

const tonDe = (l: number): FinitionSimulateur["ton"] => (l > 0.62 ? "clair" : l < 0.3 ? "sombre" : "moyen");

/** Première partie de la raison : ce que la matière apporte. */
function apport(f: FinitionSimulateur, surface: SurfaceType, piece: Piece): string {
  const nom = f.nom.toLowerCase();
  switch (f.famille) {
    case "bois":
      return surface === "facades" || surface === "portes"
        ? `Le ${nom} réchauffe ${NOM_SURFACE[surface]} et son fil vertical les allonge`
        : `Le ${nom} apporte la chaleur du bois à ${NOM_SURFACE[surface]}`;
    case "uni":
      return f.ton === "sombre"
        ? `Un ${nom} donne un style net et contemporain`
        : f.ton === "clair"
          ? `Un ${nom} éclaircit et agrandit visuellement`
          : `Un ${nom} apporte une couleur douce et actuelle`;
    case "marbre":
      return `L'effet ${nom.replace(/^marbre /, "marbre ")} habille ${NOM_SURFACE[surface]} avec élégance`;
    case "beton":
      return f.motif === "terrazzo" ? `Le terrazzo apporte une touche graphique et gaie` : `Un ${nom} donne un style atelier, sobre et actuel`;
    case "metal":
      return f.motif === "oxyde" ? `Le métal oxydé crée un effet brut et chaleureux` : `Un ${nom} ajoute une touche lumineuse et soignée`;
    case "textile":
      return `Un ${nom} adoucit l'ambiance et apporte du confort visuel`;
    case "organique":
      return `Une matière naturelle (${nom}) rend la pièce plus chaleureuse`;
    case "verre":
      if (f.motif === "depoli" || f.motif === "cannele")
        return piece === "salle-de-bain" || piece === "entree"
          ? `Le ${nom} préserve l'intimité tout en laissant passer la lumière`
          : `Le ${nom} filtre les regards et garde la clarté`;
      return `Un ${nom} réduit l'éblouissement et la chaleur du soleil`;
  }
}

/** Seconde partie : pourquoi elle va avec cette photo-là. */
function accord(f: FinitionSimulateur, zone: Zone, style: StylePhoto): string | undefined {
  const tonActuel = tonDe(luminance(zone.couleur));
  if (f.famille === "verre") return undefined;
  if (f.temperature !== "neutre" && f.temperature === style.temperature)
    return `en accord avec les tons ${style.temperature === "chaude" ? "chauds" : "froids"} de la pièce`;
  if (style.luminosite === "claire" && f.ton === "sombre") return "en contraste avec l'ambiance claire de la pièce";
  if (style.luminosite === "sombre" && f.ton === "clair") return "pour redonner de la lumière à la pièce";
  if (tonActuel !== f.ton && zone.matiereActuelle) return `pour changer de l'aspect actuel (${zone.matiereActuelle})`;
  if (f.temperature === "neutre") return "et s'accorde avec toutes les couleurs";
  return undefined;
}

export function finitionsPour(surface: SurfaceType): FinitionSimulateur[] {
  if (surface === "vitrage") return finitions.filter((f) => f.famille === "verre");
  if (surface === "autre") return finitions.filter((f) => f.famille !== "verre");
  return finitions.filter((f) => f.surfaces.includes(surface));
}

export function suggerer(zone: Zone, style: StylePhoto, piece: Piece, nombre = 4): Suggestion[] {
  const tonActuel = tonDe(luminance(zone.couleur));
  const notes = finitionsPour(zone.type).map((f) => {
    let note = AFFINITE[zone.type]?.[f.famille] ?? 0.2;
    if (f.ton !== tonActuel) note += 0.7; // un vrai changement se voit
    if (f.temperature === style.temperature || f.temperature === "neutre") note += 0.5;
    if (style.luminosite === "claire" && f.ton === "sombre" && zone.type !== "murs") note += 0.35;
    if (style.luminosite === "sombre" && f.ton === "clair") note += 0.5;
    if (piece === "salle-de-bain" && (f.motif === "depoli" || f.motif === "cannele")) note += 0.6;
    const rang = plusDemandes.indexOf(f.id);
    if (rang >= 0) note += 0.45 - rang * 0.05;
    return { f, note };
  });
  notes.sort((a, b) => b.note - a.note);
  // Diversité : une finition par famille d'abord, puis on complète
  const choix: FinitionSimulateur[] = [];
  const familles = new Set<Famille>();
  for (const { f } of notes) if (!familles.has(f.famille) && choix.length < nombre) { choix.push(f); familles.add(f.famille); }
  for (const { f } of notes) if (!choix.includes(f) && choix.length < nombre) choix.push(f);
  return choix.map((f) => {
    const suite = accord(f, zone, style);
    return { finition: f, raison: `${apport(f, zone.type, piece)}${suite ? `, ${suite}` : ""}.` };
  });
}
