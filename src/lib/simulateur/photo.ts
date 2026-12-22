// Lecture d'une photo choisie par le visiteur : contrôles (format, poids, taille), redressement, réduction.

import type { ImageRGBA } from "./protocole";

export const FORMATS_ACCEPTES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
export const POIDS_MAX = 20 * 1024 * 1024;
const COTE_MIN = 400;
/** Taille d'analyse (rapide) et taille du rendu (net sur téléphone et ordinateur) */
export const TAILLE_ANALYSE = 480;
export const TAILLE_RENDU = 1400;
/** Taille de travail du détourage précis (le modèle lit un carré de 1024) */
export const TAILLE_DETOURAGE = 1024;

export class ErreurPhoto extends Error {}

export function verifierFichier(f: File) {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  const okType = FORMATS_ACCEPTES.includes(f.type) || ["jpg", "jpeg", "png", "webp", "heic", "heif"].includes(ext);
  if (!okType) throw new ErreurPhoto("Ce fichier n'est pas une photo prise en charge. Formats acceptés : JPG, PNG, WEBP ou HEIC.");
  if (f.size > POIDS_MAX) throw new ErreurPhoto(`Photo trop lourde (${(f.size / 1024 / 1024).toFixed(0)} Mo). Maximum : 20 Mo.`);
}

async function decoder(source: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(source, { imageOrientation: "from-image" });
  } catch {
    const heic = /heic|heif/i.test(source.type) || (source instanceof File && /\.(heic|heif)$/i.test(source.name));
    throw new ErreurPhoto(
      heic
        ? "Votre navigateur ne sait pas lire le format HEIC. Sur iPhone, utilisez Safari, ou envoyez la photo en JPG (Réglages › Appareil photo › Formats › « Le plus compatible »)."
        : "Impossible de lire cette photo. Essayez avec une autre photo, au format JPG ou PNG.",
    );
  }
}

function pixels(bmp: ImageBitmap, cote: number): ImageRGBA {
  const echelle = Math.min(1, cote / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * echelle)), h = Math.max(1, Math.round(bmp.height * echelle));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.imageSmoothingQuality = "high";
  c.drawImage(bmp, 0, 0, w, h);
  const d = c.getImageData(0, 0, w, h);
  return { width: w, height: h, data: d.data };
}

export type PhotoChargee = { petite: ImageRGBA; grande: ImageRGBA; detourage: ImageRGBA; largeur: number; hauteur: number };

/** Lit une photo (fichier du visiteur ou adresse d'une photo d'exemple). */
export async function chargerPhoto(source: File | string): Promise<PhotoChargee> {
  if (source instanceof File) verifierFichier(source);
  const blob = typeof source === "string" ? await (await fetch(source)).blob() : source;
  const bmp = await decoder(blob);
  if (Math.min(bmp.width, bmp.height) < COTE_MIN) {
    bmp.close();
    throw new ErreurPhoto(`Photo trop petite (${bmp.width} × ${bmp.height} px). Il faut au moins ${COTE_MIN} px de côté pour une simulation lisible.`);
  }
  const grande = pixels(bmp, TAILLE_RENDU);
  const petite = pixels(bmp, TAILLE_ANALYSE);
  const detourage = pixels(bmp, TAILLE_DETOURAGE);
  bmp.close();
  return { petite, grande, detourage, largeur: grande.width, hauteur: grande.height };
}

/** Image affichable (data: JPEG) à partir de pixels, réduite si besoin (envoi avec la demande de rendez-vous). */
export function versJpeg(img: ImageRGBA, cote = 1400, qualite = 0.84): string {
  const src = document.createElement("canvas");
  src.width = img.width;
  src.height = img.height;
  src.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  const echelle = Math.min(1, cote / Math.max(img.width, img.height));
  if (echelle === 1) return src.toDataURL("image/jpeg", qualite);
  const dst = document.createElement("canvas");
  dst.width = Math.round(img.width * echelle);
  dst.height = Math.round(img.height * echelle);
  const c = dst.getContext("2d")!;
  c.imageSmoothingQuality = "high";
  c.drawImage(src, 0, 0, dst.width, dst.height);
  return dst.toDataURL("image/jpeg", qualite);
}
