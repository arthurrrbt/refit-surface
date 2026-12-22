import type { MetadataRoute } from "next";
import { site } from "@/content/site";

// Avant le lancement (entreprise non immatriculée, mentions à compléter) : site fermé à tous les robots.
// Après le lancement : moteurs de recherche ET agents IA autorisés (choix du gérant), espaces privés exclus.
const PRIVE = ["/app", "/connexion", "/signature", "/facture", "/api"];

// Robots nommés explicitement (la règle « * » les autorise déjà ; les nommer lève toute ambiguïté) :
// moteurs classiques, moteurs de recherche des assistants IA et leurs lecteurs de pages à la demande.
const ROBOTS_AUTORISES = [
  "Googlebot",
  "Bingbot",
  "Applebot",
  "DuckDuckBot",
  "OAI-SearchBot", // ChatGPT Search
  "ChatGPT-User", // pages ouvertes par ChatGPT à la demande d'un utilisateur
  "GPTBot",
  "Claude-SearchBot",
  "Claude-User",
  "ClaudeBot",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended", // Gemini
  "Applebot-Extended",
  "Amazonbot",
  "MistralAI-User",
];

export default function robots(): MetadataRoute.Robots {
  if (!site.launched) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: [
      { userAgent: ROBOTS_AUTORISES, allow: "/", disallow: PRIVE },
      { userAgent: "*", allow: "/", disallow: PRIVE },
    ],
    sitemap: `${site.url}/sitemap.xml`,
  };
}
