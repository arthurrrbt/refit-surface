// Photo déposée ailleurs sur le site (bloc simulateur de l'accueil) puis reprise par la page /simulateur.
// Simple variable du navigateur : la navigation interne de Next.js ne recharge pas la page, la photo reste disponible.

let enAttente: File | null = null;

export function deposerPhoto(f: File) {
  enAttente = f;
}

export function reprendrePhoto(): File | null {
  const f = enAttente;
  enAttente = null;
  return f;
}
