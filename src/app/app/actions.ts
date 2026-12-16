"use server";

import { redirect } from "next/navigation";
import { revokeDevice } from "@/lib/security/access";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (claims?.session_id) await revokeDevice(claims.sub, "site", String(claims.session_id)).catch(() => {});
  // « local » : déconnecte cet appareil seulement (les autres se coupent dans Paramètres)
  await supabase.auth.signOut({ scope: "local" });
  redirect("/connexion");
}
