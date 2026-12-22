// Nuancier du simulateur REFIT : un seul fichier à modifier pour ajouter, renommer ou retirer une finition.
//
// Les matières sont DESSINÉES par le simulateur (src/lib/simulateur/textures.ts) à partir des couleurs ci-dessous :
// aucune image de fabricant n'est copiée. Elles donnent une idée fidèle de la teinte et du rendu, pas de
// l'échantillon exact : le choix final se fait sur échantillon lors de la visite.
//
// `coverStyl` : référence fabricant correspondante (ex. « NF32 » ; pour les films Solar Screen, leur référence). À COMPLÉTER par le gérant : tant qu'elle est vide,
// la demande de rendez-vous indique « référence à choisir sur échantillon ».

import type { Famille, FinitionSimulateur } from "@/lib/simulateur/types";

export const familles: { id: Famille; nom: string }[] = [
  { id: "bois", nom: "Bois" },
  { id: "uni", nom: "Unis" },
  { id: "marbre", nom: "Marbre et pierre" },
  { id: "beton", nom: "Béton et minéral" },
  { id: "metal", nom: "Métal" },
  { id: "textile", nom: "Textile et cuir" },
  { id: "organique", nom: "Organique" },
  { id: "verre", nom: "Films pour vitrages" },
];

// Surfaces les plus adaptées à chaque famille (sert aux suggestions ; toutes restent possibles à la main)
const MEUBLES = ["facades", "portes", "ilot", "mobilier", "etageres"] as const;

// ─── Écriture compacte des finitions ajoutées ───
// Une ligne par finition : identifiant, nom, couleur principale (les nuances du dessin, le ton clair/moyen/sombre et la
// température chaude/neutre/froide sont déduits de cette couleur). Pour une finition sur mesure, écrire l'objet complet
// comme dans le premier bloc de chaque famille.

const canaux = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const versHex = (c: number[]) => "#" + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");
/** Couleur éclaircie (k > 0, vers le blanc) ou assombrie (k < 0, vers le noir). */
const nuance = (hex: string, k: number) => versHex(canaux(hex).map((v) => (k >= 0 ? v + (255 - v) * k : v * (1 + k))));

function tonDe(hex: string): FinitionSimulateur["ton"] {
  const [r, g, b] = canaux(hex);
  const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return l > 0.62 ? "clair" : l < 0.3 ? "sombre" : "moyen";
}
function temperatureDe(hex: string): FinitionSimulateur["temperature"] {
  const [r, , b] = canaux(hex);
  return r - b > 22 ? "chaude" : b - r > 8 ? "froide" : "neutre";
}

const SURFACES: Record<Famille, FinitionSimulateur["surfaces"]> = {
  bois: [...MEUBLES, "plan-de-travail", "murs", "tete-de-lit"],
  uni: [...MEUBLES, "murs"],
  marbre: ["credence", "plan-de-travail", "murs", "ilot", "mobilier"],
  beton: ["credence", "plan-de-travail", "murs", "ilot", "facades"],
  metal: ["credence", "electromenager", "ilot", "facades", "mobilier"],
  textile: ["murs", "tete-de-lit", "portes", "mobilier"],
  organique: ["murs", "mobilier", "tete-de-lit"],
  verre: ["vitrage"],
};

type Plus = { motif?: FinitionSimulateur["motif"]; couleurs?: string[]; fabricant?: FinitionSimulateur["fabricant"] };

/** Finition définie par sa couleur principale. `couleurs` (dans Plus) remplace les nuances déduites (veines d'un marbre, éclats d'un terrazzo). */
function f(id: string, nom: string, famille: Famille, couleur: string, plus: Plus = {}): FinitionSimulateur {
  const couleurs = plus.couleurs ?? (famille === "uni" || famille === "verre" ? [couleur] : [couleur, nuance(couleur, -0.24), nuance(couleur, 0.2)]);
  return { id, nom, famille, couleurs, motif: plus.motif, ton: tonDe(couleur), temperature: temperatureDe(couleur), surfaces: SURFACES[famille], coverStyl: "", fabricant: plus.fabricant };
}
/** Marbre ou pierre : fond et couleur des veines. */
const pierre = (id: string, nom: string, fond: string, veine: string, motif?: FinitionSimulateur["motif"]) =>
  f(id, nom, "marbre", fond, { motif, couleurs: [fond, veine, nuance(fond, tonDe(fond) === "sombre" ? 0.12 : -0.07)] });

