import { Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { HomeLink } from "@/components/site/HomeLink";
import { MobileMenu } from "@/components/site/MobileMenu";
import { NavLinks, SimulatorLink } from "@/components/site/NavLinks";
import { ButtonLink } from "@/components/ui/Button";
import { site } from "@/content/site";
import { univers } from "@/content/univers";

// Avec le simulateur, « Réalisations » quitte le menu du haut à son profit : la page garde son adresse (/realisations)
// et reste accessible depuis le pied de page, l'accueil et les pages de prestations.
const links = [
  { href: "/", label: "Accueil" },
  ...univers.map((u) => ({ href: `/${u.slug}`, label: u.name.replace("REFIT ", "") })),
  site.simulateur ? { href: "/simulateur", label: "Simulateur", highlight: true } : { href: "/realisations", label: "Réalisations" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-ink/85 backdrop-blur">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-3 px-4 xl:gap-6 sm:px-6">
        <HomeLink className="shrink-0" aria-label="REFIT Surface — accueil">
          <Logo size="header" />
        </HomeLink>

        <nav aria-label="Navigation principale" className="hidden lg:block">
          <NavLinks links={links} variant="desktop" />
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Téléphone et tablette : le simulateur reste visible sans ouvrir le menu */}
          {site.simulateur && <SimulatorLink className="lg:hidden" />}
          <div className="hidden sm:block">
            <ButtonLink href="/rendez-vous" variant="outline" size="sm" className="whitespace-nowrap">
              {/* Libellé court entre 1024 et 1280 px : le menu complet tient sur une ligne */}
              <span className="lg:max-xl:hidden">Prendre rendez-vous</span>
              <span className="hidden lg:max-xl:inline">Rendez-vous</span>
            </ButtonLink>
          </div>

          {/* Menu mobile sans JavaScript */}
          <MobileMenu className="group lg:hidden">
            <summary
              className="flex size-11 cursor-pointer list-none items-center justify-center rounded-md border border-line transition-colors hover:border-paper/40 [&::-webkit-details-marker]:hidden"
              aria-label="Ouvrir le menu"
            >
              <Menu className="size-5 group-open:hidden" />
              <X className="hidden size-5 group-open:block" />
            </summary>
            <nav
              aria-label="Navigation mobile"
              className="menu-drop absolute inset-x-0 top-20 border-b border-line bg-ink px-4 pb-6 pt-2"
            >
              <NavLinks links={links} variant="mobile" />
              <ButtonLink href="/rendez-vous" className="mt-6 w-full">
                Prendre rendez-vous
              </ButtonLink>
            </nav>
          </MobileMenu>
        </div>
      </div>
    </header>
  );
}
