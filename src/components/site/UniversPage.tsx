import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Info, Plus } from "lucide-react";
import { CtaBand } from "@/components/site/CtaBand";
import Image from "next/image";
import { VideoReel } from "@/components/site/VideoReel";
import { universPhoto, universVideo } from "@/content/media";
import { RecentProjects } from "@/components/site/RecentProjects";
import { getPublishedProjects } from "@/lib/gallery";
import { SunToday } from "@/components/site/SunToday";
import { ButtonLink } from "@/components/ui/Button";
import { site } from "@/content/site";
import { areaServedLd, ldScript, ORG_ID } from "@/lib/seo/jsonld";
import { baseOpenGraph } from "@/lib/seo/metadata";
import { getUnivers, type UniversSlug } from "@/content/univers";

/** Largeur minimale (px) pour qu'une photo d'univers reste nette en fond pleine largeur. */
const MIN_BACKGROUND_WIDTH = 1000;

export function universMetadata(slug: UniversSlug): Metadata {
  const u = getUnivers(slug);
  return {
    title: u.seoTitle,
    description: u.seoDescription,
    alternates: { canonical: `/${u.slug}` },
    openGraph: { ...baseOpenGraph, title: u.seoTitle, description: u.seoDescription, url: `/${u.slug}` },
  };
}

