import Link from "next/link";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { ButtonLink } from "@/components/ui/Button";
import { univers } from "@/content/univers";

/** Page 404 : garde l'en-tête et le pied de page du site, et propose les pages utiles au lieu d'une impasse. */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="contenu" className="flex-1">
        <section className="mx-auto max-w-3xl px-4 py-24 sm:px-6 sm:py-32">
          <p className="eyebrow">Erreur 404</p>
          <h1 className="mt-4 font-display text-4xl font-medium tracking-tight text-balance sm:text-5xl">
            Cette page n&apos;existe pas ou a été déplacée
          </h1>
          <p className="mt-6 text-lg leading-relaxed text-paper/70">Voici les pages qui pourraient vous intéresser :</p>
          <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
            {univers.map((u) => (
              <li key={u.slug}>
                <Link href={`/${u.slug}`} className="text-paper/80 underline-offset-4 hover:text-accent hover:underline">
                  {u.name} · {u.title}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href="/">Retour à l&apos;accueil</ButtonLink>
            <ButtonLink href="/rendez-vous" variant="outline">
              Prendre rendez-vous
            </ButtonLink>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
