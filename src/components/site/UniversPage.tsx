import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Info, MapPin, Plus } from "lucide-react";
import { CtaBand } from "@/components/site/CtaBand";
import Image from "next/image";
import { VideoReel } from "@/components/site/VideoReel";
import { universPhoto, universVideo } from "@/content/media";
import { RappelSimulateur } from "@/components/site/RappelSimulateur";
import { RecentProjects } from "@/components/site/RecentProjects";
import { getPublishedProjects } from "@/lib/gallery";
import { SunToday } from "@/components/site/SunToday";
import { ButtonLink } from "@/components/ui/Button";
import { site } from "@/content/site";
import { areaServedLd, ldScript, ORG_ID } from "@/lib/seo/jsonld";
import { baseOpenGraph } from "@/lib/seo/metadata";
import { getUnivers, univers as allUnivers, type UniversSlug } from "@/content/univers";
import { trajet, villesFor, type Ville } from "@/content/villes";

// Pages locales (ex. /glass/rennes) : titre et description propres à la ville
const LOCAL: Record<UniversSlug, { heading: string; title: string; short: string }> = {
  home: { heading: "Relooking de cuisine et de mobilier sans travaux", title: "Relooking cuisine et meubles", short: "revêtements adhésifs Cover Styl' posés sur vos meubles, sans démolition." },
  glass: { heading: "Film solaire et anti-chaleur pour vitrages", title: "Film solaire et anti-chaleur", short: "films Solar Screen contre la chaleur, l'éblouissement et les regards." },
  pro: { heading: "Rénovation d'hôtels, restaurants et commerces", title: "Rénovation hôtel, restaurant, commerce", short: "mobilier et agencements habillés, sans longue fermeture." },
  boat: { heading: "Rénovation d'intérieurs de bateaux", title: "Rénovation intérieur bateau", short: "carré, cabines et boiseries habillés, à quai ou au sec." },
  van: { heading: "Relooking intérieur de van et camping-car", title: "Relooking van et camping-car", short: "meubles, plan de travail et parois habillés, sans démonter l'aménagement." },
};

/** Questions de la page : en ville, la question du déplacement puis les questions locales ; jamais une réponse qui parle d'une autre ville. */
function faqFor(slug: UniversSlug, ville?: Ville) {
  const base = getUnivers(slug).faq ?? [];
  if (!ville) return base;
  return [
    {
      q: `Intervenez-vous ${ville.in} ?`,
      a: `Oui. Nous venons de Saint-Malo : ${ville.km} km, environ ${trajet(ville)} de route. Nous intervenons aussi dans les communes voisines : ${ville.near.join(", ")}. La visite sert à voir vos surfaces et à vous montrer les finitions sur échantillons, avant un devis détaillé et gratuit.`,
    },
    ...ville.faq,
    ...base.filter((f) => !f.a.includes("Saint-Malo")).slice(0, 4),
  ];
}

/** Largeur minimale (px) pour qu'une photo d'univers reste nette en fond pleine largeur. */
const MIN_BACKGROUND_WIDTH = 1000;

