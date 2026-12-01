import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "../../ModulePlaceholder";
import { NewQuoteForm } from "./NewQuoteForm";

export const metadata: Metadata = { title: "Nouveau devis" };

export default function NewQuotePage() {
  return (
    <>
      <PageHeader title="Nouveau devis">Saisissez le client, puis composez le devis (revêtements du catalogue, main d&apos;œuvre, déplacement, lignes libres).</PageHeader>
      <div className="space-y-3 p-4 sm:p-8">
        <Link href="/app/devis" className="text-sm text-ink/60 hover:text-ink">
          ← Retour aux devis
        </Link>
        <NewQuoteForm />
      </div>
    </>
  );
}
