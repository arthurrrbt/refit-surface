// Transmission du projet du simulateur vers la prise de rendez-vous, sans rien ressaisir.
// Gardé en mémoire et dans l'onglet (sessionStorage) : rien n'est envoyé tant que le client n'a pas confirmé.

import type { ProjetSimulateur } from "./types";

const CLE = "refit-projet-simulateur";
let enMemoire: ProjetSimulateur | null = null;

export function enregistrerProjet(p: ProjetSimulateur) {
  enMemoire = p;
  try {
    sessionStorage.setItem(CLE, JSON.stringify(p));
  } catch {
    // Stockage plein ou désactivé : le projet reste en mémoire tant que l'onglet est ouvert
  }
}

export function lireProjet(): ProjetSimulateur | null {
  if (enMemoire) return enMemoire;
  try {
    const brut = sessionStorage.getItem(CLE);
    if (!brut) return null;
    const p = JSON.parse(brut) as ProjetSimulateur;
    if (!p.photoOriginale?.startsWith("data:image/") || !Array.isArray(p.choix)) return null;
    enMemoire = p;
    return p;
  } catch {
    return null;
  }
}

export function effacerProjet() {
  enMemoire = null;
  try {
    sessionStorage.removeItem(CLE);
  } catch {}
}

/** Convertit une image « data: » en fichier (pour l'envoi avec la demande de rendez-vous). */
export function versFichier(dataUrl: string, nom: string): File {
  // Décodage direct (la politique de sécurité du site n'autorise pas fetch("data:…"))
  const [entete, donnees] = dataUrl.split(",");
  const type = /data:([^;]+)/.exec(entete)?.[1] ?? "image/jpeg";
  const binaire = atob(donnees);
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return new File([octets], nom, { type });
}
