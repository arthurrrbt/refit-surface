"use client";

import { useActionState } from "react";
import { PendingButton } from "../agents/ui";
import { addManager, type AccessState } from "./acces";

export function AddManagerForm() {
  const [state, action] = useActionState<AccessState, FormData>(addManager, {});
  return (
    <form action={action} className="mt-4 flex flex-wrap items-end gap-3 border-t border-ink/10 pt-4">
      <label className="min-w-60 flex-1 font-semibold">
        Ajouter un accès
        <input
          type="email"
          name="email"
          required
          autoComplete="off"
          placeholder="prenom@exemple.fr"
          className="mt-1 block w-full rounded-sm border border-ink/15 bg-paper px-3 py-2 font-normal focus:border-accent focus:outline-none"
        />
      </label>
      <PendingButton variant="primary" pendingLabel="Création…">
        Ajouter
      </PendingButton>
      <p role="status" className={`w-full ${state.error ? "text-red-600" : "text-emerald-700"}`}>
        {state.error ?? state.info}
      </p>
    </form>
  );
}
