"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { resendCode, verifyCode, type CodeState } from "../actions";

export function CodeForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<CodeState, FormData>(verifyCode, {});
  const [resent, resend, resending] = useActionState<CodeState>(resendCode, {});

  return (
    <>
      <form action={action} className="space-y-5">
        {next && <input type="hidden" name="next" value={next} />}
        <label className="block">
          <span className="eyebrow">Code reçu par e-mail</span>
          <input
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            required
            autoFocus
            className="mt-2 block w-full rounded-sm border border-line bg-ink px-4 py-3 text-center text-2xl font-semibold tracking-[0.3em] text-paper focus:border-accent focus:outline-none"
          />
        </label>
        {state.error && (
          <p role="alert" className="text-sm text-red-400">
            {state.error}
          </p>
        )}
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Vérification…" : "Valider"}
        </Button>
      </form>
      <form action={resend} className="mt-6 flex items-center justify-between gap-4 text-sm">
        <button disabled={resending} className="min-h-11 text-paper/70 underline underline-offset-4 hover:text-paper disabled:opacity-50">
          {resending ? "Envoi…" : "Renvoyer un code"}
        </button>
        <Link href="/connexion" className="inline-flex min-h-11 items-center text-paper/70 hover:text-paper">
          Retour
        </Link>
      </form>
      <p role="status" className={`mt-2 text-sm ${resent.error ? "text-red-400" : "text-paper/70"}`}>
        {resent.error ?? resent.info ?? "Pensez à regarder dans les courriers indésirables."}
      </p>
    </>
  );
}
