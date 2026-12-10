import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { UniversSlug } from "@/content/univers";
import { getPublishedProjects } from "@/lib/gallery";
import { BeforeAfter } from "./BeforeAfter";

/** Dernières réalisations publiées (rien n'est affiché tant qu'il n'y en a pas). */
export async function RecentProjects({ univers, city, limit = 2 }: { univers?: UniversSlug; city?: string; limit?: number }) {
  const all = await getPublishedProjects();
  const same = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" }) === 0;
  // Page locale : les réalisations de la ville en priorité, puis celles de la prestation
  const ofUnivers = univers ? all.filter((p) => p.univers === univers) : all;
  const inCity = city ? ofUnivers.filter((p) => p.city && same(p.city.trim(), city)) : [];
  const projects = [...inCity, ...ofUnivers.filter((p) => !inCity.includes(p))].slice(0, limit);
  if (!projects.length) return null;

  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Avant / après</p>
            <h2 className="mt-3 font-display text-2xl font-medium tracking-tight sm:text-4xl">{city && inCity.length ? `Réalisations à ${city}` : "Réalisations récentes"}</h2>
          </div>
          <Link
            href={univers ? `/realisations?univers=${univers}` : "/realisations"}
            className="inline-flex items-center gap-2 text-sm font-medium text-paper/80 transition-colors hover:text-accent"
          >
            Toutes les réalisations <ArrowRight className="size-4" strokeWidth={1.5} />
          </Link>
        </div>
        <ul className="mt-10 grid gap-6 md:grid-cols-2">
          {projects.map((p) => (
            <li key={p.id} className="overflow-hidden rounded-xl border border-line bg-ink-2">
              <BeforeAfter before={p.before_url} after={p.after_url} alt={p.title} sizes="(min-width: 768px) 50vw, 100vw" />
              <p className="p-4 font-display font-medium">
                {p.title}
                {p.city && <span className="font-normal text-paper/50"> · {p.city}</span>}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
