"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { revokeAllDevices, revokeDevice } from "@/lib/security/access";
import { createAdminClient } from "@/lib/supabase/admin";

export type AccessState = { info?: string; error?: string };

/** Crée un accès gérant, sans mot de passe : la personne l'active elle-même avec un code reçu par e-mail. */
export async function addManager(_prev: AccessState, formData: FormData): Promise<AccessState> {
  await requireUser();
  const parsed = z.email().max(200).safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { error: "Saisissez une adresse e-mail valide." };
  const email = parsed.data;
  const db = createAdminClient();

  const { data: created, error } = await db.auth.admin.createUser({ email, email_confirm: true });
  let userId = created.user?.id;
  if (error?.code === "email_exists") {
    // Ancien gérant retiré puis remis : on reprend son compte, il refera son mot de passe par code
    const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
    userId = data.users.find((u) => u.email?.toLowerCase() === email)?.id;
  }
  if (!userId) return { error: "Création impossible. Réessayez dans un instant." };
  const { data: existing, error: readError } = await db.from("app_admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (readError) return { error: "Création impossible. Réessayez dans un instant." };
  if (existing) return { error: "Cette adresse a déjà un accès." };
  await revokeAllDevices(userId); // compte repris : aucune ancienne session ne doit redevenir valable
  const { error: insertError } = await db.from("app_admins").insert({ user_id: userId, code_email: email, code_since: new Date().toISOString() });
  if (insertError) return { error: insertError.code === "23505" ? "Cette adresse a déjà un accès." : "Création impossible. Réessayez dans un instant." };
  refresh();
  return { info: `Accès créé pour ${email}. À activer depuis la page de connexion, « Première connexion ».` };
}

/** Retire un gérant : droits et appareils coupés immédiatement. On ne peut pas se retirer soi-même (il reste toujours un gérant). */
export async function removeManager(userId: string): Promise<void> {
  const user = await requireUser();
  const id = z.uuid().parse(userId);
  if (id === user.id) return;
  const { error } = await createAdminClient().from("app_admins").delete().eq("user_id", id);
  if (error) throw new Error("Retrait impossible.");
  await revokeAllDevices(id);
  refresh();
}

/** Coupe un de mes appareils. */
export async function cutDevice(kind: "site" | "application" | "claude", id: string): Promise<void> {
  const user = await requireUser();
  await revokeDevice(user.id, z.enum(["site", "application", "claude"]).parse(kind), z.uuid().parse(id));
  refresh();
}
