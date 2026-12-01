"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { decide } from "./actions";

/** Boutons Autoriser / Refuser : la décision est envoyée au serveur, puis le navigateur repart vers Claude. */
export function Consent({ query }: { query: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function answer(approve: boolean) {
    start(async () => {
      const result = await decide(query, approve);
      if ("error" in result) setError(result.error);
      else window.location.assign(result.url);
    });
  }

  return (
    <div className="mt-8 space-y-3">
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      <Button type="button" disabled={pending} onClick={() => answer(true)} className="w-full">
        {pending ? "Un instant…" : "Autoriser Claude"}
      </Button>
      <button type="button" disabled={pending} onClick={() => answer(false)} className="w-full py-2 text-sm text-paper/60 hover:text-paper">
        Refuser
      </button>
    </div>
  );
}
