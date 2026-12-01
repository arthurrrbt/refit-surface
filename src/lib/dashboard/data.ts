import "server-only";
import { requireUser } from "@/lib/auth";
import { addDays, parisDate, parisToUtc } from "@/lib/booking/time";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { AgentRun, DailyBrief } from "@/lib/agents/data";
import { PERIODS, UNIVERS, type Period, type Univers } from "@/lib/dashboard/labels";

/**
 * Données du tableau de bord de l'espace gérant (site et, plus tard, application mobile via /api/v1).
 * Toutes les définitions des chiffres sont ici, en un seul endroit :
 * - rendez-vous pris : visites / métrages créés sur la période (date de prise du rendez-vous) ;
 * - visites faites : rendez-vous cochés « visite faite » dans le Planning sur la période ;
 * - devis envoyés / signés : date d'envoi / de signature sur la période ; montant signé en HT ;
 * - taux de signature : devis signés ÷ devis envoyés sur la période ;
 * - à encaisser : factures émises ou transmises non soldées (hors période, c'est un état).
 */

type Range = { from: Date; to: Date; prevFrom: Date; prevTo: Date; days: string[]; byMonth: boolean };

/** Période courante et période précédente de même durée (dates de Paris). */
function rangeFor(period: Period): Range {
  const today = parisDate();
  const y = Number(today.slice(0, 4));
  let startDay: string;
  if (period === "7j") startDay = addDays(today, -6);
  else if (period === "30j") startDay = addDays(today, -29);
  else if (period === "mois") startDay = `${today.slice(0, 7)}-01`;
  else startDay = `${y}-01-01`;
  const from = parisToUtc(startDay, "00:00");
  const to = new Date();
  const length = to.getTime() - from.getTime();
  const days: string[] = [];
  for (let d = startDay; d <= today; d = addDays(d, 1)) days.push(d);
  return { from, to, prevFrom: new Date(from.getTime() - length), prevTo: from, days, byMonth: period === "annee" };
}

const inRange = (iso: string | null, from: Date, to: Date) => !!iso && new Date(iso) >= from && new Date(iso) < to;

export type Upcoming = {
  id: string;
  kind: "visite" | "metrage" | "pose" | "autre";
  startsAt: string;
  title: string;
  location: string | null;
  phone: string | null;
  univers: Univers | null;
  bookedOnline: boolean;
};

/** Tableau de bord du site : session du gérant (cookies), lecture soumise aux règles RLS. */
export async function getDashboard(period: Period, univers: Univers | null) {
  await requireUser();
  return loadDashboard(await createClient(), period, univers, { withBrief: true });
}

/**
 * Calcul du tableau de bord à partir d'un client Supabase déjà autorisé.
 * Ne vérifie PAS l'accès : l'appelant doit l'avoir fait (getDashboard pour le site, withUser pour l'API mobile).
 */
