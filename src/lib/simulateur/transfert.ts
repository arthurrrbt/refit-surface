// Photo déposée ailleurs sur le site (bloc simulateur de l'accueil) puis reprise par la page /simulateur.
// Gardée en mémoire (navigation interne de Next.js, sans rechargement) ET copiée dans la base locale du navigateur
// (IndexedDB) : si la page se recharge entre-temps (nouvelle version du site, iPhone qui libère de la mémoire après
// l'appareil photo), la photo n'est pas perdue. La copie ne quitte jamais l'appareil ; elle est effacée dès sa
// reprise, et toute copie de plus de 10 minutes est supprimée à la prochaine visite de l'accueil ou du simulateur.
//
// Chaque dépôt a un identifiant, passé dans l'adresse (/simulateur?photo=…) : la photo n'est rendue qu'une fois,
// même si la page du simulateur s'affiche plusieurs fois (mode strict de React, page gardée en mémoire par Next).

const BASE = "refit-simulateur";
const TABLE = "photo";
const CLE = "accueil";
const DUREE_MAX = 10 * 60 * 1000;
/** La base locale répond en quelques millisecondes ; au-delà (Safari en navigation privée…), on s'en passe. */
const ATTENTE_MAX = 1500;

type Copie = { id: string; donnees: ArrayBuffer; nom: string; type: string; quand: number };

let enAttente: { id: string; fichier: File } | null = null;
/** Dépôts déjà repris sur cette page : jamais rendus deux fois, jamais signalés comme perdus. */
const repris = new Set<string>();
/** Reprises faites l'une après l'autre : deux appels simultanés ne peuvent pas rendre la même photo. */
let file: Promise<unknown> = Promise.resolve();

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
const effacerCopie = () => delai(requete("readwrite", (t) => t.delete(CLE)).then(() => undefined), undefined);

/** Dépose la photo et renvoie son identifiant ; à attendre avant de changer de page (copie de secours écrite). */
export async function deposerPhoto(f: File): Promise<string> {
  const id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  enAttente = { id, fichier: f };
  // Octets plutôt que l'objet File : Safari a longtemps mal rangé les fichiers dans IndexedDB
  const ecriture = f
    .arrayBuffer()
    .then((donnees) => requete("readwrite", (t) => t.put({ id, donnees, nom: f.name, type: f.type, quand: Date.now() } satisfies Copie, CLE)))
    // Écriture finie après la reprise (base locale lente) : la copie ne sert plus, on l'efface aussitôt
    .then(() => (repris.has(id) ? effacerCopie() : undefined));
  await delai(ecriture.then(() => undefined), undefined);
  return id;
}

async function reprendre(id: string): Promise<File | "deja" | null> {
  if (repris.has(id)) return "deja";
  repris.add(id);
  const enMemoire = enAttente?.id === id ? enAttente.fichier : null;
  if (enAttente?.id === id) enAttente = null;
  const copie = await lireCopie();
  if (copie && (copie.id === id || Date.now() - copie.quand > DUREE_MAX)) await effacerCopie();
  if (enMemoire) return enMemoire;
  if (!copie || copie.id !== id || Date.now() - copie.quand > DUREE_MAX) return null;
  return new File([copie.donnees], copie.nom, { type: copie.type });
}

/**
 * Reprend la photo déposée sous cet identifiant : le fichier (une seule fois), « deja » s'il a déjà été repris
 * sur cette page (rien à faire), ou null s'il est perdu.
 */
export function reprendrePhoto(id: string): Promise<File | "deja" | null> {
  const r = file.then(() => reprendre(id));
  file = r.catch(() => null);
  return r;
}

/** Supprime une copie de plus de 10 minutes (visiteur qui n'est jamais arrivé sur le simulateur). */
export function purgerPhotoPerimee() {
  void lireCopie().then((copie) => (copie && Date.now() - copie.quand > DUREE_MAX ? effacerCopie() : undefined));
}
