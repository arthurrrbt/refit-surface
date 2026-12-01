"use client";

import { usePathname, useRouter } from "next/navigation";
import { PERIODS, UNIVERS, type Period, type Univers } from "@/lib/dashboard/labels";

/** Filtres du tableau de bord : période (onglets) et univers (liste). Ils sont gardés dans l'adresse de la page. */
export function Filters({ period, univers }: { period: Period; univers: Univers | null }) {
  const router = useRouter();
  const pathname = usePathname();

  function go(next: { period?: Period; univers?: Univers | null }) {
    const q = new URLSearchParams();
    const p = next.period ?? period;
    const u = next.univers === undefined ? univers : next.univers;
    if (p !== "30j") q.set("periode", p);
    if (u) q.set("univers", u);
    router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false });
  }

  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
      <div role="tablist" aria-label="Période" className="flex rounded-lg border border-black/[0.07] bg-paper p-0.5">
        {(Object.keys(PERIODS) as Period[]).map((p) => (
          <button
            key={p}
            role="tab"
            aria-selected={p === period}
            onClick={() => go({ period: p })}
            className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] transition-colors ${
              p === period ? "bg-ink text-paper" : "text-ink/60 hover:bg-black/[0.04] hover:text-ink"
            }`}
          >
            {PERIODS[p]}
          </button>
        ))}
      </div>
      <select
        aria-label="Univers"
        value={univers ?? ""}
        onChange={(e) => go({ univers: (e.target.value || null) as Univers | null })}
        className="rounded-lg border border-black/[0.07] bg-paper px-3 py-1.5 text-[13px]"
      >
        <option value="">Tous les univers</option>
        {(Object.keys(UNIVERS) as Univers[]).map((u) => (
          <option key={u} value={u}>
            {UNIVERS[u]}
          </option>
        ))}
      </select>
    </div>
  );
}
