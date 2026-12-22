// Sélection mise en avant dans le simulateur : liste à tenir à jour par le gérant (identifiants du nuancier, dans l'ordre).
//
// Au 20/12/2026, les devis enregistrés (3, tous pour des films de vitrage) ne permettent pas encore de déduire
// les finitions les plus posées. Le titre affiché reste donc prudent (« Les valeurs sûres ») : quand la liste
// reflètera les vrais chantiers, on pourra le remplacer par « Les plus demandés ».
// Identifiants disponibles : voir src/content/simulateur/finitions.ts (BO-01, UN-05, MA-01…).
export const titrePlusDemandes = "Les valeurs sûres";
export const plusDemandes: string[] = ["BO-02", "UN-05", "MA-01", "UN-06", "BO-01", "BE-01"];
