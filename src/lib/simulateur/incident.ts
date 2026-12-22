// Incidents du simulateur côté visiteur.
// 1. signalerIncident : envoie au serveur l'étape et le message d'erreur technique (journal du serveur), pour comprendre
//    les pannes sur les appareils qu'on n'a pas sous la main. Ni photo ni donnée personnelle ; ne gêne jamais le visiteur.
// 2. Repères de plantage : un téléphone à court de mémoire ne lève pas d'erreur, le système ferme la page et Safari la
//    recharge (« Un problème est survenu »). Un repère posé avant un calcul lourd ou l'ouverture de l'appareil photo,
//    retiré après, et retrouvé au chargement suivant (sessionStorage survit au rechargement de l'onglet), révèle ce
//    plantage. Chaque repère porte l'identifiant de la page qui l'a posé : celui d'une page encore vivante est ignoré.

export type EtapeIncident = "photo-perdue" | "lecture" | "analyse" | "plantage";
export type CalculLourd = "analyse" | "rendu";

export function signalerIncident(etape: EtapeIncident, message: string) {
  try {
    void fetch("/api/simulateur/incident", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ etape, message: message.slice(0, 300) }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // rien : le signalement est facultatif
  }
}

/** Identifiant de cette page (nouveau à chaque chargement, donc à chaque rechargement). */
const PAGE = Math.random().toString(36).slice(2, 10);

// Page en train d'être quittée (rechargement, fermeture) : les calculs interrompus échouent alors en cascade (images,
// envois coupés). Ce n'est pas une panne : on ne nettoie rien, pour que la page suivante retrouve photo et repères.
let quittee = false;
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => void (quittee = true));
  window.addEventListener("pageshow", () => void (quittee = false)); // retour arrière : page restaurée telle quelle
}
export const pageQuittee = () => quittee;
const DUREE_MAX = 3 * 60 * 1000;
const CLE_CALCUL = "refit-simulateur-calcul";
const CLE_CHOIX = "refit-simulateur-choix-photo";

type Repere<T> = { page: string; quand: number; valeur: T };

function poser<T>(cle: string, valeur: T | null) {
  try {
    if (valeur === null) sessionStorage.removeItem(cle);
    else sessionStorage.setItem(cle, JSON.stringify({ page: PAGE, quand: Date.now(), valeur } satisfies Repere<T>));
  } catch {
    // stockage indisponible (navigation privée ancienne) : pas de repère
  }
}

/** Repère laissé par une page précédente, morte avant de le retirer : rendu une seule fois, puis effacé. */
function relever<T>(cle: string): T | null {
  try {
    const brut = sessionStorage.getItem(cle);
    if (!brut) return null;
    const r = JSON.parse(brut) as Repere<T>;
    if (r.page === PAGE) return null; // posé par cette page, toujours vivante : calcul en cours
    sessionStorage.removeItem(cle);
    return Date.now() - r.quand < DUREE_MAX ? r.valeur : null;
  } catch {
    return null;
  }
}

/** Calcul lourd en cours (null quand il est fini, réussi ou non). */
export const noterCalcul = (etape: CalculLourd | null) => poser(CLE_CALCUL, etape);
/** Calcul interrompu par un rechargement de la page lors de la visite précédente. */
export const calculInterrompu = () => relever<CalculLourd>(CLE_CALCUL);

/**
 * Sélecteur de photo ouvert (appareil photo, photothèque). Le repère est retiré à la réception de la photo, à
 * l'annulation, ou au retour sur la page vivante : il ne reste que si la page a été rechargée pendant le choix.
 */
export function noterChoixPhoto(champ: HTMLInputElement | null) {
  poser(CLE_CHOIX, true);
  const retirer = () => poser(CLE_CHOIX, null);
  champ?.addEventListener("cancel", retirer, { once: true });
  window.addEventListener("focus", () => setTimeout(retirer, 1500), { once: true });
}
export const finChoixPhoto = () => poser(CLE_CHOIX, null);
/** Page rechargée pendant le choix de la photo (appareil photo surtout) lors de la visite précédente. */
export const choixPhotoInterrompu = () => relever<boolean>(CLE_CHOIX) === true;
