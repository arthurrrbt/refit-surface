"use client";

import Image, { type StaticImageData } from "next/image";
import { useEffect, useRef, useState } from "react";

type Source = string | StaticImageData;

/**
 * Comparaison avant / après : on fait glisser la poignée (souris, doigt ou flèches du clavier).
 * `demo` : la poignée balaie l'image toute seule au chargement, puis s'arrête dès que le visiteur y touche.
 */
export function AvantApres({
  avant,
  apres,
  altAvant,
  altApres,
  demo = false,
  priorite = false,
  tailles = "(min-width: 1024px) 50vw, 100vw",
  ratio,
  className = "",
}: {
  avant: Source;
  apres: Source;
  altAvant: string;
  altApres: string;
  demo?: boolean;
  priorite?: boolean;
  tailles?: string;
  /** Largeur / hauteur, pour des images calculées dans le navigateur (adresses blob:) */
  ratio?: number;
  className?: string;
}) {
  const [position, setPosition] = useState(50);
  const touche = useRef(false);

  useEffect(() => {
    if (!demo || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let image = 0;
    const debut = performance.now() + 900;
    const duree = 4200;
    const anime = (t: number) => {
      if (touche.current) return;
      const p = (t - debut) / duree;
      if (p >= 0) {
        if (p >= 1) { setPosition(50); return; }
        // Aller-retour doux : 50 → 88 → 12 → 50
        setPosition(50 + 38 * Math.sin(p * Math.PI * 2));
      }
      image = requestAnimationFrame(anime);
    };
    image = requestAnimationFrame(anime);
    return () => cancelAnimationFrame(image);
  }, [demo]);

  const img = (src: Source, alt: string) =>
    typeof src === "string" ? (
      // eslint-disable-next-line @next/next/no-img-element -- image calculée dans le navigateur (adresse blob:)
      <img src={src} alt={alt} className="absolute inset-0 h-full w-full object-cover" draggable={false} />
    ) : (
      <Image src={src} alt={alt} fill sizes={tailles} priority={priorite} className="object-cover" draggable={false} />
    );

  const proportions = typeof avant === "string" ? (ratio ? String(ratio) : undefined) : `${avant.width} / ${avant.height}`;

  return (
    <div
      className={`group relative select-none overflow-hidden rounded-md bg-ink-2 ${className}`}
      style={proportions ? { aspectRatio: proportions } : undefined}
    >
      {img(apres, altApres)}
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
        {img(avant, altAvant)}
      </div>
      <span className="pointer-events-none absolute left-3 top-3 rounded-sm bg-ink/75 px-2 py-1 font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-paper">
        Avant
      </span>
      <span className="pointer-events-none absolute right-3 top-3 rounded-sm bg-accent px-2 py-1 font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-ink">
        Après
      </span>
      <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-paper shadow-[0_0_12px_rgba(0,0,0,0.5)]" style={{ left: `calc(${position}% - 1px)` }}>
        <span className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-paper bg-ink/80 text-paper shadow-lg transition-transform duration-150 group-active:scale-110">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" />
          </svg>
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={0.5}
        value={position}
        onChange={(e) => setPosition(Number(e.target.value))}
        onPointerDown={() => (touche.current = true)}
        onKeyDown={() => (touche.current = true)}
        aria-label="Comparer avant et après : faites glisser"
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}
