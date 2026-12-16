import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { ActivationForm } from "./ActivationForm";

export const metadata: Metadata = { title: "Activer mon accès", robots: { index: false } };

export default function ActivationPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <Link href="/" className="flex justify-center" aria-label="Retour au site">
          <Logo size="md" />
        </Link>
        <div className="mt-10 rounded-sm border border-line bg-ink-2 p-8">
          <h1 className="font-display text-lg font-semibold">Première connexion ou mot de passe oublié</h1>
          <ActivationForm />
        </div>
      </div>
    </main>
  );
}
