"use server";

import { requireUser } from "@/lib/auth";
import { checkAuthorizeParams, issueCode, purgeExpiredCodes } from "@/lib/mcp/oauth";

export type Decision = { url: string } | { error: string };

/**
 * Réponse du gérant à la demande d'accès de Claude. Les paramètres sont revérifiés ici (jamais ceux
 * d'une page précédente pris pour acquis). L'adresse renvoyée est celle de Claude, vers laquelle le
 * navigateur part ensuite (navigation, pas un envoi de formulaire : compatible avec la CSP form-action).
 */
export async function decide(query: string, approve: boolean): Promise<Decision> {
  const user = await requireUser();
  const req = checkAuthorizeParams(Object.fromEntries(new URLSearchParams(query)));
  if ("error" in req) return { error: req.error };
  if (!approve) {
    const url = new URL(req.redirectUri);
    url.searchParams.set("error", "access_denied");
    if (req.state) url.searchParams.set("state", req.state);
    return { url: url.toString() };
  }
  const url = await issueCode(user.id, req);
  purgeExpiredCodes().catch(() => {});
  return { url };
}
