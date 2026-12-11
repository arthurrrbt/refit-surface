"use client";

import { useEffect } from "react";

/**
 * Apparition en fondu des blocs marqués data-reveal quand ils entrent à l'écran (défilement natif inchangé).
 * Désactivée si le visiteur a demandé moins d'animations ; sans JavaScript, tout reste visible.
 */
export function ScrollReveal() {
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Apparitions : la classe sur <html> n'est posée qu'ici, donc sans JavaScript tout reste visible
    const root = document.documentElement;
    let io: IntersectionObserver | null = null;
    if (!reduced && "IntersectionObserver" in window) {
      root.classList.add("reveal-on");
      io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) {
              e.target.classList.add("is-in");
              io?.unobserve(e.target);
            }
          }
        },
        { rootMargin: "0px 0px -8% 0px" },
      );
      const watch = () => document.querySelectorAll("[data-reveal]:not(.is-in)").forEach((el) => io!.observe(el));
      watch();
      // Pages chargées ensuite (navigation interne) : on surveille les nouveaux blocs
      const mo = new MutationObserver(watch);
      mo.observe(document.body, { childList: true, subtree: true });
      return () => {
        mo.disconnect();
        io?.disconnect();
        root.classList.remove("reveal-on");
      };
    }
  }, []);
  return null;
}
