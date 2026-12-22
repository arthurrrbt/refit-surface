"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SwatchBook } from "lucide-react";
import { HomeLink } from "@/components/site/HomeLink";

type NavItem = { href: string; label: string; highlight?: boolean };

/** Page en cours : l'accueil seulement sur « / », les autres aussi sur leurs sous-pages (/home/rennes…). */
function isCurrent(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Liens du menu, avec la page en cours soulignée (aria-current) et le simulateur mis en valeur.
 * L'accueil passe par HomeLink : déjà sur l'accueil, il remonte en haut au lieu de recharger.
 */
export function NavLinks({ links, variant }: { links: NavItem[]; variant: "desktop" | "mobile" }) {
  const pathname = usePathname();

  if (variant === "mobile") {
    return (
      <ul className="flex flex-col">
        {links.map((l) => {
          const current = isCurrent(pathname, l.href);
          const cls = `flex items-center gap-2 border-b border-line/60 py-4 font-display text-sm uppercase tracking-[0.2em] transition-colors ${
            l.highlight ? "text-accent" : current ? "text-paper" : "text-paper/80 hover:text-paper"
          }`;
          const content = (
            <>
              {l.highlight && <SwatchBook className="size-4" strokeWidth={1.75} aria-hidden />}
              {l.label}
              {current && <span className="ml-auto size-1.5 rounded-full bg-accent" aria-hidden />}
            </>
          );
          return (
            <li key={l.href}>
              {l.href === "/" ? (
                <HomeLink className={cls}>{content}</HomeLink>
              ) : (
                <Link href={l.href} className={cls} aria-current={current ? "page" : undefined}>
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <ul className="flex items-center gap-4 xl:gap-7">
      {links.map((l) => {
        const current = isCurrent(pathname, l.href);
        if (l.highlight) {
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={current ? "page" : undefined}
                className={`inline-flex items-center gap-2 rounded-md border px-3 py-2 font-display text-[0.8rem] font-semibold uppercase tracking-[0.08em] transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.97] xl:text-sm xl:tracking-[0.14em] ${
                  current ? "border-accent bg-accent text-ink" : "border-accent/70 bg-accent/10 text-accent hover:bg-accent hover:text-ink"
                }`}
              >
                <SwatchBook className="size-4" strokeWidth={1.75} aria-hidden />
                {l.label}
              </Link>
            </li>
          );
        }
        const cls = `nav-underline whitespace-nowrap font-display text-[0.8rem] font-semibold uppercase tracking-[0.08em] transition-colors xl:text-sm xl:tracking-[0.18em] ${
          current ? "text-paper" : "text-paper/75 hover:text-paper"
        }`;
        return (
          <li key={l.href}>
            {l.href === "/" ? (
              <HomeLink className={cls} current={current}>
                {l.label}
              </HomeLink>
            ) : (
              <Link href={l.href} className={cls} aria-current={current ? "page" : undefined}>
                {l.label}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Bouton « Simulateur » du bandeau sur téléphone et tablette (visible sans ouvrir le menu). */
export function SimulatorLink({ className = "" }: { className?: string }) {
  const current = usePathname() === "/simulateur";
  return (
    <Link
      href="/simulateur"
      aria-current={current ? "page" : undefined}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 font-display text-[11px] font-semibold uppercase tracking-[0.1em] transition-[color,background-color,transform] duration-150 active:scale-[0.97] ${
        current ? "border-accent bg-accent text-ink" : "border-accent/70 bg-accent/10 text-accent hover:bg-accent hover:text-ink"
      } ${className}`}
    >
      <SwatchBook className="hidden size-4 min-[400px]:block" strokeWidth={1.75} aria-hidden />
      Simulateur
    </Link>
  );
}
