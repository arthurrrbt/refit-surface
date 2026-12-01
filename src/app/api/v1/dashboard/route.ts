import { loadDashboard } from "@/lib/dashboard/data";
import { isPeriod, isUnivers } from "@/lib/dashboard/labels";
import { ok, withUser } from "@/lib/mobile/http";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Tableau de bord de l'application mobile : exactement les mêmes chiffres que la page /app du site
 * (même fonction de calcul). Paramètres facultatifs : ?periode=7j|30j|mois|annee&univers=home|glass|pro|boat|van
 */
export async function GET(request: Request) {
  return withUser(request, async () => {
    const params = new URL(request.url).searchParams;
    const period = isPeriod(params.get("periode")) ? (params.get("periode") as "7j" | "30j" | "mois" | "annee") : "30j";
    const univers = isUnivers(params.get("univers")) ? (params.get("univers") as "home" | "glass" | "pro" | "boat" | "van") : null;
    // Session mobile vérifiée par withUser : lecture avec la clé serveur (pas de cookie Supabase côté application)
    // Sans le point du jour des agents (journal interne) : ni lu, ni envoyé au téléphone
    const { brief: _brief, ...dashboard } = await loadDashboard(createAdminClient(), period, univers);
    void _brief;
    return ok(dashboard);
  });
}
