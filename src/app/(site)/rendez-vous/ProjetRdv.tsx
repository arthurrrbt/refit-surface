"use client";

// Étape « Votre projet » de la prise de rendez-vous :
// - question d'entrée : tester le simulateur d'abord (il ramène ici avec le projet, sans rien ressaisir) ou non ;
// - projet venu du simulateur : photo d'origine, simulation et finitions (surface + référence), modifiables ;
// - sans simulateur : photos facultatives et finitions envisagées choisies dans le même nuancier.

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { ImagePlus, Loader2, Plus, Sparkles, Trash2, X } from "lucide-react";
import { familles, finitions as catalogue } from "@/content/simulateur/finitions";
import { MAX_FINITIONS_RDV, MAX_PHOTOS_RDV } from "@/lib/booking/projet";
import { preparePhoto } from "@/lib/devis/photos";
import { LIBELLES } from "@/lib/simulateur/libelles";
import type { ProjetSimulateur, SurfaceType } from "@/lib/simulateur/types";

export type PhotoClient = { id: string; file: File; apercu: string };
export type FinitionChoisie = { surface: SurfaceType; finitionId: string };

export type EtatProjet =
  | { mode: "question" }
  | { mode: "simulateur"; projet: ProjetSimulateur }
  | { mode: "manuel"; photos: PhotoClient[]; finitions: FinitionChoisie[] };

const SURFACES_PROPOSEES: SurfaceType[] = ["facades", "plan-de-travail", "credence", "murs", "portes", "ilot", "etageres", "mobilier", "vitrage", "autre"];

const champ =
  "block w-full rounded-sm border border-line bg-ink px-3 py-2.5 text-sm text-paper focus:border-accent focus:outline-none";