export const finitions: FinitionSimulateur[] = [
  // ─── Bois ───
  { id: "BO-01", nom: "Chêne blond", famille: "bois", couleurs: ["#d9bf98", "#b9976b", "#ead6b6"], ton: "clair", temperature: "chaude", surfaces: [...MEUBLES, "plan-de-travail", "murs", "tete-de-lit"], coverStyl: "" },
  { id: "BO-02", nom: "Chêne naturel", famille: "bois", motif: "rustique", couleurs: ["#c49a6c", "#9a7148", "#dbb98f"], ton: "moyen", temperature: "chaude", surfaces: [...MEUBLES, "plan-de-travail", "murs", "tete-de-lit"], coverStyl: "" },
  { id: "BO-03", nom: "Chêne grisé", famille: "bois", couleurs: ["#b3a999", "#8c8274", "#cbc3b6"], ton: "moyen", temperature: "neutre", surfaces: [...MEUBLES, "plan-de-travail", "murs"], coverStyl: "" },
  { id: "BO-04", nom: "Noyer", famille: "bois", couleurs: ["#6e4a32", "#4a2f1e", "#8a6244"], ton: "sombre", temperature: "chaude", surfaces: [...MEUBLES, "plan-de-travail", "murs", "tete-de-lit"], coverStyl: "" },
  { id: "BO-05", nom: "Teck", famille: "bois", couleurs: ["#9a6a3e", "#6f4626", "#b8875a"], ton: "moyen", temperature: "chaude", surfaces: [...MEUBLES, "plan-de-travail"], coverStyl: "" },
  { id: "BO-06", nom: "Bois brûlé", famille: "bois", couleurs: ["#3a302a", "#211b17", "#4d4038"], ton: "sombre", temperature: "neutre", surfaces: [...MEUBLES, "murs"], coverStyl: "" },
  { id: "BO-07", nom: "Frêne blanchi", famille: "bois", couleurs: ["#e6ddd0", "#c9bca9", "#f2ece3"], ton: "clair", temperature: "neutre", surfaces: [...MEUBLES, "murs"], coverStyl: "" },
  f("BO-08", "Chêne miel", "bois", "#c9a16a"),
  f("BO-09", "Chêne fumé", "bois", "#7b6450", { motif: "rustique" }),
  f("BO-10", "Chêne cérusé", "bois", "#d8cdbb"),
  f("BO-11", "Chêne doré", "bois", "#b98a4e"),
  f("BO-12", "Chêne brun", "bois", "#8a6a4c", { motif: "rustique" }),
  f("BO-13", "Chêne noir", "bois", "#2e2925"),
  f("BO-14", "Noyer clair", "bois", "#9a7350"),
  f("BO-15", "Noyer foncé", "bois", "#4f3524"),
  f("BO-16", "Hêtre", "bois", "#d6b58c"),
  f("BO-17", "Érable", "bois", "#e3cfae"),
  f("BO-18", "Bouleau", "bois", "#e8dcc4"),
  f("BO-19", "Pin clair", "bois", "#e0c595", { motif: "rustique" }),
  f("BO-20", "Pin vieilli", "bois", "#b08f63", { motif: "rustique" }),
  f("BO-21", "Merisier", "bois", "#a8623c"),
  f("BO-22", "Acajou", "bois", "#6e3524"),
  f("BO-23", "Wengé", "bois", "#3a2a22"),
  f("BO-24", "Ébène", "bois", "#25201d"),
  f("BO-25", "Olivier", "bois", "#b79a64", { motif: "rustique" }),
  f("BO-26", "Orme gris", "bois", "#9c9184"),
  f("BO-27", "Bois flotté", "bois", "#b8ada0", { motif: "rustique" }),
  f("BO-28", "Bois de grange", "bois", "#7a6c5f", { motif: "rustique" }),
  f("BO-29", "Bois blanc scandinave", "bois", "#efe6d6"),
  f("BO-30", "Bois gris perle", "bois", "#c4c0b8"),

  // ─── Unis (finition mate) ───
  { id: "UN-01", nom: "Blanc mat", famille: "uni", couleurs: ["#eeece8"], ton: "clair", temperature: "neutre", surfaces: [...MEUBLES, "murs", "electromenager"], coverStyl: "" },
  { id: "UN-02", nom: "Blanc cassé", famille: "uni", couleurs: ["#e8e0d2"], ton: "clair", temperature: "chaude", surfaces: [...MEUBLES, "murs"], coverStyl: "" },
  { id: "UN-03", nom: "Gris argile", famille: "uni", couleurs: ["#a39b91"], ton: "moyen", temperature: "neutre", surfaces: [...MEUBLES, "murs"], coverStyl: "" },
  { id: "UN-04", nom: "Gris anthracite", famille: "uni", couleurs: ["#3b3d40"], ton: "sombre", temperature: "froide", surfaces: [...MEUBLES, "murs", "electromenager"], coverStyl: "" },
  { id: "UN-05", nom: "Noir mat", famille: "uni", couleurs: ["#1d1d1e"], ton: "sombre", temperature: "neutre", surfaces: [...MEUBLES, "electromenager", "credence"], coverStyl: "" },
  { id: "UN-06", nom: "Vert sauge", famille: "uni", couleurs: ["#9aa58e"], ton: "moyen", temperature: "neutre", surfaces: [...MEUBLES, "murs"], coverStyl: "" },
  { id: "UN-07", nom: "Vert forêt", famille: "uni", couleurs: ["#34453a"], ton: "sombre", temperature: "froide", surfaces: [...MEUBLES, "murs"], coverStyl: "" },
  { id: "UN-08", nom: "Bleu nuit", famille: "uni", couleurs: ["#243247"], ton: "sombre", temperature: "froide", surfaces: [...MEUBLES, "murs"], coverStyl: "" },
  { id: "UN-09", nom: "Terracotta", famille: "uni", couleurs: ["#b0664a"], ton: "moyen", temperature: "chaude", surfaces: [...MEUBLES, "murs"], coverStyl: "" },
  { id: "UN-10", nom: "Beige lin", famille: "uni", couleurs: ["#cdbfa8"], ton: "clair", temperature: "chaude", surfaces: [...MEUBLES, "murs"], coverStyl: "" },
  f("UN-11", "Blanc neige", "uni", "#f7f6f3"),
  f("UN-12", "Ivoire", "uni", "#efe6d2"),
  f("UN-13", "Crème", "uni", "#eadfc6"),
  f("UN-14", "Sable", "uni", "#d8c8a8"),
  f("UN-15", "Greige", "uni", "#b9b0a2"),
  f("UN-16", "Taupe", "uni", "#8c7f72"),
  f("UN-17", "Gris perle", "uni", "#c9cacb"),
  f("UN-18", "Gris galet", "uni", "#9b9c9c"),
  f("UN-19", "Gris souris", "uni", "#7c7e80"),
  f("UN-20", "Gris ardoise", "uni", "#53585d"),
  f("UN-21", "Noir profond", "uni", "#121213"),
  f("UN-22", "Bleu ciel", "uni", "#a9c3d6"),
  f("UN-23", "Bleu gris", "uni", "#7f95a6"),
  f("UN-24", "Bleu pétrole", "uni", "#1f4a57"),
  f("UN-25", "Bleu canard", "uni", "#1d6470"),
  f("UN-26", "Bleu marine", "uni", "#1c2740"),
  f("UN-27", "Vert amande", "uni", "#b9cdb0"),
  f("UN-28", "Vert olive", "uni", "#6f7448"),
  f("UN-29", "Vert kaki", "uni", "#5b5e45"),
  f("UN-30", "Vert émeraude", "uni", "#1f5f4a"),
  f("UN-31", "Vert d'eau", "uni", "#a8cfc4"),
  f("UN-32", "Jaune moutarde", "uni", "#c79a2e"),
  f("UN-33", "Jaune paille", "uni", "#e6d38c"),
  f("UN-34", "Ocre", "uni", "#b8833a"),
  f("UN-35", "Rose poudré", "uni", "#dcb9b0"),
  f("UN-36", "Vieux rose", "uni", "#b98584"),
  f("UN-37", "Bordeaux", "uni", "#5a1f28"),
  f("UN-38", "Rouge brique", "uni", "#9a4030"),
  f("UN-39", "Aubergine", "uni", "#46283c"),
  f("UN-40", "Chocolat", "uni", "#4a3228"),

  // ─── Marbre et pierre ───
  { id: "MA-01", nom: "Marbre blanc veiné gris", famille: "marbre", couleurs: ["#eeedea", "#9b9b9b", "#d9d7d3"], ton: "clair", temperature: "froide", surfaces: ["credence", "plan-de-travail", "murs", "ilot", "mobilier"], coverStyl: "" },
  { id: "MA-02", nom: "Marbre blanc veiné or", famille: "marbre", couleurs: ["#f0ece4", "#b8975a", "#e0d8ca"], ton: "clair", temperature: "chaude", surfaces: ["credence", "plan-de-travail", "murs", "ilot", "mobilier"], coverStyl: "" },
  { id: "MA-03", nom: "Marbre noir veiné blanc", famille: "marbre", couleurs: ["#1e1f21", "#d8d8d6", "#2d2e31"], ton: "sombre", temperature: "froide", surfaces: ["credence", "plan-de-travail", "murs", "ilot", "mobilier"], coverStyl: "" },
  { id: "MA-04", nom: "Marbre vert", famille: "marbre", couleurs: ["#2f4a3e", "#c9d4c9", "#3d5c4e"], ton: "sombre", temperature: "froide", surfaces: ["credence", "plan-de-travail", "murs", "mobilier"], coverStyl: "" },
  { id: "MA-05", nom: "Travertin", famille: "marbre", motif: "travertin", couleurs: ["#d8c7ad", "#b9a582", "#e6d9c4"], ton: "clair", temperature: "chaude", surfaces: ["credence", "plan-de-travail", "murs", "ilot"], coverStyl: "" },
  { id: "MA-06", nom: "Ardoise", famille: "marbre", couleurs: ["#3e4144", "#2b2d30", "#55595d"], ton: "sombre", temperature: "froide", surfaces: ["credence", "plan-de-travail", "murs"], coverStyl: "" },
  pierre("MA-07", "Marbre blanc pur", "#f3f2ef", "#c9c9c7"),
  pierre("MA-08", "Marbre gris clair", "#cfd0d0", "#8f9092"),
  pierre("MA-09", "Marbre gris foncé", "#5b5e62", "#c9c9c9"),
  pierre("MA-10", "Marbre beige", "#e3d6c1", "#b39a78"),
  pierre("MA-11", "Marbre crème veiné brun", "#ece2cf", "#8a6a4a"),
  pierre("MA-12", "Marbre noir veiné or", "#1c1c1d", "#b89650"),
  pierre("MA-13", "Marbre rose", "#e5cfc6", "#b08a80"),
  pierre("MA-14", "Marbre bleu nuit", "#24324a", "#c9d2de"),
  pierre("MA-15", "Marbre brun", "#5a3f30", "#d8c3a3"),
  pierre("MA-16", "Onyx miel", "#d9b478", "#a8783a"),
  pierre("MA-17", "Pierre calcaire", "#ded6c6", "#c2b8a4", "travertin"),
  pierre("MA-18", "Pierre grise", "#9a9a96", "#6d6d69", "granit"),
  pierre("MA-19", "Granit noir", "#262729", "#55585c", "granit"),
  pierre("MA-20", "Granit gris", "#8b8d8e", "#4f5153", "granit"),

  // ─── Béton et minéral ───
  { id: "BE-01", nom: "Béton clair", famille: "beton", couleurs: ["#bdbab4", "#a5a29c", "#cfccc6"], ton: "clair", temperature: "neutre", surfaces: ["credence", "plan-de-travail", "murs", "ilot", "facades"], coverStyl: "" },
  { id: "BE-02", nom: "Béton anthracite", famille: "beton", couleurs: ["#55575a", "#404245", "#6a6c6f"], ton: "sombre", temperature: "froide", surfaces: ["credence", "plan-de-travail", "murs", "ilot", "facades"], coverStyl: "" },
  { id: "BE-03", nom: "Terrazzo clair", famille: "beton", motif: "terrazzo", couleurs: ["#e4e0d8", "#9c9890", "#c27a5c", "#5d6b6a"], ton: "clair", temperature: "neutre", surfaces: ["credence", "plan-de-travail", "murs", "mobilier"], coverStyl: "" },
  f("BE-04", "Béton blanc", "beton", "#dcdad5"),
  f("BE-05", "Béton gris moyen", "beton", "#8f8e8a"),
  f("BE-06", "Béton brut", "beton", "#a09c93"),
  f("BE-07", "Béton ciré sable", "beton", "#cdbfa6", { motif: "cire" }),
  f("BE-08", "Béton ciré taupe", "beton", "#8d8074", { motif: "cire" }),
  f("BE-09", "Béton noir", "beton", "#2c2d2f"),
  f("BE-10", "Enduit à la chaux", "beton", "#e6e0d3", { motif: "cire" }),
  f("BE-11", "Enduit argile", "beton", "#c4a98a", { motif: "cire" }),
  f("BE-12", "Enduit terracotta", "beton", "#b9745a", { motif: "cire" }),
  f("BE-13", "Terrazzo gris", "beton", "#b9b8b4", { motif: "terrazzo", couleurs: ["#b9b8b4", "#6f6e6a", "#e6e4de", "#8a7a66"] }),
  f("BE-14", "Terrazzo noir", "beton", "#2b2c2e", { motif: "terrazzo", couleurs: ["#2b2c2e", "#d8d8d4", "#b08a5a", "#7f8c8a"] }),

  // ─── Métal ───
  { id: "ME-01", nom: "Inox brossé", famille: "metal", couleurs: ["#b9bcbe", "#9ea1a4", "#d3d6d8"], ton: "clair", temperature: "froide", surfaces: ["credence", "electromenager", "ilot", "facades", "mobilier"], coverStyl: "" },
  { id: "ME-02", nom: "Laiton brossé", famille: "metal", couleurs: ["#b59a62", "#937a45", "#cdb47c"], ton: "moyen", temperature: "chaude", surfaces: ["credence", "ilot", "facades", "mobilier"], coverStyl: "" },
  { id: "ME-03", nom: "Acier noir", famille: "metal", couleurs: ["#2f3133", "#222426", "#44474a"], ton: "sombre", temperature: "froide", surfaces: ["credence", "electromenager", "ilot", "facades", "mobilier"], coverStyl: "" },
  { id: "ME-04", nom: "Métal oxydé", famille: "metal", motif: "oxyde", couleurs: ["#7a4a2e", "#4b2e1f", "#a36a43"], ton: "sombre", temperature: "chaude", surfaces: ["murs", "ilot", "mobilier"], coverStyl: "" },
  f("ME-05", "Aluminium brossé", "metal", "#c9cccf"),
  f("ME-06", "Acier gris", "metal", "#8a8d90"),
  f("ME-07", "Titane", "metal", "#6f7175"),
  f("ME-08", "Cuivre brossé", "metal", "#b87348"),
  f("ME-09", "Bronze", "metal", "#7d5f3a"),
  f("ME-10", "Or brossé", "metal", "#c9a85a"),
  f("ME-11", "Or rose", "metal", "#cf9c88"),
  f("ME-12", "Champagne", "metal", "#cfc0a0"),
  f("ME-13", "Zinc patiné", "metal", "#7f8a8c", { motif: "oxyde" }),
  f("ME-14", "Rouille", "metal", "#8f4a26", { motif: "oxyde" }),

  // ─── Textile et cuir ───
  { id: "TX-01", nom: "Lin naturel", famille: "textile", couleurs: ["#cbbfa9", "#b0a38b"], ton: "clair", temperature: "chaude", surfaces: ["murs", "tete-de-lit", "portes", "mobilier"], coverStyl: "" },
  { id: "TX-02", nom: "Tissu gris chiné", famille: "textile", couleurs: ["#8e8e8c", "#737371"], ton: "moyen", temperature: "neutre", surfaces: ["murs", "tete-de-lit", "mobilier"], coverStyl: "" },
  { id: "TX-03", nom: "Cuir cognac", famille: "textile", motif: "cuir", couleurs: ["#8a5232", "#6b3d24"], ton: "moyen", temperature: "chaude", surfaces: ["tete-de-lit", "mobilier", "portes"], coverStyl: "" },
  f("TX-04", "Lin blanc", "textile", "#e9e3d6"),
  f("TX-05", "Lin gris", "textile", "#a8a49c"),
  f("TX-06", "Toile de jute", "textile", "#b79c74"),
  f("TX-07", "Tissu anthracite", "textile", "#44464a"),
  f("TX-08", "Tissu bleu nuit", "textile", "#2a3447"),
  f("TX-09", "Tissu vert sauge", "textile", "#98a38d"),
  f("TX-10", "Tissu terracotta", "textile", "#b16a4e"),
  f("TX-11", "Cuir noir", "textile", "#232121", { motif: "cuir" }),
  f("TX-12", "Cuir chocolat", "textile", "#4b3024", { motif: "cuir" }),
  f("TX-13", "Cuir camel", "textile", "#b07a45", { motif: "cuir" }),
  f("TX-14", "Cuir crème", "textile", "#e0d2b8", { motif: "cuir" }),

  // ─── Organique ───
  { id: "OR-01", nom: "Liège", famille: "organique", couleurs: ["#b58a5c", "#8c6440", "#cfa676"], ton: "moyen", temperature: "chaude", surfaces: ["murs", "mobilier", "tete-de-lit"], coverStyl: "" },
  { id: "OR-02", nom: "Rotin tressé", famille: "organique", motif: "tresse", couleurs: ["#c9a46c", "#9c7742"], ton: "moyen", temperature: "chaude", surfaces: ["portes", "mobilier", "tete-de-lit"], coverStyl: "" },
  f("OR-03", "Liège clair", "organique", "#d1ad7e"),
  f("OR-04", "Liège foncé", "organique", "#7d5a3a"),
  f("OR-05", "Rotin clair", "organique", "#dcc08e", { motif: "tresse" }),
  f("OR-06", "Rotin foncé", "organique", "#8a6238", { motif: "tresse" }),
  f("OR-07", "Liège miel", "organique", "#c79a5e"),
  f("OR-08", "Paille tressée", "organique", "#d6bf85", { motif: "tresse" }),

  // ─── Films pour vitrages ───
  { id: "VE-01", nom: "Verre dépoli", famille: "verre", motif: "depoli", couleurs: ["#f2f4f5"], ton: "clair", temperature: "neutre", surfaces: ["vitrage"], coverStyl: "" },
  { id: "VE-02", nom: "Verre cannelé", famille: "verre", motif: "cannele", couleurs: ["#e9eef0"], ton: "clair", temperature: "neutre", surfaces: ["vitrage"], coverStyl: "" },
  { id: "VE-03", nom: "Film solaire argent", fabricant: "Solar Screen", famille: "verre", motif: "miroir", couleurs: ["#aeb6bd"], ton: "moyen", temperature: "froide", surfaces: ["vitrage"], coverStyl: "" },
  { id: "VE-04", nom: "Film solaire neutre", fabricant: "Solar Screen", famille: "verre", motif: "teinte", couleurs: ["#5d6366"], ton: "sombre", temperature: "neutre", surfaces: ["vitrage"], coverStyl: "" },
  f("VE-05", "Verre dépoli opale", "verre", "#ffffff", { motif: "depoli" }),
  f("VE-06", "Verre dépoli gris", "verre", "#c4c9cc", { motif: "depoli" }),
  f("VE-07", "Verre cannelé fumé", "verre", "#b9bfc2", { motif: "cannele" }),
  f("VE-08", "Film solaire bronze", "verre", "#a38a68", { motif: "miroir", fabricant: "Solar Screen" }),
  f("VE-09", "Film solaire bleuté", "verre", "#8ea4ba", { motif: "miroir", fabricant: "Solar Screen" }),
  f("VE-10", "Film solaire fumé", "verre", "#3a3d40", { motif: "teinte", fabricant: "Solar Screen" }),
];

export function getFinition(id: string): FinitionSimulateur | undefined {
  return finitions.find((f) => f.id === id);
}

/** Texte de la référence pour la demande de rendez-vous et le récapitulatif. */
export function referenceFinition(f: FinitionSimulateur): string {
  return f.coverStyl ? `${f.id} · réf. ${f.fabricant ?? "Cover Styl'"} ${f.coverStyl}` : `${f.id} · référence à choisir sur échantillon`;
}