export function universMetadata(slug: UniversSlug, ville?: Ville): Metadata {
  const u = getUnivers(slug);
  const title = ville ? `${LOCAL[slug].title} ${ville.in}` : u.seoTitle;
  const description = ville
    ? `${LOCAL[slug].title} ${ville.in} : ${LOCAL[slug].short} Devis gratuit après visite.`
    : u.seoDescription;
  const path = ville ? `/${u.slug}/${ville.slug}` : `/${u.slug}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { ...baseOpenGraph, title, description, url: path },
  };
}

export function UniversPage({ slug, ville }: { slug: UniversSlug; ville?: Ville }) {
  const u = getUnivers(slug);
  const path = ville ? `/${u.slug}/${ville.slug}` : `/${u.slug}`;
  const faq = faqFor(slug, ville);
  // Saison : en ville, le texte qui cite Saint-Malo n'est pas repris (le titre et les points restent)
  const seasonText = u.season && !(ville && u.season.text.includes("Saint-Malo")) ? u.season.text : null;
  const cities = villesFor(slug).filter((v) => v.slug !== ville?.slug);
  const photo = universPhoto[slug];
  // Une photo trop petite pour un fond pleine largeur serait floue : elle s'affiche alors en carte, à sa taille
  const photoAsBackground = photo ? photo.src.width >= MIN_BACKGROUND_WIDTH : false;
  const video = universVideo[slug];
  // Données structurées : la prestation, son prestataire et sa zone d'intervention ; la FAQ si la page en a une
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Service",
      name: ville ? `${LOCAL[slug].title} ${ville.in}` : `${u.name} — ${u.title}`,
      description: ville ? ville.univers[slug] : u.seoDescription,
      serviceType: u.title,
      provider: { "@id": ORG_ID },
      areaServed: ville ? { "@type": "City", name: ville.name } : areaServedLd,
      url: `${site.url}${path}`,
      ...(photo ? { image: `${site.url}${photo.src.src}` } : {}),
    },
    ...(ville
      ? [
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Accueil", item: `${site.url}/` },
              { "@type": "ListItem", position: 2, name: u.name, item: `${site.url}/${u.slug}` },
              { "@type": "ListItem", position: 3, name: ville.name, item: `${site.url}${path}` },
            ],
          },
        ]
      : []),
    ...(faq.length
      ? [
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faq.map((f) => ({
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
            <p className="eyebrow">{ville ? (
                <>
                  <Link href={`/${u.slug}`} className="hover:text-paper">{u.name}</Link> · {ville.name}
                </>
              ) : u.name}</p>
            <h1 className="mt-4 max-w-3xl font-display text-4xl font-medium tracking-tight text-balance sm:text-6xl">
              {ville ? `${LOCAL[slug].heading} ${ville.in}` : (u.heading ?? u.title)}
            </h1>
            <p className="mt-6 max-w-2xl font-display text-lg text-paper sm:text-xl">{u.pitch}</p>
            {ville ? (
              <>
                <p className="mt-4 max-w-2xl leading-relaxed text-paper/80">{ville.univers[slug]}</p>
                <p className="mt-4 max-w-2xl leading-relaxed text-paper/65">{ville.context}</p>
                <p className="mt-5 flex max-w-2xl items-start gap-2 text-sm text-paper/70">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-accent" strokeWidth={1.5} aria-hidden />
                  <span>
                    Depuis Saint-Malo : {ville.km} km, environ {trajet(ville)} de route · {ville.department}
                  </span>
                </p>
              </>
            ) : (
              <p className="mt-4 max-w-2xl leading-relaxed text-paper/70">{u.intro}</p>
            )}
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
              {seasonText && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-paper/70">{seasonText}</p>}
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
      {(faq.length > 0 || u.related || cities.length > 0) && (
        <section className="border-t border-line">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
            {faq.length > 0 && (
              <>
                <h2 className="font-display text-2xl font-medium tracking-tight sm:text-4xl">Questions fréquentes</h2>
                <div className="mt-8 max-w-3xl border-t border-line">
                  {faq.map((f) => (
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

            {ville && (
              <nav aria-label={`Autres prestations ${ville.in}`} className="mt-14">
                <h2 className="eyebrow">Aussi {ville.in}</h2>
                <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
                  {allUnivers
                    .filter((o) => o.slug !== slug && ville.univers[o.slug])
                    .map((o) => (
                      <li key={o.slug}>
                        <Link
                          href={`/${o.slug}/${ville.slug}`}
                          className="inline-flex items-center gap-2 text-paper/80 underline-offset-4 transition-colors hover:text-accent hover:underline"
                        >
                          {LOCAL[o.slug].title} <ArrowRight className="size-4" strokeWidth={1.5} aria-hidden />
                        </Link>
                      </li>
                    ))}
                </ul>
              </nav>
            )}

            {!ville && u.related && (
              <nav aria-label="Voir aussi" className={faq.length ? "mt-14" : ""}>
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

            {cities.length > 0 && <ZonesNav slug={slug} cities={cities} fromCity={!!ville} />}
          </div>
        </section>
      )}

      <RecentProjects univers={slug} city={ville?.name} />
      <RappelSimulateur />
      <CtaBand />
    </>
  );
}

/** Zones d'intervention : la même prestation dans les autres villes (maillage interne des pages locales). */
function ZonesNav({ slug, cities, fromCity }: { slug: UniversSlug; cities: Ville[]; fromCity: boolean }) {
  const link = "text-paper/80 underline-offset-4 transition-colors hover:text-accent hover:underline";
  return (
    <nav aria-label="Zones d'intervention" className="mt-14">
      <h2 className="eyebrow">{LOCAL[slug].title} : nos zones d&apos;intervention</h2>
      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-3 text-sm">
        {fromCity && (
          <li>
            <Link href={`/${slug}`} className={link}>
              Saint-Malo
            </Link>
          </li>
        )}
        {cities.map((v) => (
          <li key={v.slug}>
            <Link href={`/${slug}/${v.slug}`} className={link}>
              {v.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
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
