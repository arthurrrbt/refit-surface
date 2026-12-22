import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Simulateur } from "@/components/simulateur/Simulateur";
import { site } from "@/content/site";
import { ldScript, ORG_ID } from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "Simulateur de rénovation : visualisez votre cuisine rénovée",
  description:
    "Prenez une photo de votre cuisine, de vos placards ou d'un mur et essayez bois, marbre, béton ou unis dessus avant les travaux. Gratuit, sans inscription.",
  alternates: { canonical: "/simulateur" },
};

const webAppLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: `Simulateur ${site.name}`,
  url: `${site.url}/simulateur`,
  applicationCategory: "DesignApplication",
  operatingSystem: "Tous navigateurs récents",
  isAccessibleForFree: true,
  inLanguage: "fr-FR",
  description: "Visualisez votre cuisine, vos placards ou vos murs avec un nouveau revêtement adhésif avant la pose.",
  offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
  provider: { "@id": ORG_ID },
};

export default function SimulateurPage() {
  if (!site.simulateur) notFound(); // version « sans simulateur » (voir site.simulateur)
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldScript(webAppLd) }} />
      <section className="border-b border-line">
        <div className="mx-auto max-w-7xl px-4 pb-8 pt-10 sm:px-6 sm:pt-14">
          <p className="eyebrow">Simulateur</p>
          <h1 className="mt-3 max-w-3xl font-display text-3xl font-semibold sm:text-4xl">Visualisez votre pièce rénovée, avant les travaux</h1>
          <p className="mt-4 max-w-2xl leading-relaxed text-paper/70">
            Une photo suffit : choisissez la surface à changer, essayez les finitions, comparez. Gratuit, sans inscription ; la photo
            sert seulement à repérer les surfaces, puis elle est effacée.
          </p>
        </div>
      </section>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <Simulateur />
      </div>
    </>
  );
}
