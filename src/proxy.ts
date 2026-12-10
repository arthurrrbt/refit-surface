import { NextResponse, type NextRequest } from "next/server";
import { maintenanceResponse } from "@/lib/maintenance/page";
import { maintenanceEnabled, staysOpenDuringMaintenance } from "@/lib/maintenance/mode";
import { updateSession } from "@/lib/supabase/proxy";
import { getVille } from "@/content/villes";
import type { UniversSlug } from "@/content/univers";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Première barrière du back-office ; la vérification qui fait foi reste requireUser() (src/lib/auth.ts).
  if (/^\/app(\/|$)/.test(pathname)) {
    const { response, isAuthenticated } = await updateSession(request);
    if (!isAuthenticated) {
      return NextResponse.redirect(new URL("/connexion", request.url));
    }
    return response;
  }

  // Mode maintenance (MAINTENANCE_MODE=on) : le site public affiche la page de maintenance (503)
  if (maintenanceEnabled() && !staysOpenDuringMaintenance(pathname)) {
    return maintenanceResponse();
  }
  // Pages locales (/glass/rennes…) : une ville inconnue, ou une prestation non proposée dans cette ville, est une vraie
  // 404. La page rendue l'afficherait déjà (notFound), mais avec un code 200 une fois l'en-tête du site envoyé.
  const local = /^\/(home|glass|pro|boat|van)\/([^/]+)\/?$/.exec(pathname);
  if (local && !getVille(local[2])?.univers[local[1] as UniversSlug]) {
    // Réponse 404 autonome : une réécriture vers la page introuvable passe, derrière Caddy, pour un proxy externe (500)
    return localNotFound(local[1]);
  }
  return NextResponse.next();
}

/** Page 404 minimale pour une page locale inexistante, avec un lien vers la prestation. */
function localNotFound(univers: string) {
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Page introuvable — REFIT Surface</title><style>:root{color-scheme:dark}body{margin:0;min-height:100svh;display:grid;place-items:center;padding:24px;background:#0d0e0f;color:#fff;text-align:center;font-family:Montserrat,"Segoe UI",system-ui,sans-serif}p{color:rgba(255,255,255,.7)}a{color:#00b4ef;margin:0 12px}</style></head><body><main><h1>Page introuvable</h1><p>Cette prestation n'est pas proposée dans cette ville, ou l'adresse est incorrecte.</p><p><a href="/${univers}">Voir la prestation</a><a href="/">Accueil</a></p></main></body></html>`;
  return new NextResponse(html, { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
}

export const config = {
  // Toutes les pages, sauf les fichiers techniques et statiques, et l'API de l'application (/api/v1 : jeton vérifié
  // dans chaque route, toujours ouverte en maintenance ; le proxy limiterait aussi la taille des photos envoyées)
  matcher: ["/((?!_next/|api/v1/|favicon|icons/|brand/|3d/|robots.txt|sitemap.xml|manifest|llms.txt).*)"],
};
