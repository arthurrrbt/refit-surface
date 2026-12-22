import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Clock3, FileCheck, Layers, Sailboat } from "lucide-react";
import { SimulateurAccueil } from "@/components/simulateur/SimulateurAccueil";
import { FinishesSection } from "@/components/site/FinishesSection";
import { RecentProjects } from "@/components/site/RecentProjects";
import { CtaBand } from "@/components/site/CtaBand";
import { VideoCarousel } from "@/components/site/VideoCarousel";
import { WhyRefitSection } from "@/components/site/WhyRefitSection";
import { ZonesSection } from "@/components/site/ZonesSection";
import { ButtonLink } from "@/components/ui/Button";
import { heroExample, saintMalo, universCardPhoto, videoCarousel } from "@/content/media";
import { site } from "@/content/site";
import arnaudBiet from "@/assets/media/arnaud-biet.jpg";
import { ldScript, organizationLd, websiteLd } from "@/lib/seo/jsonld";
import { baseOpenGraph } from "@/lib/seo/metadata";
import { univers, type UniversSlug } from "@/content/univers";

// Chaque domaine présenté par la question que se pose le client
const problems: Record<UniversSlug, string> = {
  home: "Cuisine ou meubles datés ?",
  glass: "Trop de chaleur ou de vis-à-vis ?",
  pro: "Un établissement à rafraîchir ?",
  boat: "Carré ou cabines à rénover ?",
  van: "Un aménagement de van à moderniser ?",
};

/** Photo de la carte, ou un visuel neutre si un univers n'a pas encore de photo. */
function UniversVisual({ slug }: { slug: UniversSlug }) {
  const photo = universCardPhoto[slug];
  if (!photo) {
    return (
      <div className="flex size-full items-center justify-center bg-linear-to-b from-ink-3 to-ink-2" aria-hidden>
        <Sailboat className="size-1/2 max-h-12 text-stone" strokeWidth={1.5} />
      </div>
    );
  }
  return (
    <Image
      src={photo.src}
      alt={photo.alt}
      fill
      sizes="64px"
      placeholder="blur"
      className="object-cover"
    />
  );
}

// Les trois arguments lus en un coup d'œil sous le titre (chiffres : données publiées par Cover Styl')
const arguments_ = [
  { icone: Clock3, titre: "Sans démolition", texte: "On habille l'existant, en quelques jours." },
  site.simulateur
    ? { icone: Layers, titre: "150 finitions à essayer", texte: "Bois, marbre, béton, unis, métal, dans le simulateur." }
    : { icone: Layers, titre: "Bois, marbre, béton, métal", texte: "Des finitions pour chaque style, choisies sur échantillon." },
  { icone: FileCheck, titre: "Devis gratuit", texte: "Après une visite et un métrage chez vous." },
];

const steps = [
  { title: "Votre rendez-vous", text: "Choisissez en ligne un créneau de visite, ou appelez-nous." },
  { title: "Visite et métrage", text: "Nous venons sur place, validons les surfaces et choisissons les finitions avec vous." },
  { title: "Devis détaillé", text: "Un devis clair, signé en ligne, avec une date de pose." },
  { title: "Pose", text: "Une intervention propre et rapide. Vos surfaces sont transformées, sans démolition." },
];

const description =
  `Cuisines, meubles et vitrages rénovés sans travaux à Saint-Malo : revêtements Cover Styl', films Solar Screen, ${site.simulateur ? "simulateur gratuit et " : ""}devis gratuit.`;

export const metadata: Metadata = {
  description,
  alternates: { canonical: "/" },
  openGraph: { ...baseOpenGraph, description, url: "/" },
};

