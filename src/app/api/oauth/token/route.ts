import { createAdminClient } from "@/lib/supabase/admin";
import { createSession, isAdmin, rotateSession } from "@/lib/mobile/auth";
import { json } from "@/lib/mcp/metadata";
import { redeemCode, SCOPE } from "@/lib/mcp/oauth";
import { isRateLimited } from "@/lib/security/rate-limit";

const oauthError = (error: string, status = 400) => json({ error }, status);

/** Corps « application/x-www-form-urlencoded » de 4 Ko maximum (route accessible sans jeton). */
async function readForm(request: Request): Promise<URLSearchParams | null> {
  if (Number(request.headers.get("content-length") ?? 0) > 4096) return null;
  const text = await request.text().catch(() => null);
  if (text === null || text.length > 4096) return null;
  return new URLSearchParams(text);
}

/**
 * Point d'échange des jetons du connecteur Claude (OAuth 2.1) :
 * - authorization_code + PKCE → jetons (session « Claude (connecteur) », révocable) ;
 * - refresh_token → nouvelle paire (rotation, détection de réutilisation : mêmes règles que l'application mobile).
 */
export async function POST(request: Request) {
  if (await isRateLimited("oauth")) return oauthError("slow_down", 429);
  const form = await readForm(request);
  if (!form) return oauthError("invalid_request");
  const grant = form.get("grant_type");

  try {
    if (grant === "authorization_code") {
      const redeemed = await redeemCode(form.get("code") ?? "", form.get("code_verifier") ?? "", form.get("redirect_uri") ?? "", form.get("client_id") ?? "");
      if (!redeemed || !(await isAdmin(redeemed.userId))) return oauthError("invalid_grant");
      const { data } = await createAdminClient().auth.admin.getUserById(redeemed.userId);
      if (!data.user?.email) return oauthError("invalid_grant");
      const t = await createSession({ id: redeemed.userId, email: data.user.email }, "Claude (connecteur)", "mcp");
      return json({ access_token: t.accessToken, token_type: "Bearer", expires_in: t.expiresIn, refresh_token: t.refreshToken, scope: SCOPE });
    }
    if (grant === "refresh_token") {
      const t = await rotateSession(form.get("refresh_token") ?? "", "mcp");
      if (!t) return oauthError("invalid_grant");
      return json({ access_token: t.accessToken, token_type: "Bearer", expires_in: t.expiresIn, refresh_token: t.refreshToken, scope: SCOPE });
    }
    return oauthError("unsupported_grant_type");
  } catch (error) {
    console.error("Connecteur Claude, jetons :", (error as Error).message);
    return oauthError("server_error", 500);
  }
}
