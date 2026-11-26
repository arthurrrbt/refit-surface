// Informations publiques du site. Source unique des coordonnées : reprises par les mentions
// légales, les CGV, la politique de confidentialité, les devis, les factures et le pied de page.
export const site = {
  name: "REFIT Surface",
  url: "https://www.refitsurface.fr",
  tagline: "Transformer sans remplacer",
  baseline: "Donner une nouvelle vie à l'existant",
  description:
    "Rénovation de surfaces et de vitrages à Saint-Malo : revêtements adhésifs Cover Styl', films solaires Solar Screen. Cuisines, mobilier, hôtels, restaurants et intérieurs de bateaux.",
  manager: "Arnaud Biet",
  // Numéro du gérant. Vide = le téléphone n'est affiché nulle part.
  phone: "06 76 34 16 18",
  // Domaine refitsurface.fr et boîte mail chez IONOS (confirmé par le gérant le 26/11/2026).
  email: "contact@refitsurface.fr",
  city: "Saint-Malo",
  region: "Bretagne",
  postalCode: "35400",
  // Point de départ des trajets et lieu de la météo du site : centre de Saint-Malo (geo.api.gouv.fr).
  // À remplacer par les coordonnées de l'atelier si besoin.
  base: { label: "Saint-Malo", lat: 48.6465, lon: -2.0066 },
  areaServed: ["Saint-Malo", "Dinard", "Cancale", "Dinan", "Rennes", "Côte d'Émeraude"],
  // Certification Cover Styl' confirmée par le gérant le 26/11/2026 : à retirer si elle n'est plus en cours de validité.
  certifications: ["Poseur certifié Cover Styl'", "Films solaires Solar Screen"],
  // Liens simples vers vos réseaux (aucun traceur) : ajoutez-les ici, ex. { label: "Instagram", url: "https://…" }.
  social: [] as { label: string; url: string }[],
  /**
   * Tant que l'entreprise n'est pas immatriculée et les mentions complétées, le site reste
   * hors des moteurs de recherche et des agents IA (robots.txt + balise noindex).
   * Passez à true au lancement.
   */
  launched: false,
};

export const hasPhone = /\d{6,}/.test(site.phone.replace(/\s/g, ""));
/** Téléphone au format international (+33…), pour les liens d'appel et les données structurées. */
export const phoneE164 = hasPhone ? `+33${site.phone.replace(/\s/g, "").slice(1)}` : "";
export const phoneHref = hasPhone ? `tel:${phoneE164}` : "";
