import type { Metadata } from "next";
import Image from "next/image";
import { ContactOptions } from "@/components/site/ContactOptions";
import { PageIntro } from "@/components/site/PageIntro";
import { ButtonLink } from "@/components/ui/Button";
import arnaudBiet from "@/assets/media/arnaud-biet.jpg";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: `Contact : ${site.manager}, artisan poseur à ${site.city}`,
  description: `Appelez ou écrivez à ${site.manager}, poseur certifié Cover Styl' à ${site.city} : rénovation de cuisines et meubles sans travaux, films pour vitrages.`,
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <>
      <PageIntro eyebrow="Contact" title={`${site.name}, à ${site.city}`}>
        Nous intervenons à {site.areaServed.join(", ")}.
      </PageIntro>

      {/* Un visage et un prénom avant les coordonnées : on sait à qui l'on écrit */}
      <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
        <div className="flex flex-col gap-6 rounded-sm border border-line bg-ink-2 p-6 sm:flex-row sm:items-center sm:gap-8 sm:p-8">
          <figure className="flex shrink-0 items-center gap-4 sm:flex-col sm:gap-3">
            <Image
              src={arnaudBiet}
              alt={`${site.manager}, fondateur et poseur de ${site.name}, en portrait`}
              width={128}
              height={128}
              sizes="(min-width: 640px) 128px, 96px"
              placeholder="blur"
              className="size-24 rounded-full object-cover ring-2 ring-accent/70 ring-offset-4 ring-offset-ink-2 sm:size-32"
            />
            <figcaption className="sm:text-center">
              <span className="block font-display font-medium">{site.manager}</span>
              <span className="block text-sm text-stone">Fondateur · poseur</span>
            </figcaption>
          </figure>
          <div>
            <p className="max-w-2xl text-lg leading-relaxed text-paper/85">
              Bonjour, je suis {site.manager}. Appelez-moi ou écrivez-moi : c&apos;est moi qui vous réponds, qui viens voir vos
              surfaces et qui réalise la pose. Vous gardez le même interlocuteur du premier appel à la fin du chantier.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href="/rendez-vous">Prendre rendez-vous</ButtonLink>
              {site.simulateur && (
                <ButtonLink href="/simulateur" variant="outline">
                  Essayer le simulateur
                </ButtonLink>
              )}
            </div>
          </div>
        </div>
      </section>

      <ContactOptions />
    </>
  );
}
