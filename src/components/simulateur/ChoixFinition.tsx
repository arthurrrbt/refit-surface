"use client";

import { Check, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { familles, finitions, getFinition } from "@/content/simulateur/finitions";
import { plusDemandes, titrePlusDemandes } from "@/content/simulateur/plus-demandes";
import { LIBELLES } from "@/lib/simulateur/analyse";
import { finitionsPour, suggerer } from "@/lib/simulateur/suggestions";
import type { Famille, FinitionSimulateur, Piece, StylePhoto, Zone } from "@/lib/simulateur/types";
import { Pastille } from "./Pastille";

type Ton = FinitionSimulateur["ton"];
const TONS: { id: Ton; nom: string }[] = [
  { id: "clair", nom: "Clair" },
  { id: "moyen", nom: "Moyen" },
  { id: "sombre", nom: "Sombre" },
];
const TEMPERATURES = { chaude: "chaud chaleureux", neutre: "neutre", froide: "froid" } as const;
/** Nombre de finitions affichées d'un coup dans le nuancier (« Afficher plus » pour la suite) */
const PAGE = 24;

/** Texte sans accents ni majuscules, pour une recherche tolérante (« chene » trouve « Chêne »). */
const simple = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const nomFamille = Object.fromEntries(familles.map((f) => [f.id, f.nom])) as Record<Famille, string>;
/** Ce dans quoi on cherche : nom, référence REFIT, famille, ton, température. */
const index = new Map(finitions.map((f) => [f.id, simple(`${f.nom} ${f.id} ${nomFamille[f.famille]} ${f.ton} ${TEMPERATURES[f.temperature]}`)]));

/** Choix de la finition d'une surface : suggestions argumentées, valeurs sûres, puis tout le nuancier (recherche et filtres). */
export function ChoixFinition({
  zone,
  style,
  piece,
  choisie,
  onChoisir,
}: {
  zone: Zone;
  style: StylePhoto;
  piece: Piece;
  choisie: string | undefined;
  onChoisir: (id: string | undefined) => void;
}) {
  const [filtre, setFiltre] = useState<Famille | "toutes">("toutes");
  const [ton, setTon] = useState<Ton | null>(null);
  const [recherche, setRecherche] = useState("");
  const [pages, setPages] = useState(1);
  const possibles = useMemo(() => finitionsPour(zone.type), [zone.type]);
  // Tout le nuancier reste accessible : d'abord les finitions conseillées pour cette surface, puis les autres
  // (les films de vitrage sont réservés aux vitrages, et inversement)
  const tout = useMemo(() => {
    const vitrage = zone.type === "vitrage";
    const reste = finitions.filter((f) => (f.famille === "verre") === vitrage && !possibles.includes(f));
    return [...possibles, ...reste];
  }, [zone.type, possibles]);
  const suggestions = useMemo(() => suggerer(zone, style, piece, 4), [zone, style, piece]);
  const sures = useMemo(() => plusDemandes.map(getFinition).filter((f) => f && possibles.includes(f)), [possibles]);
  const famillesPossibles = familles.filter((fa) => tout.some((f) => f.famille === fa.id));
  const mots = simple(recherche).split(/\s+/).filter(Boolean);
  const nuancier = tout.filter(
    (f) => (filtre === "toutes" || f.famille === filtre) && (!ton || f.ton === ton) && mots.every((m) => index.get(f.id)!.includes(m)),
  );
  const visibles = nuancier.slice(0, pages * PAGE);
  const filtres = filtre !== "toutes" || ton !== null || mots.length > 0;
  const effacer = () => {
    setFiltre("toutes");
    setTon(null);
    setRecherche("");
    setPages(1);
  };

  const tuile = (id: string, nom: string, sous?: string) => {
    const actif = choisie === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onChoisir(actif ? undefined : id)}
        aria-pressed={actif}
        className={`group relative flex flex-col items-start gap-2 rounded-md border p-2 text-left transition-[border-color,background-color,transform] duration-150 active:scale-[0.97] ${
          actif ? "border-accent bg-accent/10" : "border-line bg-ink-2 hover:border-paper/40"
        }`}
      >
        <Pastille id={id} taille={null} className="aspect-square w-full" />
        {actif && (
          <span className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-ink shadow">
            <Check className="h-4 w-4" aria-hidden />
          </span>
        )}
        <span className="text-xs font-semibold leading-tight">{nom}</span>
        {sous && <span className="-mt-1.5 text-[11px] text-paper/45">{sous}</span>}
      </button>
    );
  };

  return (
    <div className="space-y-8">
      <section>
        <h3 className="font-display text-base font-semibold">Nos suggestions pour {LIBELLES[zone.type].toLowerCase()}</h3>
        <ul className="mt-4 space-y-2">
          {suggestions.map(({ finition: f, raison }) => {
            const actif = choisie === f.id;
            return (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => onChoisir(actif ? undefined : f.id)}
                  aria-pressed={actif}
                  className={`flex w-full items-center gap-4 rounded-md border p-3 text-left transition-colors duration-150 ${
                    actif ? "border-accent bg-accent/10" : "border-line bg-ink-2 hover:border-paper/40"
                  }`}
                >
                  <Pastille id={f.id} taille={52} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{f.nom}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-paper/60">{raison}</span>
                  </span>
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${actif ? "border-accent bg-accent text-ink" : "border-line"}`}
                    aria-hidden
                  >
                    {actif && <Check className="h-4 w-4" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {sures.length > 0 && (
        <section>
          <h3 className="font-display text-base font-semibold">{titrePlusDemandes}</h3>
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6">
            {sures.map((f) => f && tuile(f.id, f.nom))}
          </div>
        </section>
      )}

      <section>
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-display text-base font-semibold">Tout le nuancier</h3>
          <p className="text-xs tabular-nums text-paper/55" aria-live="polite">
            {nuancier.length} finition{nuancier.length > 1 ? "s" : ""}
          </p>
        </div>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-paper/45" aria-hidden />
          <input
            type="search"
            value={recherche}
            onChange={(e) => {
              setRecherche(e.target.value);
              setPages(1);
            }}
            placeholder="Chercher : chêne, marbre, vert, noir mat…"
            aria-label="Chercher une finition par nom, matière, teinte ou référence"
            enterKeyHint="search"
            autoComplete="off"
            className="min-h-11 w-full rounded-md border border-line bg-ink-2 pl-9 pr-10 text-sm placeholder:text-paper/40 focus:border-accent focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {recherche && (
            <button
              type="button"
              onClick={() => {
                setRecherche("");
                setPages(1);
              }}
              aria-label="Effacer la recherche"
              className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-paper/60 hover:text-paper"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filtrer par famille de matière">
          {[{ id: "toutes" as const, nom: "Toutes" }, ...famillesPossibles].map((fa) => (
            <button
              key={fa.id}
              type="button"
              onClick={() => {
                setFiltre(fa.id);
                setPages(1);
              }}
              aria-pressed={filtre === fa.id}
              className={`min-h-9 rounded-full border px-3.5 text-xs font-semibold transition-colors duration-150 ${
                filtre === fa.id ? "border-accent bg-accent text-ink" : "border-line text-paper/75 hover:border-paper/40 hover:text-paper"
              }`}
            >
              {fa.nom}
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Filtrer par teinte">
          <span className="text-xs text-paper/50">Teinte</span>
          {TONS.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => {
                setTon(ton === x.id ? null : x.id);
                setPages(1);
              }}
              aria-pressed={ton === x.id}
              className={`min-h-9 rounded-full border px-3.5 text-xs font-semibold transition-colors duration-150 ${
                ton === x.id ? "border-accent bg-accent text-ink" : "border-line text-paper/75 hover:border-paper/40 hover:text-paper"
              }`}
            >
              {x.nom}
            </button>
          ))}
          {filtres && (
            <button type="button" onClick={effacer} className="min-h-9 px-2 text-xs text-paper/60 underline underline-offset-2 hover:text-paper">
              Tout afficher
            </button>
          )}
        </div>
        {nuancier.length === 0 ? (
          <p className="mt-5 rounded-md border border-line bg-ink-2 p-4 text-sm text-paper/70">
            Aucune finition ne correspond.{" "}
            <button type="button" onClick={effacer} className="font-semibold text-accent hover:text-paper">
              Revoir tout le nuancier
            </button>
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-3 xl:grid-cols-4">{visibles.map((f) => tuile(f.id, f.nom, f.id))}</div>
        )}
        {nuancier.length > visibles.length && (
          <button
            type="button"
            onClick={() => setPages((n) => n + 1)}
            className="mt-4 flex min-h-11 w-full items-center justify-center rounded-md border border-line text-xs font-semibold uppercase tracking-[0.14em] text-paper/80 transition-colors duration-150 hover:border-paper/40 hover:text-paper"
          >
            Afficher plus ({nuancier.length - visibles.length} autres)
          </button>
        )}
        <p className="mt-4 text-xs leading-relaxed text-paper/45">
          Rendus de matière dessinés pour la simulation : la référence exacte se choisit sur échantillon, avec Arnaud, lors du rendez-vous.
        </p>
      </section>
    </div>
  );
}
