// Photo déposée ailleurs sur le site (bloc simulateur de l'accueil) puis reprise par la page /simulateur.
// Gardée en mémoire (navigation interne de Next.js, sans rechargement) ET copiée dans la base locale du navigateur
// (IndexedDB) : si la page se recharge entre-temps (nouvelle version du site, iPhone qui libère de la mémoire après
// l'appareil photo), la photo n'est pas perdue. La copie ne quitte jamais l'appareil, elle est effacée dès sa
// reprise et ignorée au-delà de 10 minutes.

const BASE = "refit-simulateur";
const TABLE = "photo";
const CLE = "accueil";
const DUREE_MAX = 10 * 60 * 1000;
/** La base locale répond en quelques millisecondes ; au-delà (Safari en navigation privée…), on s'en passe. */
const ATTENTE_MAX = 1500;

type Copie = { donnees: ArrayBuffer; nom: string; type: string; quand: number };

let enAttente: File | null = null;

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

/** Dépose la photo ; à attendre avant de changer de page (la copie de secours est alors écrite). */
export async function deposerPhoto(f: File): Promise<void> {
  enAttente = f;
  // Octets plutôt que l'objet File : Safari a longtemps mal rangé les fichiers dans IndexedDB
  const copie = f.arrayBuffer().then((donnees) => requete("readwrite", (t) => t.put({ donnees, nom: f.name, type: f.type, quand: Date.now() } satisfies Copie, CLE)));
  await delai(copie.then(() => undefined), undefined);
}

/** Reprend la photo déposée (une seule fois), ou null. */
export async function reprendrePhoto(): Promise<File | null> {
  const enMemoire = enAttente;
  enAttente = null;
  const copie = await delai(requete<Copie | undefined>("readonly", (t) => t.get(CLE)), undefined);
  if (copie) void delai(requete("readwrite", (t) => t.delete(CLE)), undefined);
  if (enMemoire) return enMemoire;
  if (!copie || Date.now() - copie.quand > DUREE_MAX) return null;
  return new File([copie.donnees], copie.nom, { type: copie.type });
}
