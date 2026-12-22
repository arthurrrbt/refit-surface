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

/**
 * Rend tout de suite la mémoire d'un canevas devenu inutile. Safari sur iPhone plafonne la mémoire de l'ensemble des
 * canevas d'une page et ne la libère qu'au passage du ramasse-miettes : sans cela, quelques photos suffisent à le saturer.
 */
export function libererCanevas(c: HTMLCanvasElement) {
  c.width = 0;
  c.height = 0;
}

export class ErreurPhoto extends Error {
  /** Cause technique (journal des incidents), jamais montrée au visiteur */
  detail?: string;
}

export function verifierFichier(f: File) {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  const okType = FORMATS_ACCEPTES.includes(f.type) || ["jpg", "jpeg", "png", "webp", "heic", "heif"].includes(ext);
  if (!okType) throw new ErreurPhoto("Ce fichier n'est pas une photo prise en charge. Formats acceptés : JPG, PNG, WEBP ou HEIC.");
  if (f.size > POIDS_MAX) throw new ErreurPhoto(`Photo trop lourde (${(f.size / 1024 / 1024).toFixed(0)} Mo). Maximum : 20 Mo.`);
}

/** Photo décodée, quelle que soit la méthode de lecture du navigateur. */
type Decodee = { image: CanvasImageSource; largeur: number; hauteur: number; liberer: () => void };

const raison = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e));

async function decoder(source: Blob): Promise<Decodee> {
  const causes: string[] = [];
  // 1. Balise image : la méthode la plus répandue. Safari (iPhone) y lit le HEIC, et tous les navigateurs
  //    redressent la photo d'après son orientation EXIF (photo prise téléphone tourné).
  const url = URL.createObjectURL(source);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (img.naturalWidth > 0) return { image: img, largeur: img.naturalWidth, hauteur: img.naturalHeight, liberer: () => URL.revokeObjectURL(url) };
  } catch (e) {
    causes.push(`image ${raison(e)}`);
  }
  URL.revokeObjectURL(url);
  // 2. createImageBitmap (navigateurs où la balise image échoue, photos très grandes)
  try {
    const bmp = await createImageBitmap(source, { imageOrientation: "from-image" });
    return { image: bmp, largeur: bmp.width, hauteur: bmp.height, liberer: () => bmp.close() };
  } catch (e) {
    causes.push(`bitmap ${raison(e)}`);
  }
  const heic = /heic|heif/i.test(source.type) || (source instanceof File && /\.(heic|heif)$/i.test(source.name));
  const erreur = new ErreurPhoto(
    heic
      ? "Votre navigateur ne sait pas lire cette photo au format HEIC. Envoyez-la en JPG, ou faites une capture d'écran de la photo et choisissez la capture. Sur iPhone, pour les prochaines photos : Réglages › Appareil photo › Formats › « Le plus compatible »."
      : "Impossible de lire cette photo. Essayez avec une autre photo, au format JPG ou PNG.",
  );
  erreur.detail = `${source.type || "type inconnu"}, ${Math.round(source.size / 1024)} Ko : ${causes.join(" | ")}`;
  throw erreur;
}

function pixels(photo: Decodee, cote: number): ImageRGBA {
  const echelle = Math.min(1, cote / Math.max(photo.largeur, photo.hauteur));
  const w = Math.max(1, Math.round(photo.largeur * echelle)), h = Math.max(1, Math.round(photo.hauteur * echelle));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.imageSmoothingQuality = "high";
  c.drawImage(photo.image, 0, 0, w, h);
  const d = c.getImageData(0, 0, w, h);
  libererCanevas(canvas);
  return { width: w, height: h, data: d.data };
}

export type PhotoChargee = { petite: ImageRGBA; grande: ImageRGBA; detourage: ImageRGBA; largeur: number; hauteur: number };

/** Lit une photo (fichier du visiteur ou adresse d'une photo d'exemple). */
export async function chargerPhoto(source: File | string): Promise<PhotoChargee> {
  if (source instanceof File) verifierFichier(source);
  const blob = typeof source === "string" ? await (await fetch(source)).blob() : source;
  const photo = await decoder(blob);
  try {
    if (Math.min(photo.largeur, photo.hauteur) < COTE_MIN) {
      throw new ErreurPhoto(`Photo trop petite (${photo.largeur} × ${photo.hauteur} px). Il faut au moins ${COTE_MIN} px de côté pour une simulation lisible.`);
    }
    const grande = pixels(photo, TAILLE_RENDU);
    const petite = pixels(photo, TAILLE_ANALYSE);
    const detourage = pixels(photo, TAILLE_DETOURAGE);
    return { petite, grande, detourage, largeur: grande.width, hauteur: grande.height };
  } finally {
    photo.liberer();
  }
}

/** Image affichable (data: JPEG) à partir de pixels, réduite si besoin (envoi avec la demande de rendez-vous). */
export function versJpeg(img: ImageRGBA, cote = 1400, qualite = 0.84): string {
  const src = document.createElement("canvas");
  src.width = img.width;
  src.height = img.height;
  src.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  const echelle = Math.min(1, cote / Math.max(img.width, img.height));
  if (echelle === 1) {
    const url = src.toDataURL("image/jpeg", qualite);
    libererCanevas(src);
    return url;
  }
  const dst = document.createElement("canvas");
  dst.width = Math.round(img.width * echelle);
  dst.height = Math.round(img.height * echelle);
  const c = dst.getContext("2d")!;
  c.imageSmoothingQuality = "high";
  c.drawImage(src, 0, 0, dst.width, dst.height);
  libererCanevas(src);
  const url = dst.toDataURL("image/jpeg", qualite);
  libererCanevas(dst);
  return url;
}
