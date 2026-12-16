import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { LogOut } from "lucide-react";
import { Logo, RMark } from "@/components/brand/Logo";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { codeEmailFor } from "@/lib/security/login-code";
import { signOut } from "./actions";
import { BottomNav, BottomNavStatic, SidebarNav, SidebarNavStatic } from "./AppNav";
import Loading from "./loading";

export const metadata: Metadata = {
  title: { default: "Gestion", template: "%s | REFIT Gestion" },
  robots: { index: false, follow: false },
};

/** Ne rend le contenu qu'après vérification de la session (lecture des cookies → derrière Suspense). */
async function AuthGate({ children }: { children: ReactNode }) {
  const { user, isAdmin } = await getSessionUser();
  if (!user) redirect("/connexion");
  const codeEmail = await codeEmailFor(user.id);
  // Mot de passe accepté mais code non saisi (ou validé il y a plus de 30 jours) : retour à la connexion
  if (!isAdmin && codeEmail) redirect("/connexion");
  if (!isAdmin) return <AccessDenied email={user.email} />;
  return (
    <>
      {!codeEmail && (
        <p className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 sm:px-6 lg:px-7">
          Ce compte n&apos;est protégé que par un mot de passe. Utilisez un accès personnel avec code, puis retirez celui-ci dans{" "}
          <Link href="/app/parametres#acces" className="font-semibold underline underline-offset-2">
            Paramètres
          </Link>
          .
        </p>
      )}
      {children}
    </>
  );
}

function AccessDenied({ email }: { email: string }) {
  return (
    <div className="p-4 sm:p-8">
      <div className="max-w-lg rounded-sm border border-red-200 bg-paper p-6">
        <h1 className="font-display text-lg font-semibold">Accès refusé</h1>
        <p className="mt-2 text-sm text-ink/70">
          Le compte <strong>{email}</strong> est connecté mais n&apos;est pas déclaré comme gérant. Exécutez{" "}
          <code>supabase/create-admin.sql</code> avec cette adresse dans le SQL Editor de Supabase.
        </p>
        <form action={signOut} className="mt-4">
          <button className="text-sm font-semibold text-accent-strong underline">Se déconnecter</button>
        </form>
      </div>
    </div>
  );
}

export default function BackOfficeLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex min-h-dvh flex-1 bg-mist text-ink">
      {/* Barre latérale (ordinateur) */}
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-black/[0.06] bg-paper p-3 text-ink lg:flex">
        <Link href="/app" className="mb-6 flex px-3 pt-3">
          <Logo size="sm" align="start" />
        </Link>
        <nav aria-label="Back-office" className="flex-1">
          <Suspense fallback={<SidebarNavStatic />}>
            <SidebarNav />
          </Suspense>
        </nav>
        <form action={signOut}>
          <button className="w-full rounded-lg px-3 py-2 text-left text-[13.5px] text-ink/55 transition-colors hover:bg-black/[0.04] hover:text-ink">
            Déconnexion
          </button>
        </form>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barre du haut (mobile) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-ink px-4 text-paper lg:hidden">
          <Link href="/app" aria-label="Accueil gestion">
            <RMark className="h-6 w-auto" />
          </Link>
          <form action={signOut}>
            <button aria-label="Déconnexion" className="flex size-10 items-center justify-center text-paper/60">
              <LogOut className="size-5" />
            </button>
          </form>
        </header>

        <main className="flex-1 pb-24 lg:pb-0">
          <Suspense fallback={<Loading />}>
            <AuthGate>{children}</AuthGate>
          </Suspense>
        </main>

        {/* Navigation basse (mobile, utilisable au pouce sur chantier) */}
        <nav
          aria-label="Navigation mobile"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          <Suspense fallback={<BottomNavStatic />}>
            <BottomNav />
          </Suspense>
        </nav>
      </div>
    </div>
  );
}
