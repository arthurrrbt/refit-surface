import { Suspense } from "react";
import { getDashboard } from "@/lib/dashboard/data";
import { isPeriod, isUnivers } from "@/lib/dashboard/labels";
import { ActivityChart } from "./_dashboard/ActivityChart";
import { Card, CardTitle, Empty, euros, Funnel, Kpi, UniversCard, UpcomingCard } from "./_dashboard/cards";
import { Filters } from "./_dashboard/Filters";
import { BriefCard } from "./agents/components";
import Loading from "./loading";

export default function DashboardPage({ searchParams }: PageProps<"/app">) {
  return (
    <Suspense fallback={<Loading />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: Pick<PageProps<"/app">, "searchParams">) {
  const sp = await searchParams;
  const period = isPeriod(sp.periode) ? sp.periode : "30j";
  const univers = isUnivers(sp.univers) ? sp.univers : null;
  const d = await getDashboard(period, univers);
  const k = d.kpis;
  const rate = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)} %`);
  const noActivity = d.activity.points.every((p) => p.appointments === 0 && p.signed === 0);
  const totals = d.activity.points.reduce((s, p) => ({ a: s.a + p.appointments, s: s.s + p.signed }), { a: 0, s: 0 });

  return (
    <div className="flex flex-col gap-3 p-4 sm:p-6 lg:p-7">
      <div className="flex flex-col gap-3 pb-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Vue d&apos;ensemble</h1>
        <Filters period={period} univers={univers} />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="col-span-2 lg:col-span-1">
          <Kpi
            label="Devis signés"
            value={euros.format(k.signedAmount.value)}
            note={`${k.signedAmount.count} devis · montant HT`}
            delta={{ current: k.signedAmount.value, previous: k.signedAmount.prev, mode: "percent" }}
            href="/app/devis"
          />
        </div>
        <Kpi
          label="Rendez-vous pris"
          value={String(k.appointments.value)}
          note={`dont ${k.appointments.online} réservé${k.appointments.online > 1 ? "s" : ""} en ligne`}
          delta={{ current: k.appointments.value, previous: k.appointments.prev, mode: "percent" }}
          href="/app/planning"
        />
        <Kpi
          label="Devis envoyés"
          value={String(k.quotesSent.value)}
          note={k.quotesSent.average === null ? "aucun sur la période" : `montant moyen ${euros.format(k.quotesSent.average)}`}
          delta={{ current: k.quotesSent.value, previous: k.quotesSent.prev, mode: "percent" }}
          href="/app/devis"
        />
        <Kpi label="Taux de signature" value={rate(k.signRate.value)} note="devis envoyés → signés" delta={{ current: k.signRate.value, previous: k.signRate.prev, mode: "points" }} />
        <Kpi
          label="À encaisser"
          value={euros.format(k.toCollect.value)}
          note={k.toCollect.open ? `${k.toCollect.open} facture${k.toCollect.open > 1 ? "s" : ""} ouverte${k.toCollect.open > 1 ? "s" : ""}${k.toCollect.overdue ? ` · ${k.toCollect.overdue} en retard` : ""}` : "aucune facture ouverte"}
          href="/app/factures"
        />
      </div>

      {/* Sur téléphone, les prochains rendez-vous passent avant les graphiques */}
      <div className="order-3 grid gap-3 lg:order-none lg:grid-cols-[1.55fr_1fr]">
        <Card>
          <CardTitle
            action={
              <div className="flex gap-5 text-right">
                <div>
                  <p className="text-[11px] text-ink/50">
                    <span className="mr-1.5 inline-block size-2 rounded-full bg-accent" />
                    Rendez-vous
                  </p>
                  <p className="font-mono text-xl tabular-nums">{totals.a}</p>
                </div>
                <div>
                  <p className="text-[11px] text-ink/50">
                    <span className="mr-1.5 inline-block size-2 rounded-full bg-[#a9acaf]" />
                    Devis signés
                  </p>
                  <p className="font-mono text-xl tabular-nums">{totals.s}</p>
                </div>
              </div>
            }
          >
            Activité
            <span className="mt-1 block text-[13px] text-ink">{d.periodLabel}</span>
          </CardTitle>
          {noActivity ? <Empty>Pas encore d&apos;activité sur la période.</Empty> : <ActivityChart points={d.activity.points} byMonth={d.activity.byMonth} />}
        </Card>
        <Funnel
          steps={[
            { label: "Rendez-vous", value: d.funnel.appointments },
            { label: "Visites faites", value: d.funnel.visitsDone },
            { label: "Devis envoyés", value: d.funnel.quotesSent },
            { label: "Signés", value: d.funnel.signed },
          ]}
        />
      </div>

      <div className="order-2 grid gap-3 lg:order-none lg:grid-cols-[1fr_1fr_1.25fr]">
        <div className="order-3 lg:order-1">
          <BriefCard run={d.brief} />
        </div>
        <div className="order-2">
          <UniversCard rows={d.byUnivers} />
        </div>
        <div className="order-1 lg:order-3">
          <UpcomingCard events={d.upcoming} toConfirm={d.visitsToConfirm} />
        </div>
      </div>
    </div>
  );
}
