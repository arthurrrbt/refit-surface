// Photo du visiteur gardée en lieu sûr le temps de l'analyse : en mémoire ET dans la base locale du navigateur
// (IndexedDB). Si la page se recharge entre l'accueil et le simulateur, ou pendant l'analyse (nouvelle version du site,
// iPhone qui libère de la mémoire), la photo est retrouvée et l'analyse reprend une fois, toute seule. La copie ne
// quitte jamais l'appareil ; elle est effacée dès la fin de l'analyse, et toute copie de plus de 10 minutes est
// supprimée à la prochaine visite de l'accueil ou du simulateur.
//
// Chaque dépôt a un identifiant, passé dans l'adresse (/simulateur?photo=…) : la photo n'est rendue qu'une fois par
// page, même si le simulateur s'affiche plusieurs fois (mode strict de React, page gardée en mémoire par Next).

const BASE = "refit-simulateur";
const TABLE = "photo";
const CLE = "accueil";
const DUREE_MAX = 10 * 60 * 1000;
/** La base locale répond en quelques millisecondes ; au-delà (Safari en navigation privée…), on s'en passe. */
const ATTENTE_MAX = 1500;
/** Reprises automatiques après un rechargement : au-delà, la photo fait sans doute planter l'appareil. */
const REPRISES_MAX = 1;

type Copie = { id: string; donnees: ArrayBuffer; nom: string; type: string; quand: number; reprises?: number };

export type Reprise =
  | { etat: "ok"; fichier: File; apresRechargement: boolean }
  | { etat: "deja" } // déjà reprise sur cette page : rien à faire
  | { etat: "finie" } // analyse terminée, copie effacée : vieille adresse (retour arrière), rien à signaler
  | { etat: "perdue" }
  | { etat: "rechargements" }; // la page s'est rechargée plusieurs fois pendant l'analyse de cette photo

let enAttente: { id: string; fichier: File } | null = null;
/** Dépôts déjà repris sur cette page : jamais rendus deux fois. */
const repris = new Set<string>();
/** Dépôts dont l'analyse est finie : leur copie, même écrite en retard, est effacée. */
const oublies = new Set<string>();
/** Reprises faites l'une après l'autre : deux appels simultanés ne peuvent pas rendre la même photo. */
let file: Promise<unknown> = Promise.resolve();

/** Photos dont l'analyse est finie, gardées pour l'onglet (sessionStorage) : une vieille adresse n'est pas une perte. */
const CLE_FINIES = "refit-simulateur-finies";
function noterFinie(id: string) {
  try {
    const l = JSON.parse(sessionStorage.getItem(CLE_FINIES) ?? "[]") as string[];
    sessionStorage.setItem(CLE_FINIES, JSON.stringify([id, ...l.filter((x) => x !== id)].slice(0, 5)));
  } catch {
    // stockage indisponible : un retour arrière tardif affichera seulement le message de photo perdue
  }
}
function estFinie(id: string) {
  try {
    return (JSON.parse(sessionStorage.getItem(CLE_FINIES) ?? "[]") as string[]).includes(id);
  } catch {
    return false;
  }
}

const delai = <T>(promesse: Promise<T>, secours: T): Promise<T> =>
  Promise.race([promesse, new Promise<T>((ok) => setTimeout(() => ok(secours), ATTENTE_MAX))]).catch(() => secours);

function requete<T>(mode: IDBTransactionMode, action: (t: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, ko) => {
    if (typeof indexedDB === "undefined") return ko(new Error("IndexedDB absent"));
    const ouverture = indexedDB.open(BASE, 1);
    ouverture.onupgradeneeded = () => ouverture.result.createObjectStore(TABLE);
    ouverture.onerror = () => ko(ouverture.error);
    ouverture.onsuccess = () => {
      const db = ouverture.result;
      const r = action(db.transaction(TABLE, mode).objectStore(TABLE));
      r.onsuccess = () => {
        ok(r.result);
        db.close();
      };
      r.onerror = () => {
        ko(r.error);
        db.close();
      };
    };
  });
}

const lireCopie = () => delai(requete<Copie | undefined>("readonly", (t) => t.get(CLE)), undefined);
const ecrireCopie = (c: Copie) => delai(requete("readwrite", (t) => t.put(c, CLE)).then(() => undefined), undefined);
const effacerCopie = () => delai(requete("readwrite", (t) => t.delete(CLE)).then(() => undefined), undefined);

/**
 * Dépose la photo et renvoie son identifiant ; à attendre avant de changer de page (copie de secours écrite).
 * `dejaPrise` : la photo est analysée tout de suite sur cette page ; seule la copie de secours sert (rechargement).
 */
export async function deposerPhoto(f: File, dejaPrise = false): Promise<string> {
  const id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  if (dejaPrise) repris.add(id);
  else enAttente = { id, fichier: f };
  // Octets plutôt que l'objet File : Safari a longtemps mal rangé les fichiers dans IndexedDB
  const ecriture = f
    .arrayBuffer()
    .then((donnees) => ecrireCopie({ id, donnees, nom: f.name, type: f.type, quand: Date.now() }))
    // Écriture finie après la fin de l'analyse (base locale lente) : la copie ne sert plus, on l'efface aussitôt
    .then(() => (oublies.has(id) ? effacerCopie() : undefined));
  await delai(ecriture, undefined);
  return id;
}

async function reprendre(id: string, apresPlantage: boolean): Promise<Reprise> {
  if (repris.has(id)) return { etat: "deja" };
  repris.add(id);
  if (enAttente?.id === id) {
    const fichier = enAttente.fichier;
    enAttente = null;
    return { etat: "ok", fichier, apresRechargement: false };
  }
  // Page rechargée : la photo n'est plus en mémoire, on la reprend dans la copie locale
  const copie = await lireCopie();
  if (copie && Date.now() - copie.quand > DUREE_MAX) {
    await effacerCopie(); // copie périmée : jamais gardée plus longtemps
    return { etat: "perdue" };
  }
  if (!copie || copie.id !== id) return estFinie(id) ? { etat: "finie" } : { etat: "perdue" };
  // Seuls les rechargements en plein calcul (plantage probable) comptent ; un rechargement voulu par le visiteur, non
  if (apresPlantage) {
    const reprises = (copie.reprises ?? 0) + 1;
    if (reprises > REPRISES_MAX) {
      await effacerCopie();
      return { etat: "rechargements" };
    }
    await ecrireCopie({ ...copie, reprises });
  }
  return { etat: "ok", fichier: new File([copie.donnees], copie.nom, { type: copie.type }), apresRechargement: true };
}

/** Reprend la photo déposée sous cet identifiant (voir Reprise). `apresPlantage` : page rechargée en plein calcul. */
export function reprendrePhoto(id: string, apresPlantage = false): Promise<Reprise> {
  const r = file.then(() => reprendre(id, apresPlantage));
  file = r.catch(() => ({ etat: "perdue" }) as const);
  return r;
}

/** Analyse finie (réussie ou non) : la copie locale de cette photo est effacée. */
export function oublierPhoto(id: string) {
  oublies.add(id);
  noterFinie(id);
  if (enAttente?.id === id) enAttente = null;
  void lireCopie().then((copie) => (copie?.id === id ? effacerCopie() : undefined));
}

/** Supprime une copie de plus de 10 minutes (visiteur qui n'est jamais arrivé sur le simulateur). */
export function purgerPhotoPerimee() {
  void lireCopie().then((copie) => (copie && Date.now() - copie.quand > DUREE_MAX ? effacerCopie() : undefined));
}
