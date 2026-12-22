import Image from "next/image";
import { ButtonLink } from "@/components/ui/Button";
import { site } from "@/content/site";
import apres from "@/assets/simulateur/exemple-cuisine-blanche-vert-foret.jpg";

/** Rappel du simulateur en fin de page (prestations, réalisations) : « et chez vous ? ». */
export function RappelSimulateur({ titre = "Et chez vous, ça donnerait quoi ?" }: { titre?: string }) {
  if (!site.simulateur) return null;
  return (
    <section className="border-t border-line">
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-14 sm:px-6 md:grid-cols-[14rem_1fr_auto]">
        <div className="relative hidden aspect-[4/3] overflow-hidden rounded-md md:block">
          <Image src={apres} alt="" fill sizes="14rem" className="object-cover" />
        </div>
        <div>
          <p className="font-display text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Simulateur gratuit</p>
          <p className="mt-2 font-display text-xl font-medium tracking-tight sm:text-2xl">{titre}</p>
          <p className="mt-2 max-w-xl text-paper/65">
            Prenez une photo de votre pièce et essayez nos finitions dessus. Gratuit, sans inscription, photo effacée après l’analyse.
          </p>
        </div>
        <ButtonLink href="/simulateur">Essayer le simulateur</ButtonLink>
      </div>
    </section>
  );
}