export function UniversPage({ slug }: { slug: UniversSlug }) {
  const u = getUnivers(slug);
  const photo = universPhoto[slug];
  // Une photo trop petite pour un fond pleine largeur serait floue : elle s'affiche alors en carte, à sa taille
  const photoAsBackground = photo ? photo.src.width >= MIN_BACKGROUND_WIDTH : false;
  const video = universVideo[slug];
  // Données structurées : la prestation, son prestataire et sa zone d'intervention ; la FAQ si la page en a une
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Service",
      name: `${u.name} — ${u.title}`,
      description: u.seoDescription,
      serviceType: u.title,
      provider: { "@id": ORG_ID },
      areaServed: areaServedLd,
      url: `${site.url}/${u.slug}`,
      ...(photo ? { image: `${site.url}${photo.src.src}` } : {}),
    },
    ...(u.faq?.length
      ? [
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: u.faq.map((f) => ({
              "@type": "Question",
              name: f.q,
              acceptedAnswer: { "@type": "Answer", text: f.a },
            })),
          },
        ]
      : []),
  ];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldScript(jsonLd) }} />
      <section className="relative overflow-hidden border-b border-line">
        {photo && photoAsBackground && (
          <>
            <Image src={photo.src} alt={photo.alt} fill priority sizes="100vw" placeholder="blur" className="object-cover" />
            {/* Voile neutre : uni sur mobile (le texte couvre toute la largeur), en dégradé ailleurs pour montrer la photo à droite */}
            <div className="absolute inset-0 bg-ink/80 sm:bg-transparent sm:bg-linear-to-r sm:from-ink/95 sm:via-ink/70 sm:to-ink/10" />
            {photo.credit && (
              <p className="absolute right-4 bottom-3 rounded-sm bg-ink/70 px-2 py-1 text-xs text-paper/70 sm:right-6">{photo.credit}</p>
            )}
          </>
        )}
        <div
          className={`relative mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 ${photo && !photoAsBackground ? "grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]" : ""}`}
        >
          <div>
            <p className="eyebrow">{u.name}</p>
            <h1 className="mt-4 max-w-3xl font-display text-4xl font-medium tracking-tight text-balance sm:text-6xl">
              {u.heading ?? u.title}
            </h1>
            <p className="mt-6 max-w-2xl font-display text-lg text-paper sm:text-xl">{u.pitch}</p>
            <p className="mt-4 max-w-2xl leading-relaxed text-paper/70">{u.intro}</p>
            <p className="mt-4 text-sm text-paper/55">Pour : {u.forWho}</p>
            <div className="mt-10 flex flex-wrap gap-3">
              <ButtonLink href={`/rendez-vous?univers=${u.slug}`}>Prendre rendez-vous</ButtonLink>
              <RealisationsLink slug={u.slug} name={u.name} />
            </div>
          </div>
          {/* Photo petite : en carte à droite (nette), plutôt qu'en fond étiré */}
          {photo && !photoAsBackground && (
            <figure className="w-full max-w-xl">
              <div className="relative aspect-[3/2] overflow-hidden rounded-xl">
                <Image src={photo.src} alt={photo.alt} fill priority sizes="(min-width: 1024px) 30rem, (min-width: 576px) 36rem, 100vw" placeholder="blur" className="object-cover" />
              </div>
              {photo.credit && <figcaption className="mt-2 text-xs text-paper/60">{photo.credit}</figcaption>}
            </figure>
          )}
        </div>
      </section>

      <section className={`mx-auto max-w-7xl px-4 py-24 sm:px-6 ${video ? "grid items-start gap-16 lg:grid-cols-[1fr_20rem]" : ""}`}>
        <div>
          {u.definition && (
            <div className="mb-16 max-w-3xl">
              <h2 className="font-display text-2xl font-medium tracking-tight sm:text-3xl">{u.definition.q}</h2>
              <p className="mt-4 text-lg leading-relaxed text-paper/75">{u.definition.a}</p>
            </div>
          )}
          <h2 className="eyebrow">Prestations</h2>
          {/* Liste à filets : autant de lignes que de prestations, sans case vide */}
          <ul className="mt-6 border-t border-line">
            {u.services.map((s) => (
              <li key={s.title} className="grid gap-1 border-b border-line py-5 sm:grid-cols-[14rem_1fr] sm:gap-8">
                <h3 className="font-display text-lg font-medium">{s.title}</h3>
                <p className="leading-relaxed text-paper/65">{s.text}</p>
              </li>
            ))}
          </ul>

          <ul className="mt-12 grid gap-6 sm:grid-cols-3">
            {u.benefits.map((b) => (
              <li key={b} className="flex items-start gap-3 text-paper/85">
                <Check className="mt-0.5 size-5 shrink-0 text-stone" strokeWidth={1.5} aria-hidden />
                {b}
              </li>
            ))}
          </ul>

          {u.note && (
            <p className="mt-10 flex max-w-3xl items-start gap-3 text-sm leading-relaxed text-paper/60">
              <Info className="mt-0.5 size-4 shrink-0 text-stone" strokeWidth={1.5} aria-hidden />
              {u.note}
            </p>
          )}

          {u.economy && (
            <div className="mt-16">
              <h2 className="font-display text-2xl font-medium tracking-tight">Pourquoi c&apos;est économique</h2>
              <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {u.economy.map((e) => (
                  <li key={e} className="rounded-xl border border-line bg-ink-2 p-5 leading-relaxed text-paper/80">
                    {e}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {slug === "glass" && <SunToday />}
        </div>
        {video && <VideoReel video={video} className="mx-auto w-full max-w-xs lg:sticky lg:top-24" />}
      </section>

      {/* Le bon moment : on rénove quand le client n'a pas besoin de son bateau, de son établissement ou de son van */}
      {u.season && (
        <section className="border-t border-line bg-ink-2">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_24rem] lg:items-center lg:gap-16">
            <div>
              <p className="eyebrow">Le bon moment</p>
              <h2 className="mt-3 font-display text-2xl font-medium tracking-tight text-balance sm:text-4xl">{u.season.title}</h2>
              <p className="mt-5 max-w-2xl text-lg leading-relaxed text-paper/70">{u.season.text}</p>
            </div>
            <ul className="space-y-4">
              {u.season.points.map((pt) => (
                <li key={pt} className="flex items-start gap-3 border-b border-line pb-4 text-paper/85 last:border-0 last:pb-0">
                  <Check className="mt-0.5 size-5 shrink-0 text-accent" strokeWidth={1.5} aria-hidden />
                  {pt}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Questions fréquentes : <details> natif, lisible sans JavaScript ; reprises en données structurées FAQPage */}
      {(u.faq || u.related) && (
        <section className="border-t border-line">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
            {u.faq && (
              <>
                <h2 className="font-display text-2xl font-medium tracking-tight sm:text-4xl">Questions fréquentes</h2>
                <div className="mt-8 max-w-3xl border-t border-line">
                  {u.faq.map((f) => (
                    <details key={f.q} className="group border-b border-line">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 font-display text-lg font-medium [&::-webkit-details-marker]:hidden">
                        {f.q}
                        <Plus className="size-5 shrink-0 text-stone transition-transform group-open:rotate-45" strokeWidth={1.5} aria-hidden />
                      </summary>
                      <p className="-mt-1 pb-6 leading-relaxed text-paper/70">{f.a}</p>
                    </details>
                  ))}
                </div>
              </>
            )}

            {u.related && (
              <nav aria-label="Voir aussi" className={u.faq ? "mt-14" : ""}>
                <h2 className="eyebrow">Voir aussi</h2>
                <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
                  {u.related.map((r) => (
                    <li key={r.slug}>
                      <Link
                        href={`/${r.slug}`}
                        className="inline-flex items-center gap-2 text-paper/80 underline-offset-4 transition-colors hover:text-accent hover:underline"
                      >
                        {r.text} <ArrowRight className="size-4" strokeWidth={1.5} aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
          </div>
        </section>
      )}

      <RecentProjects univers={slug} />
      <CtaBand />
    </>
  );
}

/** Lien vers les réalisations de l'univers, affiché seulement s'il y en a (pas de lien vers une galerie vide). */
async function RealisationsLink({ slug, name }: { slug: UniversSlug; name: string }) {
  const projects = await getPublishedProjects();
  if (!projects.some((p) => p.univers === slug)) return null;
  return (
    <ButtonLink href={`/realisations?univers=${slug}`} variant="outline">
      Réalisations {name}
    </ButtonLink>
  );
}