export function ProjetRdv({ etat, onChange }: { etat: EtatProjet; onChange: (e: EtatProjet) => void }) {
  if (etat.mode === "question") {
    return (
      <div className="rounded-sm border border-line bg-ink-2 p-5 sm:p-6">
        <p className="flex items-center gap-2 font-display font-semibold">
          <Sparkles className="size-4 text-accent" aria-hidden /> Voulez-vous d&apos;abord tester le simulateur ?
        </p>
        <p className="mt-2 text-sm leading-relaxed text-paper/65">
          Prenez une photo de votre pièce et visualisez-la avec une nouvelle finition en quelques secondes. Le simulateur vous
          ramène ensuite ici avec votre projet : rien à ressaisir.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/simulateur"
            className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-accent px-5 py-3 font-display text-xs font-semibold uppercase tracking-[0.16em] text-ink transition-colors hover:bg-paper"
          >
            Oui, tester le simulateur
          </Link>
          <button
            type="button"
            onClick={() => onChange({ mode: "manuel", photos: [], finitions: [] })}
            className="inline-flex min-h-11 items-center rounded-sm border border-paper/25 px-5 py-3 font-display text-xs font-semibold uppercase tracking-[0.16em] transition-colors hover:border-paper/60"
          >
            Non, continuer
          </button>
        </div>
      </div>
    );
  }

  if (etat.mode === "simulateur") {
    const p = etat.projet;
    return (
      <div className="rounded-sm border border-accent/40 bg-ink-2 p-5 sm:p-6">
        <p className="font-display font-semibold">Votre projet préparé avec le simulateur</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {[
            { src: p.photoOriginale, titre: "Avant" },
            { src: p.photoSimulee, titre: "Simulation" },
          ].map((im) => (
            <figure key={im.titre} className="min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element -- image locale (data:) produite par le simulateur */}
              <img src={im.src} alt={`${im.titre} : votre pièce`} className="aspect-[4/3] w-full rounded-sm object-cover" />
              <figcaption className="mt-1.5 text-xs uppercase tracking-[0.14em] text-paper/55">{im.titre}</figcaption>
            </figure>
          ))}
        </div>
        <ul className="mt-4 divide-y divide-line text-sm">
          {p.choix.map((c, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2">
              <span className="text-paper/65">{c.libelle}</span>
              <span className="text-right">
                <span className="font-semibold">{c.finitionNom}</span>
                <span className="block text-xs text-paper/50">{c.reference}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-paper/55">Les deux photos et ces finitions seront transmises avec votre demande.</p>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <Link href="/simulateur" className="underline underline-offset-4 hover:text-accent">
            Refaire une simulation
          </Link>
          <button type="button" onClick={() => onChange({ mode: "manuel", photos: [], finitions: [] })} className="text-paper/60 underline underline-offset-4 hover:text-accent">
            Retirer ce projet
          </button>
        </div>
      </div>
    );
  }

  return <ProjetManuel etat={etat} onChange={onChange} />;
}

function ProjetManuel({ etat, onChange }: { etat: Extract<EtatProjet, { mode: "manuel" }>; onChange: (e: EtatProjet) => void }) {
  const entree = useRef<HTMLInputElement>(null);
  const [traitement, setTraitement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const idBase = useId();

  const ajouterPhotos = async (liste: FileList | null) => {
    if (!liste?.length) return;
    setErreur(null);
    const place = MAX_PHOTOS_RDV - etat.photos.length;
    if (place <= 0) return setErreur(`${MAX_PHOTOS_RDV} photos maximum.`);
    setTraitement(true);
    const ajout: PhotoClient[] = [];
    for (const f of Array.from(liste).slice(0, place)) {
      try {
        const file = await preparePhoto(f);
        ajout.push({ id: `${Date.now()}-${ajout.length}-${f.name}`, file, apercu: URL.createObjectURL(file) });
      } catch (e) {
        setErreur(e instanceof Error ? e.message : "Photo illisible.");
      }
    }
    setTraitement(false);
    onChange({ ...etat, photos: [...etat.photos, ...ajout] });
    if (entree.current) entree.current.value = "";
  };

  const retirerPhoto = (id: string) => {
    const p = etat.photos.find((x) => x.id === id);
    if (p) URL.revokeObjectURL(p.apercu);
    onChange({ ...etat, photos: etat.photos.filter((x) => x.id !== id) });
  };

  const majFinition = (i: number, maj: Partial<FinitionChoisie>) =>
    onChange({ ...etat, finitions: etat.finitions.map((f, k) => (k === i ? { ...f, ...maj } : f)) });

  return (
    <div className="space-y-6 rounded-sm border border-line bg-ink-2 p-5 sm:p-6">
      <div>
        <p className="font-display font-semibold">Photos de vos surfaces <span className="font-normal text-paper/50">(facultatif)</span></p>
        <p className="mt-1 text-sm text-paper/60">Elles permettent à Arnaud de préparer les bons échantillons avant de venir.</p>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {etat.photos.map((p, i) => (
            <div key={p.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:) */}
              <img src={p.apercu} alt={`Votre photo ${i + 1}`} className="aspect-square w-full rounded-sm object-cover" />
              <button
                type="button"
                onClick={() => retirerPhoto(p.id)}
                aria-label={`Retirer la photo ${i + 1}`}
                className="absolute right-1 top-1 flex size-8 items-center justify-center rounded-full bg-ink/85 text-paper hover:text-accent"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          ))}
          {etat.photos.length < MAX_PHOTOS_RDV && (
            <button
              type="button"
              onClick={() => entree.current?.click()}
              disabled={traitement}
              className="flex aspect-square flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-paper/25 text-xs text-paper/60 transition-colors hover:border-accent hover:text-accent"
            >
              {traitement ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ImagePlus className="size-5" aria-hidden />}
              {traitement ? "Préparation…" : "Ajouter"}
            </button>
          )}
        </div>
        <input ref={entree} type="file" accept="image/*,.heic,.heif" multiple className="sr-only" tabIndex={-1} onChange={(e) => ajouterPhotos(e.target.files)} />
        {erreur && <p role="alert" className="mt-2 text-sm text-red-300">{erreur}</p>}
      </div>

      <div>
        <p className="font-display font-semibold">Finitions envisagées <span className="font-normal text-paper/50">(facultatif)</span></p>
        <p className="mt-1 text-sm text-paper/60">Indiquez la surface et la finition qui vous plaît : vous la verrez en échantillon lors de la visite.</p>
        <ul className="mt-3 space-y-2">
          {etat.finitions.map((f, i) => (
            <li key={i} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
              <label className="sr-only" htmlFor={`${idBase}-s${i}`}>Surface {i + 1}</label>
              <select id={`${idBase}-s${i}`} value={f.surface} onChange={(e) => majFinition(i, { surface: e.target.value as SurfaceType })} className={champ}>
                {SURFACES_PROPOSEES.map((s) => (
                  <option key={s} value={s}>{LIBELLES[s]}</option>
                ))}
              </select>
              <label className="sr-only" htmlFor={`${idBase}-f${i}`}>Finition {i + 1}</label>
              <select id={`${idBase}-f${i}`} value={f.finitionId} onChange={(e) => majFinition(i, { finitionId: e.target.value })} className={champ}>
                {familles.map((fam) => (
                  <optgroup key={fam.id} label={fam.nom}>
                    {catalogue
                      .filter((x) => x.famille === fam.id)
                      .map((x) => (
                        <option key={x.id} value={x.id}>{x.nom} ({x.id})</option>
                      ))}
                  </optgroup>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onChange({ ...etat, finitions: etat.finitions.filter((_, k) => k !== i) })}
                aria-label={`Retirer la finition ${i + 1}`}
                className="flex min-h-11 items-center justify-center rounded-sm border border-line px-3 text-paper/60 hover:border-red-300/60 hover:text-red-300"
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        {etat.finitions.length < MAX_FINITIONS_RDV && (
          <button
            type="button"
            onClick={() => onChange({ ...etat, finitions: [...etat.finitions, { surface: "facades", finitionId: catalogue[0].id }] })}
            className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm text-accent hover:text-paper"
          >
            <Plus className="size-4" aria-hidden /> Ajouter une finition
          </button>
        )}
      </div>

      <p className="border-t border-line pt-4 text-sm text-paper/60">
        Envie de voir le résultat avant ?{" "}
        <Link href="/simulateur" className="text-paper underline underline-offset-4 hover:text-accent">
          Tester le simulateur
        </Link>
      </p>
    </div>
  );
}
