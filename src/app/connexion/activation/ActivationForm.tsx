"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { confirmCode, createPassword, requestCode, type ActivationState } from "./actions";

const field =
  "mt-2 block w-full rounded-sm border border-line bg-ink px-4 py-3 text-paper placeholder:text-paper/30 focus:border-accent focus:outline-none";

/** Une seule action pour les trois étapes : l'étape affichée décide de l'appel. */
async function advance(prev: ActivationState, formData: FormData): Promise<ActivationState> {
  if (formData.get("retour")) return { step: "email", email: prev.email };
  if (prev.step === "email") return requestCode(prev, formData);
  if (prev.step === "code") return confirmCode(prev, formData);
  return createPassword(prev, formData);
}

const intro = {
  email: "Saisissez votre adresse e-mail : nous y envoyons un code à 6 chiffres.",
  code: "Si cette adresse a un accès, un code vient d'être envoyé. Pensez à regarder dans les courriers indésirables.",
  password: "Adresse vérifiée. Créez votre mot de passe : 12 caractères au minimum.",
};

export function ActivationForm() {
  const [state, action, pending] = useActionState<ActivationState, FormData>(advance, { step: "email" });
  const [visible, setVisible] = useState(false);
  const type = visible ? "text" : "password";

  return (
    <>
      <p className="mt-1 mb-8 text-sm text-paper/60">{intro[state.step]}</p>
      <form key={state.step} action={action} className="space-y-5">
        {state.step === "email" && (
          <label className="block">
            <span className="eyebrow">E-mail</span>
            <input name="email" type="email" autoComplete="email" defaultValue={state.email} required className={field} />
          </label>
        )}
        {state.step === "code" && (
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
              className={`${field} text-center text-2xl font-semibold tracking-[0.3em]`}
            />
          </label>
        )}
        {state.step === "password" && (
          <>
            {/* Aide les gestionnaires de mots de passe à enregistrer le bon compte */}
            <input type="email" name="username" autoComplete="username" value={state.email ?? ""} readOnly hidden />
            <label className="block">
              <span className="eyebrow">Mot de passe</span>
              <input name="password" type={type} autoComplete="new-password" minLength={12} required autoFocus className={field} />
            </label>
            <label className="block">
              <span className="eyebrow">Confirmation</span>
              <input name="confirmation" type={type} autoComplete="new-password" minLength={12} required className={field} />
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm text-paper/70">
              <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} className="size-4 accent-accent" />
              Afficher le mot de passe
            </label>
          </>
        )}
        {state.error && (
          <p role="alert" className="text-sm text-red-400">
            {state.error}
          </p>
        )}
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Un instant…" : state.step === "email" ? "Recevoir un code" : state.step === "code" ? "Valider le code" : "Créer le mot de passe"}
        </Button>
        <div className="flex items-center justify-between gap-4 text-sm">
          {state.step === "code" && (
            <button name="retour" value="1" formNoValidate disabled={pending} className="min-h-11 text-paper/70 underline underline-offset-4 hover:text-paper">
              Redemander un code
            </button>
          )}
          <Link href="/connexion" className="inline-flex min-h-11 items-center text-paper/70 hover:text-paper">
            Retour à la connexion
          </Link>
        </div>
      </form>
    </>
  );
}
