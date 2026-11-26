import type { Metadata } from "next";
import { site } from "@/content/site";

/**
 * Base Open Graph commune. Next.js remplace (sans fusionner) l'objet openGraph du layout dès qu'une page
 * définit le sien : chaque page doit donc repartir de cette base pour garder l'image et le nom du site.
 */
export const baseOpenGraph = {
  type: "website",
  locale: "fr_FR",
  siteName: site.name,
  images: [{ url: "/brand/hero-refit.png", width: 1559, height: 1009 }],
} satisfies Metadata["openGraph"];
