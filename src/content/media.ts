import type { StaticImageData } from "next/image";
import type { UniversSlug } from "./univers";

// Photos et vidéos du site. Elles font partie du code (dossiers src/assets/media et public/media) :
// elles sont publiées avec le site et ne dépendent d'aucun stockage personnel.
// Les images sont importées statiquement : Next.js connaît leurs dimensions et sert du WebP/AVIF adapté à l'écran.
import restaurant from "@/assets/media/restaurant.jpg";
import vitragePose from "@/assets/media/vitrage-pose.jpg";
import cuisineBois4 from "@/assets/media/cuisine-bois-4.jpg";
import bateauCuisine from "@/assets/media/bateau-cuisine.jpg";
import poseMarbreTable from "@/assets/media/pose-marbre-table.jpg";
import vanInterieur from "@/assets/media/van-interieur.jpg";
import boatPostePilotage from "@/assets/media/boat-poste-pilotage.jpg";

/** Fond de l'ouverture de l'accueil : Saint-Malo intra-muros vu du ciel. */
export { default as saintMalo } from "@/assets/media/saint-malo.jpg";

/** `credit` : origine affichée sous la photo quand ce n'est pas un chantier REFIT (visuel fabricant ou d'illustration). */
export type Photo = { src: StaticImageData; alt: string; credit?: string };
export type Video = { src: string; poster: string; title: string };

/** Image de l'ouverture : le geste de pose, pour comprendre le métier en un coup d'œil (image extraite d'une vidéo Cover Styl'). */
export const heroExample: Photo & { label: string; description: string } = {
  src: poseMarbreTable,
  alt: "Un poseur lisse à la raclette un revêtement adhésif effet marbre blanc sur une table noire",
  label: "Exemple de pose · Cover Styl'",
  description:
    "Un revêtement adhésif effet marbre posé sur une table existante : lissé à la raclette, sans démonter ni remplacer le mobilier.",
};

/**
 * Photo représentative de chaque univers (cartes de l'accueil et en-tête des pages).
 * Aucune n'est encore un chantier REFIT : la mention `credit` l'indique sous la photo des pages univers.
 */
export const universPhoto: Partial<Record<UniversSlug, Photo>> = {
  home: { src: cuisineBois4, alt: "Cuisine blanche, crédence et plan de travail effet bois", credit: "Visuel d'illustration" },
  glass: { src: vitragePose, alt: "Pose d'un film sur une porte vitrée", credit: "Visuel d'illustration" },
  pro: { src: restaurant, alt: "Exemple de salle de restaurant et de bar aux surfaces habillées de revêtements décoratifs", credit: "Visuel d'illustration" },
  boat: { src: boatPostePilotage, alt: "Poste de pilotage d'un bateau : console crème, coffre à abattant en teck et évier inox", credit: "Visuel d'illustration" },
  // Visuel Cover Styl' (article « campervan interior refresh »), en attendant une photo de chantier REFIT
  van: { src: vanInterieur, alt: "Intérieur de van aménagé : placards et plan de travail effet bois, banquette, porte ouverte sur la plage", credit: "Visuel Cover Styl'" },
};

/** Photos des cartes de l'accueil : celles des univers, sauf Boat qui garde l'intérieur de yacht sur sa carte. */
export const universCardPhoto: Partial<Record<UniversSlug, Photo>> = {
  ...universPhoto,
  boat: { src: bateauCuisine, alt: "Cuisine d'un yacht en bois verni avec plan de travail sombre" },
};

const video = (name: string, title: string): Video => ({
  src: `/media/videos/${name}.mp4`,
  poster: `/media/videos/${name}.jpg`,
  title,
});

/** Vidéos de pose, au format vertical (téléphone), accélérées et sans son. */
export const videos = {
  cuisine: video("pose-cuisine-noir-mat", "Cuisine habillée en noir mat, sans changer les meubles"),
  vitrage: video("pose-film-vitrage", "Pose d'un film solaire sur une porte vitrée"),
  mural: video("pose-revetement-mural", "Revêtement mural posé en une journée"),
  mobilier: video("pose-film-mobilier", "Tables de restaurant habillées d'un film effet marbre"),
  panneau: video("pose-panneau-texture", "Panneau décoratif habillé d'un film texturé"),
  interieur: video("pose-film-interieur", "Habillage de menuiseries et de murs par film décoratif"),
} satisfies Record<string, Video>;

/** Ordre du carrousel « La pose en vidéo » : on alterne cuisine, vitrage, murs, professionnels. */
export const videoCarousel: Video[] = [videos.cuisine, videos.vitrage, videos.mural, videos.mobilier, videos.panneau, videos.interieur];

/** Vidéo montrée sur la page de chaque univers (aucune pour l'instant pour Boat). */
export const universVideo: Partial<Record<UniversSlug, Video>> = {
  home: videos.cuisine,
  glass: videos.vitrage,
  pro: videos.mobilier,
};
