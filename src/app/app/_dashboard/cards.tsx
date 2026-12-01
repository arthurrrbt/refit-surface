import type { ReactNode } from "react";
import Link from "next/link";
import type { Upcoming } from "@/lib/dashboard/data";
import { UNIVERS, type Univers } from "@/lib/dashboard/labels";
import { formatDelta, type Delta } from "./delta";

export const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const TZ = "Europe/Paris";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`min-w-0 rounded-xl border border-black/[0.06] bg-paper p-4 ${className}`}>{children}</section>;
}

export function CardTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <h2 className="text-[13px] text-ink/55">{children}</h2>
      {action}
    </div>
  );
}

function DeltaPill({ delta }: { delta: Delta | null }) {
  if (!delta) return null;
  const tone = { up: "bg-emerald-50 text-emerald-700", down: "bg-orange-50 text-orange-700", flat: "bg-black/[0.04] text-ink/55" }[delta.tone];
  return <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${tone}`}>{delta.text}</span>;
}

/** Tuile de chiffre clé : libellé, pastille d'évolution, valeur en chiffres fixes, précision. */
export function Kpi({
  label,
  value,
  note,
  delta,
  href,
}: {
  label: string;
  value: string;
  note: string;
  delta?: { current: number | null; previous: number | null; mode: "percent" | "points" };
  href?: string;
}) {
  const d = delta ? formatDelta(delta.current, delta.previous, delta.mode) : null;
  const body = (
    <>
      <div className="flex items-center justify-between gap-2 text-[13px] text-ink/55">
        <span>{label}</span>
        <DeltaPill delta={d} />
      </div>
      <p className="mt-2.5 font-mono text-2xl tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-ink/50">{note}</p>
    </>
  );
  return (
    <Card className={href ? "transition-colors hover:border-black/15" : ""}>
      {href ? (
        <Link href={href} className="block">
          {body}
        </Link>
      ) : (
        body
      )}
    </Card>
  );
}

/** Transformation : du rendez-vous à la signature (une barre par étape, part de la première étape). */
export function Funnel({ steps }: { steps: { label: string; value: number }[] }) {
  const first = steps[0]?.value ?? 0;
  const overall = first ? Math.round(((steps.at(-1)?.value ?? 0) / first) * 100) : null;
  return (
    <Card>
      <CardTitle
        action={
          <div className="text-right">
            <p className="text-[11px] text-ink/50">Taux global</p>
            <p className="font-mono text-xl tabular-nums">{overall === null ? "—" : `${overall} %`}</p>
          </div>
        }
      >
        Transformation
        <span className="mt-1 block text-[13px] text-ink">Du rendez-vous à la signature</span>
      </CardTitle>
      {first === 0 ? (
        <Empty>Aucun rendez-vous sur la période.</Empty>
      ) : (
        <div className="mt-4 grid h-40 grid-cols-4 items-end gap-2" role="list">
          {steps.map((s) => {
            const share = Math.round((s.value / first) * 100);
            return (
              <div key={s.label} role="listitem" className="group relative flex h-full flex-col justify-end">
                <span className="mb-1 font-mono text-[11px] text-ink/50 tabular-nums">{share} %</span>
                <div className="rounded-t-[4px] bg-accent transition-opacity group-hover:opacity-80" style={{ height: `${Math.max(share, 2)}%` }} />
                <span className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] text-paper group-hover:block">
                  {s.label} : {s.value}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {first > 0 && (
        <div className="mt-2 grid grid-cols-4 gap-2 text-[11px] leading-tight text-ink/55">
          {steps.map((s) => (
            <span key={s.label}>
              {s.label} <span className="font-mono text-ink tabular-nums">{s.value}</span>
            </span>
          ))}
        </div>
      )}
    </Card>
  );
}

/** Demandes reçues par univers : une barre par univers, proportionnelle au nombre de demandes. */
export function UniversCard({ rows }: { rows: { univers: Univers; count: number }[] }) {
  const max = Math.max(...rows.map((r) => r.count), 0);
  return (
    <Card>
      <CardTitle>Demandes par univers</CardTitle>
      {max === 0 ? (
        <Empty>Aucune demande sur la période.</Empty>
      ) : (
        <ul className="mt-3">
          {rows.map((r) => (
            <li key={r.univers} className="border-t border-black/[0.05] py-2 first:border-t-0">
              <div className="flex justify-between text-[13px]">
                <span>{UNIVERS[r.univers]}</span>
                <span className="font-mono tabular-nums">{r.count}</span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-black/[0.05]">
                <div className="h-full rounded-full bg-accent" style={{ width: `${(r.count / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const dayShort = (iso: string) => {
  const d = new Intl.DateTimeFormat("fr-CA", { timeZone: TZ }).format(new Date(iso));
  const today = new Intl.DateTimeFormat("fr-CA", { timeZone: TZ }).format(new Date());
  const tomorrow = new Intl.DateTimeFormat("fr-CA", { timeZone: TZ }).format(new Date(Date.now() + 864e5));
  if (d === today) return "Auj.";
  if (d === tomorrow) return "Dem.";
  return new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, weekday: "short", day: "numeric" }).format(new Date(iso));
};
const time = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const kindLabel = { visite: "Visite", metrage: "Visite & métrage", pose: "Pose", autre: "Autre" };

/** Prochains rendez-vous, avec appel et itinéraire en un geste (usage sur chantier). */
export function UpcomingCard({ events, toConfirm }: { events: Upcoming[]; toConfirm: number }) {
  return (
    <Card>
      <CardTitle
        action={
          <Link href="/app/planning" className="rounded-md border border-black/[0.08] px-2.5 py-1 text-xs hover:bg-black/[0.03]">
            Planning
          </Link>
        }
      >
        Prochains rendez-vous
      </CardTitle>
      {toConfirm > 0 && (
        <Link href="/app/planning#a-confirmer" className="mt-3 block rounded-lg bg-orange-50 px-3 py-2 text-[13px] text-orange-800 hover:bg-orange-100">
          {toConfirm} visite{toConfirm > 1 ? "s" : ""} passée{toConfirm > 1 ? "s" : ""} à confirmer →
        </Link>
      )}
      {events.length === 0 ? (
        <Empty>Aucun rendez-vous à venir.</Empty>
      ) : (
        <ul className="mt-2">
          {events.map((e, i) => (
            <li key={e.id} className="grid grid-cols-[52px_1fr] items-center gap-x-3 gap-y-2 border-t border-black/[0.05] py-2.5 first:border-t-0 sm:grid-cols-[52px_1fr_auto]">
              <div className="font-mono text-sm tabular-nums">
                {time.format(new Date(e.startsAt))}
                <span className="block font-sans text-[11px] text-ink/50">{dayShort(e.startsAt)}</span>
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold">
                  {e.title}
                  {e.univers && <span className="ml-1.5 rounded bg-accent/10 px-1.5 py-px text-[11px] font-semibold text-accent-strong">{UNIVERS[e.univers]}</span>}
                </p>
                <p className="truncate text-xs text-ink/50">
                  {kindLabel[e.kind]}
                  {e.location ? ` · ${e.location}` : ""}
                  {e.bookedOnline ? " · réservé en ligne" : ""}
                </p>
              </div>
              <div className="col-span-2 flex gap-1.5 sm:col-span-1">
                {e.phone && (
                  <a href={`tel:${e.phone.replace(/\s/g, "")}`} className="flex-1 rounded-md border border-black/[0.08] px-2.5 py-1.5 text-center text-xs hover:bg-black/[0.03]">
                    Appeler
                  </a>
                )}
                {e.location && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(e.location)}`}
                    target="_blank"
                    rel="noreferrer"
                    className={`flex-1 rounded-md px-2.5 py-1.5 text-center text-xs ${i === 0 ? "bg-ink text-paper hover:bg-ink-3" : "border border-black/[0.08] hover:bg-black/[0.03]"}`}
                  >
                    Itinéraire
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="mt-6 mb-4 text-center text-[13px] text-ink/45">{children}</p>;
}
