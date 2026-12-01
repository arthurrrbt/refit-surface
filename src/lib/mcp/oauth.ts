import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { site } from "@/content/site";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Connexion OAuth du connecteur Claude (MCP) : « client public » unique, PKCE S256 obligatoire,
 * adresses de retour limitées à celles de Claude. Aucun secret client : la sécurité repose sur
 * la connexion du gérant + PKCE + la liste fermée des adresses de retour.
 */

export const CLIENT_ID = "refit-claude";
/** Adresses de retour acceptées (documentation Claude : connecteurs personnalisés). */
export const REDIRECT_URIS = ["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"];
export const SCOPE = "refit";
const CODE_TTL_SECONDS = 5 * 60;

export const issuer = () => site.url;
export const mcpResource = () => `${site.url}/api/mcp`;

const sha256 = (s: string) => createHash("sha256").update(s).digest();
const b64url = (b: Buffer) => b.toString("base64url");

export type AuthorizeRequest = { redirectUri: string; state: string | null; codeChallenge: string };

/** Vérifie les paramètres de /oauth/authorize. Renvoie un message d'erreur, ou la demande validée. */
export function checkAuthorizeParams(p: Record<string, string | string[] | undefined>): AuthorizeRequest | { error: string } {
  const one = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : undefined);
  if (one("client_id") !== CLIENT_ID) return { error: "Application inconnue." };
  const redirectUri = one("redirect_uri") ?? "";
  if (!REDIRECT_URIS.includes(redirectUri)) return { error: "Adresse de retour non autorisée." };
  if (one("response_type") !== "code") return { error: "Type de réponse non pris en charge." };
  const codeChallenge = one("code_challenge") ?? "";
  if (one("code_challenge_method") !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(codeChallenge)) return { error: "Protection PKCE manquante ou invalide." };
  const resource = one("resource");
  if (resource && resource !== mcpResource()) return { error: "Ressource demandée inconnue." };
  const state = one("state") ?? null;
  if (state && state.length > 512) return { error: "Paramètre state trop long." };
  return { redirectUri, state, codeChallenge };
}

/** Crée un code d'autorisation à usage unique et renvoie l'adresse de retour vers Claude. */
export async function issueCode(userId: string, req: AuthorizeRequest): Promise<string> {
  const code = b64url(randomBytes(32));
  const { error } = await createAdminClient()
    .from("oauth_codes")
    .insert({
      code_hash: b64url(sha256(code)),
      user_id: userId,
      client_id: CLIENT_ID,
      redirect_uri: req.redirectUri,
      code_challenge: req.codeChallenge,
      expires_at: new Date(Date.now() + CODE_TTL_SECONDS * 1000).toISOString(),
    });
  if (error) throw error;
  const url = new URL(req.redirectUri);
  url.searchParams.set("code", code);
  if (req.state) url.searchParams.set("state", req.state);
  url.searchParams.set("iss", issuer());
  return url.toString();
}

/**
 * Échange un code contre l'identité du gérant (une seule fois). Vérifie : code connu, non utilisé,
 * non expiré, même client et même adresse de retour, et PKCE (empreinte du code_verifier = code_challenge).
 */
export async function redeemCode(code: string, verifier: string, redirectUri: string, clientId: string): Promise<{ userId: string } | null> {
  if (clientId !== CLIENT_ID || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return null;
  const db = createAdminClient();
  // Marqué « utilisé » de façon atomique : deux échanges simultanés du même code ne peuvent pas réussir tous les deux
  const { data } = await db
    .from("oauth_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("code_hash", b64url(sha256(code)))
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("user_id, client_id, redirect_uri, code_challenge")
    .maybeSingle();
  if (!data) return null;
  if (data.client_id !== clientId || data.redirect_uri !== redirectUri) return null;
  if (b64url(sha256(verifier)) !== data.code_challenge) return null;
  return { userId: data.user_id };
}

/** Purge des codes expirés (appelée au fil de l'eau, sans tâche planifiée). */
export async function purgeExpiredCodes() {
  await createAdminClient().from("oauth_codes").delete().lt("expires_at", new Date(Date.now() - 3600_000).toISOString());
}
