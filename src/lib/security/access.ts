import "server-only";
import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { deviceLabel } from "@/lib/security/login-code";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseEnv } from "@/lib/supabase/env";

/** Durée de validité d'une connexion validée par code (même valeur que dans public.is_admin()). */
export const SESSION_DAYS = 30;

/** Vérifie un mot de passe sans toucher à la session en cours. Renvoie le compte, ou null. */
export async function checkPassword(email: string, password: string): Promise<{ id: string; email: string } | null> {
  const env = getSupabaseEnv();
  if (!env) return null;
  const supabase = createClient(env.url, env.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return null;
  // « local » : ne ferme que cette session de contrôle (par défaut, signOut fermerait tous les appareils du gérant)
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  return { id: data.user.id, email: data.user.email ?? email };
}

/** Enregistre la session du navigateur comme validée par un code. */
export async function approveSession(user: { id: string; sessionId: string }) {
  const { error } = await createAdminClient()
    .from("admin_sessions")
    .upsert({ session_id: user.sessionId, user_id: user.id, device_name: deviceLabel((await headers()).get("user-agent")), created_at: new Date().toISOString() });
  if (error) throw new Error(`Session non enregistrée : ${error.message}`);
}

export type Device = { kind: "site" | "application" | "claude"; id: string; name: string; since: string; current: boolean };
export type Manager = { id: string; email: string; state: "actif" | "en attente" | "sans code"; self: boolean };

/** Accès gérants et appareils connectés du compte (Paramètres). À appeler après requireUser(). */
export async function getAccess(user: { id: string; sessionId: string }): Promise<{ managers: Manager[]; devices: Device[] }> {
  const db = createAdminClient();
  const now = Date.now();
  const [admins, web, tokens] = await Promise.all([
    db.from("app_admins").select("user_id, code_email, code_since, activated_at").order("created_at"),
    db
      .from("admin_sessions")
      .select("session_id, device_name, created_at")
      .eq("user_id", user.id)
      .gt("created_at", new Date(now - SESSION_DAYS * 86_400_000).toISOString())
      .order("created_at", { ascending: false }),
    db
      .from("mobile_sessions")
      .select("id, device_name, audience, last_used_at")
      .eq("user_id", user.id)
      .is("revoked_at", null)
      .gt("expires_at", new Date(now).toISOString())
      .order("last_used_at", { ascending: false }),
  ]);
  const failed = admins.error ?? web.error ?? tokens.error;
  if (failed) throw new Error(`Lecture des accès impossible : ${failed.message}`);
  const managers = await Promise.all(
    (admins.data ?? []).map(async (a): Promise<Manager> => {
      const email = a.code_email ?? (await db.auth.admin.getUserById(a.user_id)).data.user?.email ?? "compte inconnu";
      return { id: a.user_id, email, state: !a.code_since ? "sans code" : a.activated_at ? "actif" : "en attente", self: a.user_id === user.id };
    }),
  );
  const devices: Device[] = [
    ...(web.data ?? []).map((s) => ({ kind: "site" as const, id: s.session_id, name: s.device_name, since: s.created_at, current: s.session_id === user.sessionId })),
    ...(tokens.data ?? []).map((s) => ({ kind: s.audience === "mcp" ? ("claude" as const) : ("application" as const), id: s.id, name: s.device_name, since: s.last_used_at, current: false })),
  ];
  return { managers, devices };
}

/** Coupe un appareil (effet immédiat). L'identifiant du gérant est toujours dans la condition. */
export async function revokeDevice(userId: string, kind: Device["kind"], id: string) {
  const db = createAdminClient();
  const { error } =
    kind === "site"
      ? await db.from("admin_sessions").delete().eq("user_id", userId).eq("session_id", id)
      : await db.from("mobile_sessions").update({ revoked_at: new Date().toISOString() }).eq("user_id", userId).eq("id", id);
  if (error) throw new Error(error.message);
}

/** Coupe tous les appareils d'un compte : navigateurs, téléphones et connecteur Claude. */
export async function revokeAllDevices(userId: string) {
  const db = createAdminClient();
  const [a, b] = await Promise.all([
    db.from("admin_sessions").delete().eq("user_id", userId),
    db.from("mobile_sessions").update({ revoked_at: new Date().toISOString() }).eq("user_id", userId).is("revoked_at", null),
  ]);
  const failed = a.error ?? b.error;
  if (failed) throw new Error(failed.message);
}
