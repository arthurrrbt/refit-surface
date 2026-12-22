import type { MetadataRoute } from "next";
import { site } from "@/content/site";
import { univers } from "@/content/univers";
import { villesFor } from "@/content/villes";
import { getPublishedProjects } from "@/lib/gallery";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Avant le lancement, le domaine définitif ne sert pas encore le site : plan vide, rien à explorer
  if (!site.launched) return [];
  // La galerie n'est listée qu'une fois des réalisations publiées (vide, elle est en noindex)
  const gallery = (await getPublishedProjects()).length ? ["/realisations"] : [];
  const main = ["/", ...univers.map((u) => `/${u.slug}`), ...(site.simulateur ? ["/simulateur"] : []), ...gallery, "/a-propos", "/devis", "/rendez-vous", "/contact"];
  // Pages locales « prestation × ville » (ex. /glass/rennes)
  const local = univers.flatMap((u) => villesFor(u.slug).map((v) => `/${u.slug}/${v.slug}`));
  const legal = ["/mentions-legales", "/confidentialite", "/cgv"];
  return [
    ...main.map((path) => ({ url: `${site.url}${path}`, changeFrequency: "monthly" as const, priority: path === "/" ? 1 : 0.8 })),
    ...local.map((path) => ({ url: `${site.url}${path}`, changeFrequency: "monthly" as const, priority: 0.6 })),
    ...legal.map((path) => ({ url: `${site.url}${path}`, changeFrequency: "yearly" as const, priority: 0.3 })),
  ];
}
