import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { jwtVerify, SignJWT } from "jose";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * Authentification de l'application mobile, indépendante du fournisseur de base :
 * - jeton d'accès signé par l'API (15 min), envoyé à chaque requête (en-tête Authorization: Bearer) ;
 * - jeton de renouvellement par appareil (60 jours glissants), stocké en empreinte, remplacé à chaque usage ;
 *   la réutilisation d'un ancien jeton révoque la session (vol probable).
 * Lors du passage à MySQL, seule verifyCredentials() change.
 */

const ISSUER = "refit-surface";
/** Destinataire des jetons : l'application mobile, ou le connecteur Claude (MCP). Un jeton n'est accepté que par le sien. */
export const AUDIENCES = { mobile: "refit-mobile", mcp: "refit-mcp" } as const;
export type Audience = keyof typeof AUDIENCES;
export const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_DAYS = 60;

export type MobileUser = { id: string; email: string; sessionId: string };
export type TokenPair = { accessToken: string; refreshToken: string; expiresIn: number };

function signingKey() {
  const secret = env("MOBILE_JWT_SECRET");
  if (!secret || secret.length < 32) throw new Error("MOBILE_JWT_SECRET manquant ou trop court (32 caractères minimum).");
  return new TextEncoder().encode(secret);
}

const fingerprint = (token: string) => createHash("sha256").update(token).digest("hex");
const expired = (expiresAt: string) => Date.parse(expiresAt) <= Date.now();
const MAX_SESSION_DAYS = 180; // plafond absolu : au-delà, le mot de passe est redemandé même en usage quotidien
/** Expiration glissante de 60 jours, sans dépasser 180 jours depuis l'ouverture de la session. */
const newExpiry = (createdAt?: string) =>
  new Date(Math.min(Date.now() + REFRESH_TTL_DAYS * 86_400_000, (createdAt ? Date.parse(createdAt) : Date.now()) + MAX_SESSION_DAYS * 86_400_000)).toISOString();

export async function isAdmin(userId: string) {
  const { data } = await createAdminClient().from("app_admins").select("user_id").eq("user_id", userId).maybeSingle();
  return Boolean(data);
}
const newRefreshToken = () => randomBytes(32).toString("base64url");

