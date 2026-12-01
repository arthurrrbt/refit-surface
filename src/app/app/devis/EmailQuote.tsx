"use client";

import { useState, useTransition } from "react";
import { Loader2, Mail, Send, X } from "lucide-react";
import { emailQuote, previewQuoteEmail, type QuoteEmailPreview } from "./actions";

/**
 * Envoi du devis par e-mail : aperçu exact du message (personnalisé avec le devis), message modifiable,
 * puis « Confirmer ». mode « issue » : le devis est émis (numéro, PDF, lien de signature) au moment de l'envoi.
 */
export function EmailQuote({ quoteId, mode }: { quoteId: string; mode: "issue" | "resend" }) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<Extract<QuoteEmailPreview, { ok: true }> | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [sending, startSending] = useTransition();

  function load(text: string | null) {
    setError(null);
    startLoading(async () => {
      const p = await previewQuoteEmail(quoteId, text);
      if (!p.ok) {
        setError(p.error);
        setPreview(null);
        return;
      }
      setPreview(p);
      setMessage(p.message);
    });
  }

  function confirm() {
    setError(null);
    startSending(async () => {
      const r = await emailQuote(quoteId, message);
      if (r.ok) {
        setSent(r.to);
        setOpen(false);
      } else setError(r.error);
    });
  }

  const label = mode === "issue" ? "Émettre et envoyer par e-mail" : "Envoyer par e-mail";

  if (!open) {
    return (
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setSent(null);
            load(null);
          }}
          className="inline-flex items-center gap-2 rounded-sm bg-ink px-4 py-2.5 text-sm font-semibold text-paper hover:bg-ink-3"
        >
          <Mail className="size-4" /> {label}
        </button>
        {sent && <p className="text-sm text-emerald-700">E-mail envoyé à {sent}, avec le devis en PDF et le lien de signature.</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    );
  }

  return (
    <section className="space-y-3 rounded-sm border border-accent/30 bg-paper p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display font-semibold">Aperçu de l&apos;e-mail</h3>
          {preview && (
            <p className="mt-1 text-sm text-ink/70">
              À : <strong className="text-ink">{preview.to}</strong> · Objet : {preview.subject}
            </p>
          )}
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Fermer l'aperçu" className="p-1 text-ink/50 hover:text-ink">
          <X className="size-5" />
        </button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <label className="block text-xs font-semibold">
        Votre message (modifiable)
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onBlur={() => preview && load(message)}
          rows={4}
          maxLength={2000}
          className="mt-1 block w-full rounded-sm border border-ink/15 bg-paper px-3 py-2 text-sm font-normal focus:border-accent focus:outline-none"
        />
      </label>
      <p className="text-xs text-ink/55">
        L&apos;aperçu se met à jour quand vous quittez le champ. Le devis est joint en PDF.
        {mode === "issue" && " Le numéro définitif et le lien de signature sont ajoutés au moment de l'envoi."}
      </p>

      <div className="relative overflow-hidden rounded-sm border border-ink/10 bg-mist">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-paper/60">
            <Loader2 className="size-5 animate-spin text-ink/50" />
          </div>
        )}
        {preview ? (
          // Cadre isolé, sans script : affiche l'e-mail exactement comme le client le recevra
          <iframe title="Aperçu de l'e-mail du devis" srcDoc={preview.html} sandbox="" className="h-[560px] w-full bg-paper" />
        ) : (
          <div className="h-40" />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={confirm}
          disabled={!preview || sending || loading}
          className="inline-flex items-center gap-2 rounded-sm bg-accent px-4 py-2.5 text-sm font-semibold text-ink disabled:opacity-50"
        >
          {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          {mode === "issue" ? "Confirmer : émettre et envoyer" : "Confirmer l'envoi"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-ink/60 hover:text-ink">
          Annuler
        </button>
      </div>
    </section>
  );
}
