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
    // nextUrl (et non request.url) : derrière Caddy, request.url est en https et serait traité comme un proxy externe
    const url = request.nextUrl.clone();
    url.pathname = "/page-introuvable";
    return NextResponse.rewrite(url, { status: 404 });
  }
  return NextResponse.next();
}

export const config = {
  // Toutes les pages, sauf les fichiers techniques et statiques, et l'API de l'application (/api/v1 : jeton vérifié
  // dans chaque route, toujours ouverte en maintenance ; le proxy limiterait aussi la taille des photos envoyées)
  matcher: ["/((?!_next/|api/v1/|favicon|icons/|brand/|3d/|robots.txt|sitemap.xml|manifest|llms.txt).*)"],
};
