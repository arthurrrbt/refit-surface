// Photos d'exemple du simulateur, avec leur analyse préparée par Claude (lecture des photos dans une conversation
// du compte Claude de REFIT, sans API) : contours de chaque surface, nature de la surface, matière actuelle et style.
// Le moteur du navigateur ne sert ici qu'à découper la photo en parcelles, pour permettre les retouches au doigt.

import type { StaticImageData } from "next/image";
import creme from "@/assets/simulateur/exemple-cuisine-creme.jpg";
import noire from "@/assets/simulateur/exemple-cuisine-noire.jpg";
import type { Piece, StylePhoto, Zone } from "./types";

export type ExempleSimulateur = {
  id: string;
  titre: string;
  photo: StaticImageData;
  alt: string;
  credit: string;
  piece: Piece;
  style: StylePhoto;
  zones: Zone[];
  zonePrincipale: string;
};

const p = (...xy: number[]) => {
  const pts = [];
  for (let i = 0; i < xy.length; i += 2) pts.push({ x: xy[i], y: xy[i + 1] });
  return pts;
};
const quad = (...xy: number[]) => p(...xy) as Zone["quad"];

export const exemples: ExempleSimulateur[] = [
  {
    id: "cuisine-creme",
    titre: "Cuisine crème des années 80",
    photo: creme,
    alt: "Cuisine en L aux façades crème à filets bruns, crédence en carrelage beige et fenêtre à droite",
    credit: "Photo d'exemple",
    piece: "cuisine",
    style: {
      palette: ["#e0d2ae", "#c4ad86", "#a8743f", "#5a4030", "#f2f2ee"],
      luminosite: "claire",
      temperature: "chaude",
      saturation: "neutre",
      lumiere: "douce",
      resume: "Cuisine aux façades crème à filets bruns et crédence en carrelage beige, lumière naturelle douce venant de la fenêtre",
    },
    zonePrincipale: "facades",
    zones: [
      {
        id: "facades",
        type: "facades",
        polygones: [
          p(0, 0, 0.11, 0, 0.115, 0.04, 0.175, 0.06, 0.18, 0.32, 0.12, 0.31, 0.11, 0.24, 0, 0.21),
          p(0.175, 0.06, 0.67, 0.075, 0.67, 0.32, 0.18, 0.325),
          p(0.22, 0.525, 0.7, 0.525, 0.7, 0.83, 0.22, 0.83),
          p(0.7, 0.525, 0.935, 0.56, 0.935, 0.91, 0.7, 0.85),
          p(0.1, 0.575, 0.225, 0.53, 0.225, 0.84, 0.1, 0.94),
          p(0, 0.78, 0.1, 0.75, 0.1, 1, 0, 1),
        ],
        quad: quad(0, 0, 0.94, 0, 0.94, 1, 0, 1),
        aire: 0.45,
        confiance: 0.95,
        matiereActuelle: "crème à filets bruns",
        couleur: "#e0d2ae",
      },
      {
        id: "credence",
        type: "credence",
        polygones: [p(0, 0.22, 0.11, 0.25, 0.12, 0.33, 0.79, 0.33, 0.79, 0.48, 0.7, 0.49, 0.22, 0.495, 0.1, 0.51, 0, 0.515)],
        quad: quad(0, 0.33, 0.79, 0.33, 0.79, 0.5, 0, 0.5),
        aire: 0.13,
        confiance: 0.95,
        matiereActuelle: "carrelage beige",
        couleur: "#c4ad86",
      },
      {
        id: "plan",
        type: "plan-de-travail",
        polygones: [
          p(0, 0.505, 0.22, 0.49, 0.7, 0.49, 0.79, 0.495, 0.95, 0.53, 0.935, 0.56, 0.7, 0.525, 0.22, 0.525, 0.1, 0.58, 0, 0.63),
          p(0.71, 0.497, 0.92, 0.502, 0.93, 0.535, 0.72, 0.522),
        ],
        quad: quad(0, 0.49, 0.95, 0.49, 0.95, 0.56, 0, 0.56),
        aire: 0.04,
        confiance: 0.9,
        matiereActuelle: "stratifié brun",
        couleur: "#5a4030",
      },
      {
        id: "vitrage",
        type: "vitrage",
        polygones: [p(0.81, 0.085, 0.94, 0.075, 0.94, 0.42, 0.81, 0.425), p(0.965, 0.065, 1, 0.06, 1, 0.42, 0.965, 0.42)],
        quad: quad(0.81, 0.06, 1, 0.06, 1, 0.43, 0.81, 0.43),
        aire: 0.06,
        confiance: 0.95,
        matiereActuelle: "vitrage clair",
        couleur: "#e8eef0",
      },
    ],
  },
  {
    id: "cuisine-noire",
    titre: "Cuisine noire, plan de travail blanc",
    photo: noire,
    alt: "Cuisine aux meubles bas noirs, plan de travail blanc en L, murs en enduit beige et fenêtre à petits carreaux",
    credit: "Visuel d'illustration",
    piece: "cuisine",
    style: {
      palette: ["#1c1f24", "#e9e6df", "#cfc6b8", "#8a7a68", "#3a2f27"],
      luminosite: "moyenne",
      temperature: "neutre",
      saturation: "neutre",
      lumiere: "vive",
      resume: "Cuisine contemporaine aux façades noires veinées et plan de travail blanc, murs en enduit beige, lumière du jour franche",
    },
    zonePrincipale: "facades",
    zones: [
      {
        id: "facades",
        type: "facades",
        polygones: [
          p(0, 0.515, 0.535, 0.508, 0.555, 0.53, 0.555, 0.8, 0, 0.8),
          p(0.05, 0.52, 0.32, 0.52, 0.32, 0.735, 0.05, 0.735),
          p(0.555, 0.53, 0.7, 0.8, 0.7, 1, 0.555, 1),
          p(0.7, 0.845, 1, 0.845, 1, 1, 0.7, 1),
        ],
        quad: quad(0, 0.5, 1, 0.5, 1, 1, 0, 1),
        aire: 0.3,
        confiance: 0.95,
        matiereActuelle: "noir veiné",
        couleur: "#1c1f24",
      },
      {
        id: "plan",
        type: "plan-de-travail",
        polygones: [p(0, 0.49, 0.53, 0.485, 0.75, 0.485, 1, 0.46, 1, 0.845, 0.7, 0.845, 0.7, 0.8, 0.555, 0.53, 0.535, 0.512, 0, 0.52)],
        quad: quad(0.53, 0.49, 1, 0.46, 1, 0.845, 0.7, 0.845),
        aire: 0.14,
        confiance: 0.9,
        matiereActuelle: "blanc uni",
        couleur: "#e9e6df",
      },
      {
        id: "murs",
        type: "murs",
        polygones: [
          p(0, 0.28, 0.36, 0.28, 0.36, 0, 0.795, 0, 0.795, 0.465, 0.74, 0.49, 0, 0.49),
          p(0.365, 0.265, 0.76, 0.265, 0.76, 0.29, 0.365, 0.29),
          p(0.795, 0.08, 0.875, 0.12, 0.875, 0.45, 0.795, 0.45),
        ],
        quad: quad(0, 0, 0.795, 0, 0.795, 0.49, 0, 0.49),
        aire: 0.3,
        confiance: 0.9,
        matiereActuelle: "enduit beige",
        couleur: "#cfc6b8",
      },
      {
        id: "vitrage",
        type: "vitrage",
        polygones: [p(0.885, 0.1, 1, 0.05, 1, 0.45, 0.885, 0.44)],
        quad: quad(0.885, 0.05, 1, 0.05, 1, 0.45, 0.885, 0.45),
        aire: 0.04,
        confiance: 0.9,
        matiereActuelle: "vitrage clair",
        couleur: "#dfe6e2",
      },
    ],
  },
];
