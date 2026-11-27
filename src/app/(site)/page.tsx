import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Sailboat } from "lucide-react";
import { FinishesSection } from "@/components/site/FinishesSection";
import { RecentProjects } from "@/components/site/RecentProjects";
import { CtaBand } from "@/components/site/CtaBand";
import { VideoCarousel } from "@/components/site/VideoCarousel";
import { WhyRefitSection } from "@/components/site/WhyRefitSection";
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
        <Sailboat className="size-12 text-stone" strokeWidth={1.5} />
      </div>
    );
  }
  return (
    <Image
      src={photo.src}
      alt={photo.alt}
      fill
      sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
      placeholder="blur"
      className="object-cover"
    />
  );
}

const steps = [
  { title: "Votre rendez-vous", text: "Choisissez en ligne un créneau de visite, ou appelez-nous." },
  { title: "Visite et métrage", text: "Nous venons sur place, validons les surfaces et choisissons les finitions avec vous." },
  { title: "Devis détaillé", text: "Un devis clair, signé en ligne, avec une date de pose." },
  { title: "Pose", text: "Une intervention propre et rapide. Vos surfaces sont transformées, sans démolition." },
];

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { ...baseOpenGraph, url: "/" },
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
        <div className="relative mx-auto grid min-h-[calc(100svh-5rem)] w-full max-w-7xl content-center gap-x-12 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_auto] xl:grid-cols-[minmax(0,1fr)_25rem]">
          <div className="max-w-2xl lg:col-start-1 lg:row-start-1 lg:self-end">
            <p className="hero-rise kicker">Saint-Malo · Côte d&apos;Émeraude</p>
            <h1 className="hero-rise mt-6 font-display text-4xl font-medium leading-[1.05] tracking-tight text-balance [--rise-delay:60ms] sm:text-6xl">
              Vos surfaces transformées, sans rien remplacer
            </h1>
          </div>

          {/* Le geste de pose : le client voit immédiatement ce qu'est un revêtement adhésif */}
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

          <div className="hero-rise max-w-2xl [--rise-delay:140ms] lg:col-start-1 lg:row-start-2 lg:self-start">
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-paper/75">
              Nous habillons vos cuisines, meubles et agencements de revêtements adhésifs Cover Styl&apos;, et vos
              vitrages de films Solar Screen. L&apos;aspect du neuf, sans démolition, posé en quelques jours.
            </p>
            <div className="mt-10 flex flex-wrap gap-3">
              <ButtonLink href="/rendez-vous">Prendre rendez-vous</ButtonLink>
              <ButtonLink href="#en-video" variant="outline">
                Voir la pose en vidéo
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>

      {/* Les 4 domaines, en photos, formulés comme le problème du client */}
      <section className="border-t border-line bg-ink-2">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
          <p className="eyebrow">Nos solutions</p>
          <h2 className="mt-3 font-display text-2xl font-medium tracking-tight sm:text-4xl">
            Quelle surface voulez-vous transformer&nbsp;?
          </h2>
          {/* 5 cartes : 2 colonnes sur tablette (la dernière en pleine largeur), une seule ligne sur ordinateur */}
          <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:gap-3">
            {univers.map((u) => (
              <li key={u.slug} className="group/card sm:last:col-span-2 lg:last:col-span-1">
                <Link
                  href={`/${u.slug}`}
                  className="group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-ink transition-colors hover:border-paper/30"
                >
                  <div className="relative aspect-[4/3] overflow-hidden sm:max-lg:group-last/card:aspect-[2/1]">
                    <UniversVisual slug={u.slug} />
                  </div>
                  <div className="flex flex-1 flex-col p-6 lg:p-5">
                    <p className="text-sm text-stone">{u.title}</p>
                    <p className="mt-2 font-display text-lg font-medium leading-snug">{problems[u.slug]}</p>
                    <p className="mt-3 flex-1 text-sm leading-relaxed text-paper/65">{u.pitch}</p>
                    <span className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-paper/80 transition-colors group-hover:text-accent">
                      Découvrir {u.name} <ArrowRight className="size-4" strokeWidth={1.5} />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Les finitions Cover Styl' et Solar Screen */}
      <FinishesSection />

      {/* La pose en vidéo */}
      <section id="en-video" className="scroll-mt-24 border-t border-line bg-ink-2">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
          <p className="eyebrow">En vidéo</p>
          <h2 className="mt-3 font-display text-2xl font-medium tracking-tight sm:text-4xl">
            Une pose propre, sans démolition
          </h2>
          <p className="mt-4 max-w-2xl text-paper/65">
            Cuisines, vitrages, murs, mobilier : les étapes de la pose, en accéléré.
          </p>
          <div className="mt-6">
            <VideoCarousel items={videoCarousel} />
          </div>
        </div>
      </section>

      <RecentProjects />

      {/* Pourquoi rénover plutôt que remplacer : chiffres clés et comparaison face à face */}
      <WhyRefitSection />

      {/* Qui pose : une entreprise individuelle, un interlocuteur identifié (signal de confiance n°1) */}
      <section className="border-t border-line bg-ink-2">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-24 sm:px-6 lg:grid-cols-[1fr_22rem] lg:items-center lg:gap-16">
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
              Intervention sur la Côte d&apos;Émeraude et jusqu&apos;à Rennes
            </li>
          </ul>
        </div>
      </section>

      {/* Méthode */}
      <section className="border-t border-line">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
          <p className="eyebrow">Comment ça se passe</p>
          <h2 className="mt-3 font-display text-2xl font-medium tracking-tight sm:text-4xl">De la demande à la pose</h2>
          <ol className="mt-12 grid gap-8 md:grid-cols-4">
            {steps.map((s, i) => (
              <li key={s.title} className="border-t border-line pt-6">
                <span className="font-display text-sm font-medium tabular-nums text-stone">0{i + 1}</span>
                <p className="mt-3 font-display text-lg font-medium">{s.title}</p>
                <p className="mt-2 text-sm leading-relaxed text-paper/65">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <CtaBand />
    </>
  );
}
