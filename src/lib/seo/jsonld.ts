import { hasPhone, phoneE164, site } from "@/content/site";

/**
 * Données structurées partagées (schema.org). L'entreprise est décrite une seule fois, sous un
 * identifiant stable (@id) : les pages de services y renvoient au lieu de la redécrire.
 * Pas d'adresse de rue : l'entreprise intervient chez le client et n'accueille pas de public.
 */
export const ORG_ID = `${site.url}/#entreprise`;
export const WEBSITE_ID = `${site.url}/#site`;

/** Zone d'intervention typée : les villes en City, la Côte d'Émeraude (région touristique) en Place. */
export const areaServedLd = site.areaServed.map((name) => ({
  "@type": name === "Côte d'Émeraude" ? "Place" : "City",
  name,
}));

export function organizationLd() {
  return {
    "@type": "HomeAndConstructionBusiness",
    "@id": ORG_ID,
    name: site.name,
    slogan: site.tagline,
    description: site.description,
    url: `${site.url}/`,
    logo: { "@type": "ImageObject", url: `${site.url}/icons/icon-512.png`, width: 512, height: 512 },
    image: `${site.url}/brand/hero-refit.png`,
    ...(hasPhone ? { telephone: phoneE164 } : {}),
    email: site.email,
    founder: { "@type": "Person", name: site.manager },
    address: {
      "@type": "PostalAddress",
      addressLocality: site.city,
      postalCode: site.postalCode,
      addressRegion: site.region,
      addressCountry: "FR",
    },
    geo: { "@type": "GeoCoordinates", latitude: site.base.lat, longitude: site.base.lon },
    areaServed: areaServedLd,
    knowsAbout: ["Revêtements adhésifs Cover Styl'", "Films pour vitrage Solar Screen", "Rénovation de surfaces sans démolition"],
    hasCredential: site.certifications.map((name) => ({ "@type": "EducationalOccupationalCredential", name })),
    ...(site.social.length ? { sameAs: site.social.map((s) => s.url) } : {}),
  };
}

export function websiteLd() {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: `${site.url}/`,
    name: site.name,
    inLanguage: "fr-FR",
    publisher: { "@id": ORG_ID },
  };
}

/** Sérialise pour une balise <script type="application/ld+json"> (le « < » est neutralisé). */
export function ldScript(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
