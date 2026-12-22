"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Barre fine en haut de l'écran : elle part dès le clic sur un lien interne et se termine quand la nouvelle page
 * est affichée. Le visiteur voit tout de suite que son clic est pris en compte, même si la page met un instant.
 */
export function NavigationFeedback() {
  const pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      // Autre site, même page (ancre, retour en haut de l'accueil) : pas de chargement
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      ref.current?.setAttribute("data-state", "loading");
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  useEffect(() => {
    if (ref.current?.dataset.state === "loading") ref.current.dataset.state = "done";
  }, [pathname]);

  return <div ref={ref} className="nav-progress" aria-hidden />;
}