export async function loadDashboard(supabase: SupabaseClient, period: Period, univers: Univers | null, opts: { withBrief?: boolean } = {}) {
  const r = rangeFor(period);
  const since = r.prevFrom.toISOString();

  const [events, quotes, leads, invoices, upcoming, toConfirm, brief] = await Promise.all([
    supabase.from("events").select("id, kind, created_at, done_at, booked_online, leads(univers)").in("kind", ["visite", "metrage"]).or(`created_at.gte.${since},done_at.gte.${since}`),
    supabase.from("quotes").select("id, univers, status, sent_at, signed_at, total_ht").or(`sent_at.gte.${since},signed_at.gte.${since}`),
    supabase.from("leads").select("id, univers, created_at").gte("created_at", r.from.toISOString()),
    supabase.from("invoices").select("id, kind, total_ttc, amount_paid, amount_imputed, credited_invoice_id, status, due_at").neq("status", "brouillon"),
    supabase
      .from("events")
      .select("id, kind, starts_at, title, location, booked_online, leads(univers, contacts(phone))")
      .gte("ends_at", new Date().toISOString())
      .neq("kind", "autre")
      .order("starts_at")
      .limit(6),
    supabase.from("events").select("id", { count: "exact", head: true }).in("kind", ["visite", "metrage"]).is("done_at", null).lt("ends_at", new Date().toISOString()),
    // Point du jour des agents : site seulement (journal interne, jamais envoyé à l'application)
    opts.withBrief
      ? supabase.from("agent_runs").select("id, agent, status, output, error, target_id, created_at").eq("agent", "point_du_jour").order("created_at", { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  for (const res of [events, quotes, leads, invoices, upcoming]) if (res.error) throw res.error;

  // Filtre univers (rendez-vous : univers de la demande liée)
  const eventUnivers = (e: { leads: unknown }) => (e.leads as { univers: Univers | null } | null)?.univers ?? null;
  const ev = (events.data ?? []).filter((e) => !univers || eventUnivers(e) === univers);
  const qs = (quotes.data ?? []).filter((q) => !univers || q.univers === univers);

  const count = (from: Date, to: Date) => {
    const appointments = ev.filter((e) => inRange(e.created_at, from, to));
    const sent = qs.filter((q) => inRange(q.sent_at, from, to));
    const signed = qs.filter((q) => inRange(q.signed_at, from, to));
    return {
      appointments: appointments.length,
      online: appointments.filter((e) => e.booked_online).length,
      visitsDone: ev.filter((e) => inRange(e.done_at, from, to)).length,
      sent: sent.length,
      sentAmount: sent.reduce((s, q) => s + Number(q.total_ht), 0),
      signed: signed.length,
      signedAmount: signed.reduce((s, q) => s + Number(q.total_ht), 0),
    };
  };
  const cur = count(r.from, r.to);
  const prev = count(r.prevFrom, r.prevTo);
  const rate = (c: typeof cur) => (c.sent ? c.signed / c.sent : null);

  // À encaisser : factures ouvertes − encaissements − avoirs imputés (même calcul que la page Factures)
  const all = invoices.data ?? [];
  const imputed = new Map<string, number>();
  for (const i of all) if (i.kind === "avoir" && i.credited_invoice_id) imputed.set(i.credited_invoice_id, (imputed.get(i.credited_invoice_id) ?? 0) + Number(i.amount_imputed));
  const open = all
    .filter((i) => i.kind !== "avoir" && (i.status === "emise" || i.status === "transmise"))
    .map((i) => ({ due: i.due_at as string | null, rest: Math.max(Number(i.total_ttc) - Number(i.amount_paid) - (imputed.get(i.id) ?? 0), 0) }))
    .filter((i) => i.rest > 0);
  const today = parisDate();

  // Courbe d'activité : par jour (ou par mois sur l'année)
  const buckets = r.byMonth ? [...new Set(r.days.map((d) => d.slice(0, 7)))] : r.days;
  const keyOf = (iso: string) => (r.byMonth ? parisDate(new Date(iso)).slice(0, 7) : parisDate(new Date(iso)));
  const activity = buckets.map((key) => ({
    key,
    appointments: ev.filter((e) => inRange(e.created_at, r.from, r.to) && keyOf(e.created_at) === key).length,
    signed: qs.filter((q) => inRange(q.signed_at, r.from, r.to) && keyOf(q.signed_at!) === key).length,
  }));

  const byUnivers = (Object.keys(UNIVERS) as Univers[])
    .map((u) => ({ univers: u, count: (leads.data ?? []).filter((l) => l.univers === u).length }))
    .filter((u) => !univers || u.univers === univers);

  return {
    periodLabel: PERIODS[period],
    kpis: {
      signedAmount: { value: cur.signedAmount, prev: prev.signedAmount, count: cur.signed },
      appointments: { value: cur.appointments, prev: prev.appointments, online: cur.online },
      quotesSent: { value: cur.sent, prev: prev.sent, average: cur.sent ? cur.sentAmount / cur.sent : null },
      signRate: { value: rate(cur), prev: rate(prev) },
      toCollect: { value: Math.round(open.reduce((s, i) => s + i.rest, 0) * 100) / 100, open: open.length, overdue: open.filter((i) => i.due && i.due < today).length },
    },
    activity: { byMonth: r.byMonth, points: activity },
    funnel: { appointments: cur.appointments, visitsDone: cur.visitsDone, quotesSent: cur.sent, signed: cur.signed },
    byUnivers,
    upcoming: (upcoming.data ?? []).map((e): Upcoming => {
      const lead = e.leads as unknown as { univers: Univers | null; contacts: { phone: string | null } | null } | null;
      return {
        id: e.id,
        kind: e.kind,
        startsAt: e.starts_at,
        title: e.title,
        location: e.location,
        phone: lead?.contacts?.phone ?? null,
        univers: lead?.univers ?? null,
        bookedOnline: e.booked_online,
      };
    }),
    visitsToConfirm: toConfirm.count ?? 0,
    brief: (brief.data ?? null) as AgentRun<DailyBrief> | null,
  };
}

export type Dashboard = Awaited<ReturnType<typeof loadDashboard>>;