// L'entreprise et le site, décrits une fois (identifiants @id repris par les pages de services)
const jsonLd = { "@context": "https://schema.org", "@graph": [organizationLd(), websiteLd()] };

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: ldScript(jsonLd) }}
      />

      {/* Ouverture : ce que l'on fait, dit en une phrase, sur fond de Saint-Malo vu du ciel */}
      <section className="relative isolate overflow-hidden">
        <Image
          src={saintMalo}
          alt=""
          fill
          priority
          sizes="100vw"
          placeholder="blur"
          className="-z-10 object-cover object-[55%_center]"
        />
        {/* Voiles neutres : texte lisible à gauche, la ville en grand à droite, fondu vers la section suivante */}
        <div className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-r from-ink/90 via-ink/50 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-32 bg-linear-to-t from-ink to-transparent" />
        {/* Téléphone : titre, photo de pose, puis texte. Ordinateur : texte à gauche, photo à droite. */}
        <div className="relative mx-auto grid min-h-[calc(100svh-5rem)] w-full max-w-7xl content-center gap-x-12 px-4 py-8 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_auto] xl:grid-cols-[minmax(0,1fr)_25rem]">
          <div className="max-w-2xl lg:col-start-1 lg:row-start-1 lg:self-end">
            <p className="hero-rise kicker">Saint-Malo · Côte d&apos;Émeraude</p>
            <h1 className="hero-rise mt-4 font-display text-4xl font-medium leading-[1.05] tracking-tight text-balance [--rise-delay:60ms] sm:text-6xl">
              Vos surfaces transformées, sans rien remplacer
            </h1>
            <p className="hero-rise mt-4 max-w-xl text-base leading-relaxed text-paper/75 [--rise-delay:100ms] sm:mt-6 sm:text-lg">
              Cuisines, meubles et vitrages rénovés en quelques jours, à Saint-Malo et sur la Côte d&apos;Émeraude.
            </p>
          </div>

          {site.simulateur ? (
            /* Le simulateur dès l'ouverture : le client voit tout de suite ce que deviendrait SA pièce */
            <div className="hero-rise mt-6 w-full max-w-md [--rise-delay:120ms] sm:mt-10 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:max-w-none lg:self-center">
              <SimulateurAccueil priorite />
            </div>
          ) : (
            /* Sans simulateur : le geste de pose, pour voir immédiatement ce qu'est un revêtement adhésif */
            <figure className="hero-rise mt-8 w-full max-w-md overflow-hidden rounded-xl bg-ink [--rise-delay:100ms] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:max-w-none lg:self-center">
              <div className="relative aspect-[4/3] lg:aspect-[4/5]">
                <Image
                  src={heroExample.src}
                  alt={heroExample.alt}
                  fill
                  priority
                  sizes="(min-width: 1280px) 25rem, (min-width: 1024px) 22rem, (min-width: 448px) 28rem, 100vw"
                  placeholder="blur"
                  className="object-cover object-[50%_55%]"
                />
              </div>
              <figcaption className="px-4 py-4">
                <p className="text-xs text-stone">{heroExample.label}</p>
                <p className="mt-1 text-sm leading-snug text-paper/80">{heroExample.description}</p>
              </figcaption>
            </figure>
          )}

          <div className="hero-rise max-w-2xl [--rise-delay:140ms] lg:col-start-1 lg:row-start-2 lg:self-start">
            <ul className="mt-8 grid gap-3 sm:grid-cols-3 sm:gap-4">
              {arguments_.map(({ icone: Icone, titre, texte }) => (
                <li key={titre} className="flex items-start gap-3 sm:flex-col sm:gap-2">
                  <Icone className="mt-0.5 size-5 shrink-0 text-accent sm:mt-0" strokeWidth={1.5} aria-hidden />
                  <span>
                    <span className="block font-display text-sm font-semibold">{titre}</span>
                    <span className="block text-sm text-paper/65">{texte}</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/rendez-vous">Prendre rendez-vous</ButtonLink>
              {site.simulateur ? (
                <ButtonLink href="/simulateur" variant="outline">
                  Essayer le simulateur
                </ButtonLink>
              ) : (
                <ButtonLink href="#en-video" variant="outline">
                  Voir la pose en vidéo
                </ButtonLink>
              )}
            </div>
            {/* Preuves réelles uniquement : certification, marques posées, artisan identifié */}
            <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-paper/70">
              {site.certifications.map((c) => (
                <span key={c} className="inline-flex items-center gap-1.5">
                  <BadgeCheck className="size-4 text-accent" strokeWidth={1.5} aria-hidden />
                  {c}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <BadgeCheck className="size-4 text-accent" strokeWidth={1.5} aria-hidden />
                Artisan à Saint-Malo : {site.manager}
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* Les 5 prestations : une ligne par univers, la photo de l'univers apparaît au survol */}
      <section id="prestations" className="scroll-mt-20 border-t border-line bg-ink-2">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
          <div data-reveal>
            <p className="eyebrow">Nos solutions</p>
            <h2 className="mt-3 font-display text-2xl font-medium tracking-tight sm:text-4xl">
              Quelle surface voulez-vous transformer&nbsp;?
            </h2>
          </div>
          <ul className="mt-12 border-t border-line">
            {univers.map((u, k) => {
              const photo = universCardPhoto[u.slug];
              return (
                <li
                  key={u.slug}
                  data-reveal
                  style={{ transitionDelay: `${k * 70}ms` }}
                  className="group relative overflow-hidden border-b border-line"
                >
                  {photo && (
                    <>
                      <Image
                        src={photo.src}
                        alt=""
                        fill
                        sizes="(min-width: 1280px) 1280px, 100vw"
                        className="object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                      />
                      <div className="absolute inset-0 bg-ink/0 transition-colors duration-500 group-hover:bg-ink/70" />
                    </>
                  )}
                  <Link
                    href={`/${u.slug}`}
                    className="relative grid grid-cols-[auto_1fr_auto] items-center gap-4 py-6 sm:grid-cols-[3rem_5rem_1fr_14rem_auto] sm:gap-6"
                  >
                    <span className="hidden font-display text-sm tabular-nums text-stone sm:block">0{k + 1}</span>
                    <span className="relative size-14 overflow-hidden rounded-lg sm:size-16">
                      <UniversVisual slug={u.slug} />
                    </span>
                    <span>
                      <span className="block font-display text-lg font-medium">{problems[u.slug]}</span>
                      <span className="mt-1 block text-sm text-paper/65">
                        {u.name} · {u.pitch}
                      </span>
                    </span>
                    <span className="hidden text-sm text-paper/75 sm:block">{u.title}</span>
                    <span className="flex size-10 items-center justify-center rounded-md border border-line transition-colors group-hover:border-accent group-hover:bg-accent group-hover:text-ink">
                      <ArrowUpRight className="size-4" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Les finitions Cover Styl' et Solar Screen */}
      <FinishesSection />

      {/* La pose en vidéo */}
      <section id="en-video" className="scroll-mt-24 border-t border-line bg-ink-2">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
          <div data-reveal>
            <p className="eyebrow">En vidéo</p>
            <h2 className="mt-3 font-display text-2xl font-medium tracking-tight sm:text-4xl">
              Une pose propre, sans démolition
            </h2>
            <p className="mt-4 max-w-2xl text-paper/65">
              Cuisines, vitrages, murs, mobilier : les étapes de la pose, en accéléré.
            </p>
          </div>
          <div data-reveal className="mt-6">
            <VideoCarousel items={videoCarousel} />
          </div>
        </div>
      </section>

      <RecentProjects />

      {/* Pourquoi rénover plutôt que remplacer : chiffres clés et comparaison face à face */}
      <WhyRefitSection />

      {/* Qui pose : une entreprise individuelle, un interlocuteur identifié (signal de confiance n°1) */}
      <section className="border-t border-line bg-ink-2">
        <div data-reveal className="mx-auto grid max-w-7xl gap-10 px-4 py-24 sm:px-6 lg:grid-cols-[1fr_22rem] lg:items-center lg:gap-16">
          <div>
            <p className="eyebrow">Qui pose&nbsp;?</p>
            <h2 className="mt-3 font-display text-2xl font-medium tracking-tight text-balance sm:text-4xl">
              Un artisan qui s&apos;engage sur chaque chantier
            </h2>
            <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">
              {/* Le visage de l'entreprise : une personne identifiée rassure plus qu'un logo */}
              <figure className="flex shrink-0 items-center gap-4 sm:flex-col sm:items-center sm:gap-3">
                <Image
                  src={arnaudBiet}
                  alt={`${site.manager}, fondateur de ${site.name}`}
                  width={128}
                  height={128}
                  placeholder="blur"
                  className="size-24 rounded-full object-cover ring-2 ring-accent/70 ring-offset-4 ring-offset-ink-2 sm:size-32"
                />
                <figcaption className="sm:text-center">
                  <span className="block font-display font-medium">{site.manager}</span>
                  <span className="block text-sm text-stone">Fondateur · poseur</span>
                </figcaption>
              </figure>
              <p className="max-w-2xl text-lg leading-relaxed text-paper/75">
                {site.name}, c&apos;est {site.manager}, poseur certifié Cover Styl&apos; installé à {site.city}. Il vous
                conseille sur les finitions, établit un devis clair et réalise lui-même une pose soignée et propre, sans
                démolition. Vous gardez le même interlocuteur du début à la fin.
              </p>
            </div>
          </div>
          <ul className="space-y-4">
            {site.certifications.map((c) => (
              <li key={c} className="flex items-start gap-3 border-b border-line pb-4 text-paper/85 last:border-0 last:pb-0">
                <BadgeCheck className="mt-0.5 size-5 shrink-0 text-accent" strokeWidth={1.5} aria-hidden />
                {c}
              </li>
            ))}
            <li className="flex items-start gap-3 text-paper/85">
              <BadgeCheck className="mt-0.5 size-5 shrink-0 text-accent" strokeWidth={1.5} aria-hidden />
              Intervention sur la Côte d&apos;Émeraude et jusqu&apos;à Rennes, Saint-Brieuc et Granville
            </li>
          </ul>
        </div>
      </section>

      {/* Méthode */}
      <section className="border-t border-line">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
          <div data-reveal>
            <p className="eyebrow">Comment ça se passe</p>
          <h2 className="mt-3 font-display text-2xl font-medium tracking-tight sm:text-4xl">De la demande à la pose</h2>
          </div>
          <ol className="mt-12 grid gap-8 md:grid-cols-4">
            {steps.map((s, i) => (
              <li key={s.title} data-reveal style={{ transitionDelay: `${i * 90}ms` }} className="border-t border-line pt-6">
                <span className="font-display text-sm font-medium tabular-nums text-stone">0{i + 1}</span>
                <p className="mt-3 font-display text-lg font-medium">{s.title}</p>
                <p className="mt-2 text-sm leading-relaxed text-paper/65">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Zones d'intervention : les villes et leurs pages locales */}
      <ZonesSection />

      <CtaBand />
    </>
  );
}
