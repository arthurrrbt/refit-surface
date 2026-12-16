import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/brand/Logo";
import { getSessionUser } from "@/lib/auth";
import { codeEmailFor } from "@/lib/security/login-code";
import { checkAuthorizeParams } from "@/lib/mcp/oauth";
import { LoginForm } from "../../connexion/LoginForm";
import { Consent } from "./Consent";

export const metadata: Metadata = { title: "Autoriser Claude", robots: { index: false, follow: false } };

/**
 * Autorisation du connecteur Claude (OAuth) : le gérant se connecte avec son compte REFIT habituel,
 * puis accepte ou refuse que Claude accède à son espace.
 */
export default function AuthorizePage({ searchParams }: PageProps<"/oauth/authorize">) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="flex justify-center">
          <Logo size="md" />
        </div>
        <div className="mt-10 rounded-sm border border-line bg-ink-2 p-8">
          <Suspense fallback={<p className="text-sm text-paper/60">Chargement…</p>}>
            <Authorize searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

async function Authorize({ searchParams }: Pick<PageProps<"/oauth/authorize">, "searchParams">) {
  const params = await searchParams;
  const req = checkAuthorizeParams(params);
  // Paramètres invalides : on n'envoie JAMAIS le navigateur vers l'adresse de retour fournie (elle n'est pas fiable)
  if ("error" in req) {
    return (
      <>
        <h1 className="font-display text-lg font-semibold">Demande refusée</h1>
        <p className="mt-2 text-sm text-paper/60">{req.error}</p>
      </>
    );
  }
  const query = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => typeof e[1] === "string")).toString();
  const { user, isAdmin } = await getSessionUser();

  if (!user || !isAdmin) {
    // Mot de passe accepté mais code pas encore saisi : ce n'est pas un refus, la connexion est à reprendre
    const refused = user && !(await codeEmailFor(user.id));
    return (
      <>
        <h1 className="font-display text-lg font-semibold">Connecter Claude à REFIT</h1>
        <p className="mt-1 mb-8 text-sm text-paper/60">Connectez-vous avec votre compte gérant pour continuer.</p>
        {refused && <p className="mb-4 text-sm text-red-400">Ce compte n&apos;est pas gérant.</p>}
        <LoginForm next={`/oauth/authorize?${query}`} />
      </>
    );
  }

  return (
    <>
      <h1 className="font-display text-lg font-semibold">Autoriser Claude ?</h1>
      <p className="mt-2 text-sm text-paper/70">
        Claude demande l&apos;accès à votre espace REFIT Surface (<span className="text-paper">{user.email}</span>) :
      </p>
      <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm text-paper/70">
        <li>lire vos chiffres, rendez-vous, demandes, devis, factures et chantiers ;</li>
        <li>cocher une visite faite et ajouter un rendez-vous au planning, uniquement après votre approbation dans Claude.</li>
      </ul>
      <p className="mt-4 text-xs text-paper/50">Vous pourrez retirer cet accès à tout moment dans Claude (Réglages → Connecteurs).</p>
      <Consent query={query} />
    </>
  );
}
