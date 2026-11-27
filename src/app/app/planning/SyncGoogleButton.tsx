"use client";

import { useActionState } from "react";
import { PendingButton } from "../agents/ui";
import { syncGoogleNow, type SyncState } from "./actions";

/** Recopie immédiate de tout le planning dans l'agenda Google (utile au premier branchement). */
export function SyncGoogleButton() {
  const [state, action] = useActionState<SyncState, FormData>(syncGoogleNow, {});
  return (
    <form action={action} className="mt-3 flex flex-wrap items-center gap-3">
      <PendingButton pendingLabel="Synchronisation…">Synchroniser maintenant</PendingButton>
      {state.message && <span className="text-ink/70">{state.message}</span>}
      {state.error && <span className="font-semibold text-red-700">{state.error}</span>}
    </form>
  );
}
