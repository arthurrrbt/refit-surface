import { notFound } from "next/navigation";
import { UniversPage, universMetadata } from "@/components/site/UniversPage";
import { getVille, villesFor } from "@/content/villes";

// Page locale (ex. /boat/rennes) : la prestation, adaptée à la ville (contenu dans src/content/villes.ts)
type Props = { params: Promise<{ ville: string }> };

// Toutes les villes sont générées à la compilation (generateStaticParams) : rendu bloquant assumé, page servie déjà construite
export const instant = false;

export const generateStaticParams = () => villesFor("boat").map((v) => ({ ville: v.slug }));

export async function generateMetadata({ params }: Props) {
  const ville = getVille((await params).ville);
  return ville?.univers.boat ? universMetadata("boat", ville) : {};
}

export default async function Page({ params }: Props) {
  const ville = getVille((await params).ville);
  if (!ville?.univers.boat) notFound();
  return <UniversPage slug="boat" ville={ville} />;
}
