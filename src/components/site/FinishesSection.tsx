"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowRight, CalendarCheck, ChevronDown, X } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { finishGroups, type Finish } from "@/content/finishes";

/**
 * « Les finitions » : les familles Cover Styl' (surfaces) puis Solar Screen (vitrages), l'une sous l'autre.
 * Un clic sur une tuile déplie, sous la famille, la fiche de la finition avec la demande de rendez-vous
 * (la finition est reprise dans le message du rendez-vous).
 */
export function FinishesSection() {
  return (
    <section id="finitions" className="scroll-mt-20 border-t border-line">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
        <div data-reveal>
          <p className="eyebrow">Les finitions</p>
          <h2 className="mt-3 max-w-3xl font-display text-2xl font-medium tracking-tight sm:text-4xl">
            Des centaines de teintes, choisies avec vous sur échantillons
          </h2>
        </div>

        <div className="mt-14 space-y-20">
          {finishGroups.map((group) => (
            <FinishGroup key={group.key} group={group} />
          ))}
        </div>

        <p className="mt-12 text-xs text-paper/45">
          Visuels : Cover Styl&apos; et Solar Screen. Nombre de références des gammes fabricants.
        </p>
      </div>
    </section>
  );
}

function FinishGroup({ group }: { group: (typeof finishGroups)[number] }) {
  const [open, setOpen] = useState<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const item = open === null ? null : group.items[open];

  const toggle = (i: number) => {
    const next = open === i ? null : i;
    setOpen(next);
    // La fiche s'ouvre sous la famille : on l'amène à l'écran en douceur (attente du dépliage)
    if (next !== null) {
      setTimeout(() => {
        const el = panel.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (r.top > 80 && r.bottom < innerHeight) return;
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 380);
    }
  };

  return (
    <div>
      <div data-reveal className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-b border-line pb-6">
        <div className="max-w-2xl">
          <p className="text-sm text-stone">{group.brand}</p>
          <h3 className="mt-1 font-display text-xl font-medium sm:text-2xl">{group.title}</h3>
          <p className="mt-2 leading-relaxed text-paper/65">{group.text}</p>
        </div>
        <Link
          href={group.link.href}
          className="inline-flex items-center gap-2 text-sm font-medium text-paper/80 transition-colors hover:text-accent"
        >
          {group.link.label} <ArrowRight className="size-4" strokeWidth={1.5} />
        </Link>
      </div>

      <ul
        data-reveal
        className={`mt-8 grid grid-cols-2 gap-x-4 gap-y-8 ${group.key === "cover-styl" ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}
      >
        {group.items.map((it, i) => (
          // Solar Screen : la première famille (Argent) occupe deux colonnes, pour 2 rangées pleines de 4
          <li key={it.name} className={group.key === "solar-screen" && i === 0 ? "col-span-2" : undefined}>
            <FinishTile item={it} wide={group.key === "solar-screen" && i === 0} active={open === i} onClick={() => toggle(i)} />
          </li>
        ))}
      </ul>

      {/* Fiche de la finition : se déplie sous la famille */}
      <div
        ref={panel}
        className={`grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${item ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
      >
        <div className="overflow-hidden">
          {item && (
            <div
              key={item.name}
              className="mt-8 grid animate-[finish-in_.5s_ease-out] gap-6 rounded-2xl border border-line bg-ink-2 p-4 sm:p-6 md:grid-cols-[1.4fr_1fr]"
            >
              <div className="relative aspect-[16/9] overflow-hidden rounded-xl">
                <Image src={item.src} alt={item.alt} fill sizes="(min-width: 768px) 640px, 100vw" className="object-cover" />
              </div>
              <div className="relative flex flex-col justify-center">
                <button
                  type="button"
                  onClick={() => setOpen(null)}
                  aria-label="Fermer la fiche"
                  className="absolute -top-1 right-0 rounded-md p-2 text-stone transition-colors hover:text-paper"
                >
                  <X className="size-5" strokeWidth={1.5} />
                </button>
                <p className="text-sm text-stone">{group.brand}</p>
                <p className="mt-1 font-display text-3xl font-medium tracking-tight">{item.name}</p>
                <p className="mt-3 leading-relaxed text-paper/70">{item.text}</p>
                {item.count != null && (
                  <p className="mt-3 font-display text-sm">
                    <span className="text-accent">{item.count}</span> références chez {group.brand}
                  </p>
                )}
                <p className="mt-4 text-sm leading-relaxed text-paper/60">
                  Nous apportons les échantillons lors de la visite : vous choisissez la teinte sur place, dans votre lumière.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <ButtonLink
                    href={`/rendez-vous?univers=${item.href.slice(1)}&finition=${encodeURIComponent(item.name)}`}
                    size="sm"
                  >
                    <CalendarCheck className="size-4" /> Demander un rendez-vous
                  </ButtonLink>
                  <ButtonLink href={item.href} size="sm" variant="outline">
                    En savoir plus
                  </ButtonLink>
                </div>
                <p className="mt-5 text-xs text-paper/45">Visuel {group.brand}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FinishTile({ item, wide, active, onClick }: { item: Finish; wide: boolean; active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-expanded={active} className="group block w-full text-left">
      {/* Tuile large (2 colonnes + l'espace de 1rem entre elles) à la même hauteur qu'une tuile 4/3 :
          hauteur = 3/4 × (largeur − 1rem) / 2 = 37,5 % de la largeur − 0,375rem (padding-top en % = % de la largeur) */}
      <div
        className={`relative overflow-hidden rounded-xl bg-ink-2 ring-2 ring-offset-2 ring-offset-ink transition-[box-shadow] ${active ? "ring-accent" : "ring-transparent"} ${wide ? "h-0 pt-[calc(37.5%-0.375rem)]" : "aspect-[4/3]"}`}
      >
        <Image
          src={item.src}
          alt={item.alt}
          fill
          sizes={wide ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 20vw, 50vw"}
          placeholder="blur"
          className="object-cover transition-[scale] duration-700 group-hover:scale-105"
        />
      </div>
      <p className="mt-3 flex items-center justify-between gap-2 font-display font-medium leading-snug">
        {item.name}
        <ChevronDown
          className={`size-4 shrink-0 text-stone transition-transform ${active ? "rotate-180 text-accent" : ""}`}
          aria-hidden
        />
      </p>
      <p className="mt-1 text-sm leading-snug text-paper/65">{item.text}</p>
      {item.count != null && <p className="mt-1 text-xs text-stone">{item.count} références</p>}
    </button>
  );
}
