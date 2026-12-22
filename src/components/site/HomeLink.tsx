"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";

/**
 * Lien vers l'accueil (logo et onglet « Accueil »). Déjà sur l'accueil : au lieu de recharger la page,
 * remonte en haut avec un défilement fluide (immédiat si le visiteur a demandé moins d'animations)
 * et referme le menu mobile s'il est ouvert. Ailleurs : lien normal vers l'accueil.
 */
export function HomeLink({
  children,
  className,
  "aria-label": ariaLabel,
  current,
}: {
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
  /** Onglet du menu : page en cours (soulignée, annoncée aux lecteurs d'écran) */
  current?: boolean;
}) {
  const pathname = usePathname();

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    // Ctrl/Cmd/Maj + clic, clic molette : on laisse le navigateur ouvrir un nouvel onglet
    if (pathname !== "/" || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.closest("details")?.removeAttribute("open"); // le menu mobile ne se referme pas seul : pas de navigation
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    if (window.location.hash) history.replaceState(null, "", "/"); // retire une ancre (#en-video…)
  };

  return (
    <Link href="/" aria-label={ariaLabel} aria-current={current ? "page" : undefined} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}
