import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/brand/Logo";
import { getSessionUser } from "@/lib/auth";
import { codeEmailFor, maskEmail } from "@/lib/security/login-code";
import { safeNextPath } from "../next-path";
import { CodeForm } from "./CodeForm";

export const metadata: Metadata = { title: "Code de connexion", robots: { index: false } };

export default function CodePage({ searchParams }: PageProps<"/connexion/code">) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <Link href="/" className="flex justify-center" aria-label="Retour au site">
          <Logo size="md" />
        </Link>
        <div className="mt-10 rounded-sm border border-line bg-ink-2 p-8">
          <h1 className="font-display text-lg font-semibold">Code de connexion</h1>
          <Suspense fallback={<p className="mt-1 text-sm text-paper/60">Chargement…</p>}>
            <Code searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

async function Code({ searchParams }: Pick<PageProps<"/connexion/code">, "searchParams">) {
  const next = safeNextPath((await searchParams).next);
  const { user, isAdmin } = await getSessionUser();
  if (!user) redirect("/connexion");
  if (isAdmin) redirect(next ?? "/app");
  const email = await codeEmailFor(user.id);
  if (!email) redirect("/app");
  return (
    <>
      <p className="mt-1 mb-8 text-sm text-paper/60">
        Un code à 6 chiffres vient d&apos;être envoyé à <span className="text-paper">{maskEmail(email)}</span>. Il est valable 10 minutes.
      </p>
      <CodeForm next={next ?? undefined} />
    </>
  );
}
