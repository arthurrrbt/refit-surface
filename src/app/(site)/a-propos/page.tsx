import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { PageIntro } from "@/components/site/PageIntro";
import { RappelSimulateur } from "@/components/site/RappelSimulateur";
import { CtaBand } from "@/components/site/CtaBand";
import arnaudBiet from "@/assets/media/arnaud-biet.jpg";
import { faqGenerale } from "@/content/apropos";
import { company } from "@/content/company";
import { site } from "@/content/site";
import { univers } from "@/content/univers";
import { ldScript, ORG_ID, WEBSITE_ID } from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "À propos : Arnaud Biet, poseur certifié Cover Styl' à Saint-Malo",
  description:
    "REFIT Surface, c'est Arnaud Biet, poseur certifié Cover Styl' et films Solar Screen à Saint-Malo : rénovation de cuisines, meubles et vitrages sans démolition.",
  alternates: { canonical: "/a-propos" },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "AboutPage",
      "@id": `${site.url}/a-propos#page`,
      url: `${site.url}/a-propos`,
      name: `À propos de ${site.name}`,
      inLanguage: "fr-FR",
      isPartOf: { "@id": WEBSITE_ID },
      about: { "@id": ORG_ID },
      mainEntity: { "@id": `${site.url}/a-propos#arnaud` },
    },
    {
      "@type": "Person",
      "@id": `${site.url}/a-propos#arnaud`,
      name: site.manager,
      jobTitle: "Fondateur et poseur",
      worksFor: { "@id": ORG_ID },
      image: `${site.url}${arnaudBiet.src}`,
      hasCredential: site.certifications.map((name) => ({ "@type": "EducationalOccupationalCredential", name })),
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Accueil", item: `${site.url}/` },
        { "@type": "ListItem", position: 2, name: "À propos", item: `${site.url}/a-propos` },
      ],
    },
    {
      "@type": "FAQPage",
      mainEntity: faqGenerale.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ],
};

export default function AProposPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldScript(jsonLd) }} />
      <PageIntro eyebrow="À propos" title={`${site.name}, un artisan poseur à ${site.city}`}>
        Rénover cuisines, meubles et vitrages sans démolition : c&apos;est le métier d&apos;{site.manager}.
      </PageIntro>

      <section className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-5 text-lg leading-relaxed text-paper/80">
          <h2 className="font-display text-2xl font-medium tracking-tight text-paper sm:text-3xl">Transformer sans remplacer</h2>
          <p>
            {site.name} habille l&apos;existant au lieu de le remplacer : revêtements adhésifs Cover Styl&apos; sur les
            façades de cuisine, plans de travail, portes, meubles et agencements ; films Solar Screen sur les vitrages contre
            la chaleur, l&apos;éblouissement ou le vis-à-vis.
          </p>
          <p>
            {site.manager} est poseur certifié Cover Styl&apos;. Il vient voir vos surfaces, vous conseille sur les
            finitions, établit un devis clair et réalise lui-même la pose. Vous gardez le même interlocuteur du début à la
            fin.
          </p>
          <ul className="grid gap-2 pt-2 text-base sm:grid-cols-2">
            {univers.map((u) => (
              <li key={u.slug}>
                <Link href={`/${u.slug}`} className="text-paper underline decoration-line underline-offset-4 hover:text-accent">
                  {u.name}
                </Link>{" "}
                <span className="text-paper/60">— {u.title}</span>
              </li>
            ))}
          </ul>
        </div>
        <aside className="h-fit rounded-sm border border-line bg-ink-2 p-6">
          <div className="flex items-center gap-4">
            <Image
              src={arnaudBiet}
              alt={`${site.manager}, fondateur et poseur de ${site.name}, en portrait`}
              width={96}
              height={96}
              placeholder="blur"
              className="size-20 rounded-full object-cover ring-2 ring-accent/70 ring-offset-4 ring-offset-ink-2"
            />
            <div>
              <p className="font-display font-medium">{site.manager}</p>
              <p className="text-sm text-stone">Fondateur · poseur</p>
            </div>
          </div>
          <ul className="mt-6 space-y-3 text-sm text-paper/80">
            {site.certifications.map((c) => (
              <li key={c} className="flex items-start gap-2">
                <BadgeCheck className="mt-0.5 size-4 shrink-0 text-accent" strokeWidth={1.5} aria-hidden />
                {c}
              </li>
            ))}
            <li className="flex items-start gap-2">
              <BadgeCheck className="mt-0.5 size-4 shrink-0 text-accent" strokeWidth={1.5} aria-hidden />
              Basé à {site.city}, intervention à {site.areaServed.join(", ")}
            </li>
          </ul>
          <p className="mt-6 border-t border-line pt-4 text-xs leading-relaxed text-paper/55">
            {company.legalForm} · SIRET {company.siret}
          </p>
        </aside>
      </section>

      <section className="border-t border-line bg-ink-2">
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <h2 className="font-display text-2xl font-medium tracking-tight sm:text-3xl">Questions fréquentes</h2>
          <div className="mt-8 divide-y divide-line border-y border-line">
            {faqGenerale.map((f) => (
              <details key={f.q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display font-medium">
                  {f.q}
                  <span className="text-accent transition-transform duration-200 group-open:rotate-45" aria-hidden>
                    +
                  </span>
                </summary>
                <p className="mt-3 leading-relaxed text-paper/70">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <RappelSimulateur />
      <CtaBand />
    </>
  );
}
