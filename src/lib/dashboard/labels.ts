// Libellés du tableau de bord, partagés entre le serveur et les composants du navigateur.

export const PERIODS = { "7j": "7 jours", "30j": "30 jours", mois: "Ce mois", annee: "Année" } as const;
export type Period = keyof typeof PERIODS;

export const UNIVERS = { home: "Cuisine & intérieur", glass: "Vitrage", pro: "Professionnels", boat: "Bateau", van: "Van" } as const;
export type Univers = keyof typeof UNIVERS;

export const isPeriod = (v: unknown): v is Period => typeof v === "string" && v in PERIODS;
export const isUnivers = (v: unknown): v is Univers => typeof v === "string" && v in UNIVERS;
