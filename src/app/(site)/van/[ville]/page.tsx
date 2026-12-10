import { notFound } from "next/navigation";
import { UniversPage, universMetadata } from "@/components/site/UniversPage";
import { getVille, villesFor } from "@/content/villes";

// Page locale (ex. /van/rennes) : la prestation, adaptée à la ville (contenu dans src/content/villes.ts)
type Props = { params: Promise<{ ville: string }> };

// Toutes les villes sont générées à la compilation (generateStaticParams) : rendu bloquant assumé, page servie déjà construite
export const instant = false;

export const generateStaticParams = () => villesFor("van").map((v) => ({ ville: v.slug }));

export async function generateMetadata({ params }: Props) {
  const ville = getVille((await params).ville);
  return ville?.univers.van ? universMetadata("van", ville) : {};
}

export default async function Page({ params }: Props) {
  const ville = getVille((await params).ville);
  if (!ville?.univers.van) notFound();
  return <UniversPage slug="van" ville={ville} />;
}
