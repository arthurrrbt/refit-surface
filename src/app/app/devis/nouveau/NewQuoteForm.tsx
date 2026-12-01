"use client";

import { useActionState, useState, type ComponentProps } from "react";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";
import { PendingButton } from "../../agents/ui";
import { createQuoteDirect, type NewQuoteState } from "../actions";

const field = "mt-1 block w-full rounded-sm border border-ink/15 bg-paper px-3 py-2 text-sm focus:border-accent focus:outline-none";

const UNIVERS = [
  ["home", "Cuisine & intérieur"],
  ["glass", "Vitrage (films)"],
  ["pro", "Professionnels (commerce, hôtel, bureaux)"],
  ["boat", "Bateau"],
  ["van", "Van / camping-car"],
] as const;

const SOURCES = [
  ["telephone", "Appel téléphonique"],
  ["recommandation", "Recommandation"],
  ["prospection", "Prospection"],
  ["salon", "Salon / événement"],
  ["site", "Site internet"],
  ["autre", "Autre"],
] as const;

/** Client du nouveau devis : particulier ou professionnel, coordonnées, univers et origine du contact. */
export function NewQuoteForm() {
  const [state, action] = useActionState<NewQuoteState, FormData>(createQuoteDirect, {});
  const [kind, setKind] = useState<"particulier" | "professionnel">("particulier");
  const input = (name: string, label: string, extra: ComponentProps<"input"> = {}, span = "") => (
    <label className={`text-xs font-semibold ${span}`}>
      {label}
      <input name={name} className={field} {...extra} />
    </label>
  );

  return (
    <form action={action} className="grid gap-3 rounded-sm bg-paper p-5 shadow-sm sm:grid-cols-6">
      <label className="text-xs font-semibold sm:col-span-2">
        Type de client
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={field}>
          <option value="particulier">Particulier</option>
          <option value="professionnel">Professionnel</option>
        </select>
      </label>
      {kind === "professionnel" ? input("company", "Société / établissement", { autoComplete: "organization" }, "sm:col-span-4") : <div className="hidden sm:col-span-4 sm:block" />}
      {input("first_name", "Prénom", { autoComplete: "off" }, "sm:col-span-3")}
      {input("last_name", kind === "professionnel" ? "Nom du contact" : "Nom", { autoComplete: "off" }, "sm:col-span-3")}
      {input("phone", "Téléphone", { type: "tel", autoComplete: "off" }, "sm:col-span-3")}
      {input("email", "E-mail (pour envoyer le devis à signer)", { type: "email", autoComplete: "off" }, "sm:col-span-3")}
      <label className="text-xs font-semibold sm:col-span-6">
        Adresse du chantier
        <AddressAutocomplete name="address" defaultValue="" fill={{ postcode: "postal_code", city: "city" }} tone="light" className={field} />
      </label>
      {input("postal_code", "Code postal", { inputMode: "numeric" }, "sm:col-span-2")}
      {input("city", "Ville", {}, "sm:col-span-4")}
      <label className="text-xs font-semibold sm:col-span-3">
        Univers du projet
        <select name="univers" defaultValue="" required className={field}>
          <option value="" disabled>
            Choisir…
          </option>
          {UNIVERS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-semibold sm:col-span-3">
        Origine du contact
        <select name="source" defaultValue="telephone" className={field}>
          {SOURCES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-ink/60 sm:col-span-6">
        Si un client a déjà cette adresse e-mail, sa fiche est réutilisée (ses informations existantes ne sont pas remplacées). Le client est aussi ajouté aux
        Prospects.
      </p>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-6">
        <PendingButton variant="primary" pendingLabel="Création…">
          Créer le devis
        </PendingButton>
        {state.error && (
          <p role="alert" className="text-sm text-red-600">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}
