"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { LIBELLES } from "@/lib/simulateur/analyse";
import type { CarteParcelles, Point, Zone } from "@/lib/simulateur/types";
import { appartenance } from "@/lib/simulateur/zones";
import { Pastille } from "./Pastille";

export type ModeRetouche = "selection" | "ajouter" | "retirer";
export type ActionPoint = "nouvelle" | "ajouter" | "retirer";

/**
 * Photo et surfaces repérées : chaque surface est colorée et cliquable.
 * - Détourage précis disponible : un toucher détoure l'élément touché (nouvelle surface, ajout ou retrait d'une partie).
 * - Sinon : retouche au doigt, par morceaux calés sur les bords réels de la photo.
 * - Lecture seule (étape des finitions) : on choisit seulement la surface à habiller.
 */
export function CarteSurfaces({
  photo,
  largeur,
  hauteur,
  carte,
  zones,
  zoneActive,
  mode,
  precis = false,
  occupe = false,
  lectureSeule = false,
  choix,
  onChoisir,
  onRetoucher,
  onBaguette,
  onFinRetouche,
  onPoint,
}: {
  photo: string;
  largeur: number;
  hauteur: number;
  carte: CarteParcelles;
  zones: Zone[];
  zoneActive: string | null;
  mode: ModeRetouche;
  /** Détourage précis prêt pour cette photo */
  precis?: boolean;
  /** Détourage en cours (petit indicateur) */
  occupe?: boolean;
  lectureSeule?: boolean;
  /** Finition choisie par surface (pastille sur l'étiquette) */
  choix?: Record<string, string>;
  onChoisir: (id: string) => void;
  onRetoucher?: (parcelle: number, mode: "ajouter" | "retirer") => void;
  /** Toucher simple sans détourage précis : toute la zone de même couleur autour du doigt (nouvelle surface, ou ajout) */
  onBaguette?: (parcelle: number, nouvelle: boolean) => void;
  onFinRetouche?: () => void;
  /** Toucher avec détourage précis, en coordonnées relatives à la photo */
  onPoint?: (point: Point, action: ActionPoint) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const appui = useRef(false);
  const derniere = useRef(-1);
  const pinceau = !precis && !lectureSeule && mode !== "selection";

  // Surface qui couvre chaque point de la carte (les contours détourés passent devant, comme au rendu)
  const appart = useMemo(() => appartenance(carte, zones), [carte, zones]);

  // Point le plus « intérieur » de chaque surface (le plus loin de ses bords), pour y poser son étiquette :
  // le centre de gravité tomberait parfois hors de la surface (façades hautes + basses → milieu = plan de travail).
  const centres = useMemo(() => {
    const { largeur: w, hauteur: h } = carte;
    const d = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x, k = appart[i];
        if (k < 0 || x === 0 || y === 0) { d[i] = 0; continue; }
        d[i] = Math.min(appart[i - 1] === k ? d[i - 1] + 3 : 0, appart[i - w] === k ? d[i - w] + 3 : 0, appart[i - w - 1] === k ? d[i - w - 1] + 4 : 0, x < w - 1 && appart[i - w + 1] === k ? d[i - w + 1] + 4 : 0);
      }
    }
    const meilleur = zones.map(() => ({ x: 0, y: 0, d: -1 }));
    for (let y = h - 1; y >= 0; y--) {
      for (let x = w - 1; x >= 0; x--) {
        const i = y * w + x, k = appart[i];
        if (k < 0) continue;
        if (x === w - 1 || y === h - 1) d[i] = 0;
        else d[i] = Math.min(d[i], appart[i + 1] === k ? d[i + 1] + 3 : 0, appart[i + w] === k ? d[i + w] + 3 : 0, appart[i + w + 1] === k ? d[i + w + 1] + 4 : 0, x > 0 && appart[i + w - 1] === k ? d[i + w - 1] + 4 : 0);
        if (d[i] > meilleur[k].d) meilleur[k] = { x, y, d: d[i] };
      }
    }
    return meilleur.map((m) => (m.d >= 0 ? { x: (m.x + 0.5) / w, y: (m.y + 0.5) / h } : null));
  }, [carte, zones, appart]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const { largeur: w, hauteur: h } = carte;
    el.width = w;
    el.height = h;
    const c = el.getContext("2d")!;
    const img = c.createImageData(w, h);
    const d = img.data;
    const active = zones.findIndex((z) => z.id === zoneActive);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const k = appart[i];
        if (k < 0) continue;
        const bord =
          (x > 0 && appart[i - 1] !== k) || (x < w - 1 && appart[i + 1] !== k) || (y > 0 && appart[i - w] !== k) || (y < h - 1 && appart[i + w] !== k);
        const o = i * 4;
        if (k === active) {
          d[o] = 0; d[o + 1] = 180; d[o + 2] = 239; d[o + 3] = bord ? 255 : 105;
        } else {
          d[o] = 255; d[o + 1] = 255; d[o + 2] = 255; d[o + 3] = bord ? 190 : lectureSeule ? 18 : 34;
        }
      }
    }
    c.putImageData(img, 0, 0);
  }, [carte, zones, zoneActive, appart, lectureSeule]);

  const sous = (e: React.PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const rx = (e.clientX - r.left) / r.width, ry = (e.clientY - r.top) / r.height;
    const x = Math.floor(rx * carte.largeur), y = Math.floor(ry * carte.hauteur);
    if (x < 0 || y < 0 || x >= carte.largeur || y >= carte.hauteur) return null;
    const i = y * carte.largeur + x;
    return { point: { x: rx, y: ry }, parcelle: carte.etiquettes[i], zone: appart[i] };
  };

  const agir = (e: React.PointerEvent, premier: boolean) => {
    const s = sous(e);
    if (!s) return;
    if (lectureSeule) {
      if (premier && s.zone >= 0) onChoisir(zones[s.zone].id);
      return;
    }
    if (precis) {
      if (!premier) return; // détourage : des touchers, pas de tracé
      if (mode === "selection") {
        if (s.zone >= 0) onChoisir(zones[s.zone].id);
        else onPoint?.(s.point, "nouvelle");
      } else onPoint?.(s.point, mode);
      return;
    }
    if (s.parcelle === derniere.current) return;
    derniere.current = s.parcelle;
    if (mode === "selection") {
      if (s.zone >= 0) onChoisir(zones[s.zone].id);
      else onBaguette?.(s.parcelle, true); // surface non repérée : on la crée d'un toucher
    } else if (mode === "ajouter" && premier) onBaguette?.(s.parcelle, false);
    else onRetoucher?.(s.parcelle, mode);
  };

  const active = zones.find((z) => z.id === zoneActive);
  const consigne = lectureSeule
    ? null
    : precis
      ? mode === "ajouter"
        ? "Touchez une partie oubliée pour l'ajouter à la surface"
        : mode === "retirer"
          ? "Touchez ce qui ne doit pas être habillé pour le retirer"
          : null
      : mode === "ajouter"
        ? "Touchez ou glissez sur la photo pour ajouter à la surface"
        : mode === "retirer"
          ? "Touchez ou glissez sur la photo pour retirer de la surface"
          : null;

  return (
    <div className="relative overflow-hidden rounded-md bg-ink-2" style={{ aspectRatio: `${largeur} / ${hauteur}` }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- photo du visiteur, lue dans le navigateur */}
      <img src={photo} alt="Votre photo" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
      <canvas
        ref={canvas}
        aria-hidden
        // Retouche au doigt : le doigt dessine (pas de défilement) ; sinon la page défile normalement
        className={`absolute inset-0 h-full w-full ${pinceau ? "touch-none cursor-crosshair" : mode === "selection" || lectureSeule ? "cursor-pointer" : "cursor-crosshair"}`}
        onPointerDown={(e) => {
          appui.current = true;
          derniere.current = -1;
          if (pinceau) (e.target as HTMLElement).setPointerCapture(e.pointerId);
          agir(e, true);
        }}
        onPointerMove={(e) => appui.current && pinceau && agir(e, false)}
        onPointerCancel={() => (appui.current = false)}
        onPointerUp={() => {
          appui.current = false;
          if (pinceau) onFinRetouche?.();
        }}
      />
      {/* Éléments touchés de la surface active (vert : ajouté, rouge : retiré) */}
      {!lectureSeule &&
        active?.detoure?.pieces.map((p, i) => (
          <span
            key={i}
            aria-hidden
            className={`pointer-events-none absolute flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[11px] font-bold leading-none text-ink ring-2 ring-ink/70 ${
              p.retire ? "bg-red-300" : "bg-emerald-300"
            }`}
            style={{ left: `${p.point.x * 100}%`, top: `${p.point.y * 100}%` }}
          >
            {p.retire ? "−" : "+"}
          </span>
        ))}
      {(mode === "selection" || lectureSeule) &&
        zones.map((z, i) => {
          const c = centres[i];
          if (!c) return null;
          const actif = z.id === zoneActive;
          const finition = choix?.[z.id];
          // À l'étape des finitions la photo est petite : seule la surface active est nommée, les autres portent leur pastille
          if (lectureSeule && !actif && !finition) return null;
          return (
            <button
              key={z.id}
              type="button"
              onClick={() => onChoisir(z.id)}
              className={`absolute flex items-center gap-1.5 whitespace-nowrap rounded-sm px-2 py-1 font-display text-[10px] font-semibold uppercase tracking-[0.12em] shadow-md transition-colors duration-150 sm:text-[11px] ${
                actif ? "bg-accent text-ink" : "bg-ink/80 text-paper hover:bg-ink"
              }`}
              // Ancrage proportionnel : collée au bord gauche à gauche, centrée au milieu, collée au bord droit à droite
              style={{ left: `${c.x * 100}%`, top: `clamp(1rem, ${c.y * 100}%, calc(100% - 1rem))`, transform: `translate(-${c.x * 100}%, -50%)` }}
            >
              {finition && <Pastille id={finition} taille={14} className="rounded-full" />}
              {(!lectureSeule || actif) && (z.nom ?? LIBELLES[z.type])}
              {!lectureSeule && z.confiance < 0.5 && <span className="normal-case tracking-normal opacity-75">?</span>}
            </button>
          );
        })}
      {occupe && (
        <span className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-1.5 rounded-sm bg-ink/85 px-2 py-1 text-[11px] text-paper">
          <LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
          Détourage
        </span>
      )}
      {consigne && <p className="pointer-events-none absolute inset-x-0 bottom-0 bg-ink/80 px-3 py-2 text-center text-xs text-paper">{consigne}</p>}
    </div>
  );
}