/** Vérifie e-mail + mot de passe et que le compte est gérant. Seule fonction liée à Supabase Auth. */
export async function verifyCredentials(email: string, password: string): Promise<{ id: string; email: string } | null> {
  const supabaseEnv = getSupabaseEnv();
  if (!supabaseEnv) return null;
  const auth = createClient(supabaseEnv.url, supabaseEnv.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.signInWithPassword({ email, password });
  if (error || !data.user) return null;
  await auth.auth.signOut().catch(() => {}); // la session Supabase n'est pas conservée : l'API émet ses propres jetons

  return (await isAdmin(data.user.id)) ? { id: data.user.id, email: data.user.email ?? email } : null;
}

async function signAccess(userId: string, email: string, sessionId: string, audience: Audience) {
  return new SignJWT({ email, sid: sessionId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCES[audience])
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TTL_SECONDS}s`)
    .sign(signingKey());
}

/** Ouvre une session pour un appareil (après vérification du mot de passe). */
export async function createSession(user: { id: string; email: string }, deviceName: string, audience: Audience = "mobile"): Promise<TokenPair> {
  signingKey(); // échoue AVANT toute écriture si la clé de signature manque (pas de session orpheline)
  const refreshToken = newRefreshToken();
  const { data, error } = await createAdminClient()
    .from("mobile_sessions")
    .insert({
      user_id: user.id,
      device_name: deviceName.slice(0, 80),
      audience,
      refresh_hash: fingerprint(refreshToken),
      expires_at: newExpiry(),
    })
    .select("id")
    .single();
  if (error) throw error;
  return { accessToken: await signAccess(user.id, user.email, data.id, audience), refreshToken, expiresIn: ACCESS_TTL_SECONDS };
}

/**
 * Échange un jeton de renouvellement contre une nouvelle paire (l'ancien jeton devient inutilisable).
 * Un jeton DÉJÀ utilisé qui revient signale un vol probable : la session entière est révoquée.
 * Chaque renouvellement repousse l'expiration de 60 jours (usage quotidien sans ressaisir le mot de passe).
 */
export async function rotateSession(refreshToken: string, audience: Audience = "mobile"): Promise<TokenPair | null> {
  signingKey(); // échoue AVANT d'invalider l'ancien jeton si la clé de signature manque
  const db = createAdminClient();
  const oldHash = fingerprint(refreshToken);
  const { data: session } = await db
    .from("mobile_sessions")
    .select("id, user_id, audience, created_at, expires_at, revoked_at")
    .eq("refresh_hash", oldHash)
    .maybeSingle();

  if (!session) {
    // Réutilisation d'un ancien jeton : quelqu'un d'autre l'a peut-être copié. On coupe la session.
    const { data: reused } = await db.from("mobile_sessions").select("id").eq("prev_refresh_hash", oldHash).is("revoked_at", null).maybeSingle();
    if (reused) {
      await revokeSession(reused.id);
      console.warn(`Session mobile ${reused.id} révoquée : jeton de renouvellement réutilisé`);
    }
    return null;
  }

  // Session révoquée (déconnexion, appareil perdu) ou expirée : refusée, l'application redemande le mot de passe
  if (session.revoked_at || expired(session.expires_at)) return null;
  // Jeton d'un autre destinataire (ex. jeton du connecteur Claude présenté à l'application) : refusé
  if (session.audience !== audience) return null;
  // Compte qui n'est plus gérant : refusé, et la session est révoquée pour ne plus jamais être acceptée
  if (!(await isAdmin(session.user_id))) {
    await revokeSession(session.id);
    return null;
  }
  const { data: user } = await db.auth.admin.getUserById(session.user_id);
  if (!user.user?.email) return null;

  const next = newRefreshToken();
  const accessToken = await signAccess(session.user_id, user.user.email, session.id, audience); // signé avant l'écriture
  // Mise à jour conditionnelle sur l'ancienne empreinte : deux renouvellements simultanés ne peuvent pas réussir tous les deux
  const { data: updated } = await db
    .from("mobile_sessions")
    .update({ refresh_hash: fingerprint(next), prev_refresh_hash: oldHash, last_used_at: new Date().toISOString(), expires_at: newExpiry(session.created_at) })
    .eq("id", session.id)
    .eq("refresh_hash", oldHash)
    .is("revoked_at", null)
    .select("id")
    .maybeSingle();
  if (!updated) return null;
  return { accessToken, refreshToken: next, expiresIn: ACCESS_TTL_SECONDS };
}

/** Révoque la session de l'appareil (déconnexion, appareil perdu). */
export async function revokeSession(sessionId: string) {
  await createAdminClient().from("mobile_sessions").update({ revoked_at: new Date().toISOString() }).eq("id", sessionId);
}

/**
 * Vérifie le jeton d'accès d'une requête de l'application. La session est aussi relue en base :
 * une révocation (appareil perdu) prend effet immédiatement, sans attendre l'expiration du jeton.
 */
export async function authenticate(request: Request, audience: Audience = "mobile"): Promise<MobileUser | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;
  let key: Uint8Array;
  try {
    key = signingKey();
  } catch (error) {
    console.error("API mobile :", (error as Error).message); // configuration du serveur, pas une faute du client
    return null;
  }
  try {
    const { payload } = await jwtVerify(token, key, { issuer: ISSUER, audience: AUDIENCES[audience], algorithms: ["HS256"] });
    const sessionId = String(payload.sid ?? "");
    const userId = String(payload.sub ?? "");
    const { data: session } = await createAdminClient().from("mobile_sessions").select("user_id, audience, revoked_at, expires_at").eq("id", sessionId).maybeSingle();
    if (!session || session.user_id !== userId || session.audience !== audience || session.revoked_at || expired(session.expires_at)) return null;
    // Un compte retiré des gérants perd l'accès immédiatement, sans attendre l'expiration du jeton (15 min)
    if (!(await isAdmin(userId))) return null;
    return { id: userId, email: String(payload.email ?? ""), sessionId };
  } catch {
    return null; // jeton expiré, falsifié ou malformé
  }
}
