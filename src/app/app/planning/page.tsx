import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarDays, Check, Globe, MapPin, Trash2 } from "lucide-react";
import { ConfirmSubmit } from "@/components/ui/ConfirmSubmit";
import { site } from "@/content/site";
import { eventKindLabels } from "@/lib/booking/config";
import { formatDayLong, formatTime, parisDate, parisToUtc } from "@/lib/booking/time";
import { env } from "@/lib/env";
import { getGoogleCalendarStatus } from "@/lib/google/calendar";
import { getUpcomingEvents, getVisitsToConfirm, type PlanningEvent } from "@/lib/planning";
import { CopyButton } from "../agents/ui";
import Loading from "../loading";
import { EventWeather } from "../LiveData";
import { PageHeader } from "../ModulePlaceholder";
import { deleteEvent, setVisitDone } from "./actions";
import { EventForm } from "./EventForm";
import { SyncGoogleButton } from "./SyncGoogleButton";

export const metadata: Metadata = { title: "Planning" };

const kindStyles = {
  visite: "bg-sky-100 text-sky-800",
  metrage: "bg-accent/15 text-accent-strong",
  pose: "bg-emerald-100 text-emerald-800",
  autre: "bg-ink/10 text-ink/60",
};

export default function PlanningPage() {
  return (
    <>
      <PageHeader title="Planning">Visites, métrages, poses et indisponibilités des 60 prochains jours.</PageHeader>
      <Suspense fallback={<Loading />}>
        <Planning />
      </Suspense>
    </>
  );
}

async function Planning() {
  const [days, google, toConfirm] = await Promise.all([getUpcomingEvents(), getGoogleCalendarStatus(), getVisitsToConfirm()]);
  const today = parisDate();
  const icsToken = env("PLANNING_ICS_TOKEN");
  // Avant le lancement, le domaine définitif ne sert pas encore le site : on donne l'adresse réellement consultée
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const origin = site.launched || !host ? site.url : `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
  const icsUrl = icsToken ? `${origin}/api/planning/ics?token=${icsToken}` : null;

  return (
    <div className="space-y-6 p-4 sm:p-8">
      <EventForm today={today} />

      {toConfirm.length > 0 && (
        <section id="a-confirmer" className="rounded-sm border border-orange-200 bg-orange-50 p-4 text-sm">
          <h2 className="font-display font-semibold text-orange-900">Visites passées à confirmer</h2>
          <p className="mt-1 text-orange-900/70">Cochez celles qui ont eu lieu : elles comptent dans la transformation du tableau de bord.</p>
          <ul className="mt-3 space-y-2">
            {toConfirm.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-sm bg-paper px-3 py-2">
                <span>
                  <span className="font-semibold first-letter:uppercase">{formatDayLong.format(new Date(e.starts_at))}</span>
                  <span className="text-ink/60"> · {formatTime.format(new Date(e.starts_at))} · {e.title}</span>
                </span>
                <VisitDoneButton event={e} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {days.length ? (
        <ol className="space-y-5">
          {days.map(({ date, events }) => (
            <li key={date}>
              <h2 className="font-display font-semibold first-letter:uppercase">
                {date === today ? "Aujourd'hui — " : ""}
                {formatDayLong.format(parisToUtc(date, "12:00"))}
              </h2>
              <ul className="mt-2 space-y-2">
                {events.map((e) => (
                  <li key={e.id} className="flex items-start gap-3 rounded-sm bg-paper p-4 text-sm shadow-sm">
                    <span className="w-24 shrink-0 font-semibold tabular-nums">
                      {formatTime.format(new Date(e.starts_at))}–{formatTime.format(new Date(e.ends_at))}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${kindStyles[e.kind]}`}>{eventKindLabels[e.kind]}</span>
                        {e.booked_online && (
                          <span className="inline-flex items-center gap-1 text-xs text-ink/60">
                            <Globe className="size-3" /> réservé en ligne
                          </span>
                        )}
                      </div>
                      <p className="mt-1 font-medium">
                        {e.lead_id ? (
                          <Link href={`/app/prospects/${e.lead_id}`} className="underline">
                            {e.title}
                          </Link>
                        ) : (
                          e.title
                        )}
                      </p>
                      {e.location && (
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.location)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-ink/60 hover:text-ink"
                        >
                          <MapPin className="size-3.5" /> {e.location}
                        </a>
                      )}
                      {e.location && (
                        <Suspense fallback={null}>
                          <EventWeather location={e.location} date={date} />
                        </Suspense>
                      )}
                      {e.notes && <p className="mt-1 whitespace-pre-line text-ink/60">{e.notes}</p>}
                    </div>
                    {(e.kind === "visite" || e.kind === "metrage") && new Date(e.starts_at) <= new Date() && <VisitDoneButton event={e} />}
                    <form action={deleteEvent}>
                      <input type="hidden" name="id" value={e.id} />
                      <ConfirmSubmit message={`Supprimer « ${e.title} » du planning ?`}>
                        <Trash2 className="size-4" />
                        <span className="sr-only">Supprimer</span>
                      </ConfirmSubmit>
                    </form>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      ) : (
        <div className="flex flex-col items-center rounded-sm bg-paper p-10 text-center text-ink/60 shadow-sm">
          <CalendarDays className="size-8 text-ink/30" />
          <p className="mt-3">Rien de prévu pour l&apos;instant.</p>
        </div>
      )}

      <section className="rounded-sm bg-paper p-5 text-sm shadow-sm">
        <h2 className="font-display font-semibold">Voir ce planning dans Outlook ou Google Agenda</h2>
        {icsUrl ? (
          <>
            <p className="mt-2 text-ink/60">
              Dans Outlook : <em>Ajouter un calendrier → À partir d&apos;Internet</em>. Dans Google Agenda (ordinateur) :{" "}
              <em>Autres agendas → + → À partir de l&apos;URL</em>. Collez cette adresse : le planning s&apos;y met à jour
              automatiquement (Google le relit toutes les quelques heures). Gardez cette adresse privée.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <code className="max-w-full truncate rounded-sm bg-mist px-2 py-1.5 text-xs">{icsUrl}</code>
              <CopyButton text={icsUrl} />
            </div>
          </>
        ) : (
          <p className="mt-2 text-ink/60">Ajoutez PLANNING_ICS_TOKEN dans la configuration pour activer l&apos;abonnement.</p>
        )}
      </section>

      {/* Agenda Google : une panne doit se voir ici, sinon le site proposerait des créneaux déjà pris */}
      <section className="rounded-sm bg-paper p-5 text-sm shadow-sm">
        <h2 className="font-display font-semibold">Agenda Google</h2>
        <p className="mt-2 text-ink/70">
          {google.state === "off" &&
            "Non branché : les créneaux en ligne ne tiennent compte que de ce planning (guide : docs/agenda-google.md, gratuit, sans Google Cloud)."}
          {google.state === "ok" &&
            `Branché à « ${google.calendar} » : ce planning y est recopié à chaque modification, et vos heures occupées dans Google sont retirées des créneaux proposés en ligne.`}
          {google.state === "error" && (
            <span className="font-semibold text-red-700">
              Erreur : {google.message}. Les créneaux en ligne ne tiennent plus compte de votre agenda Google.
            </span>
          )}
        </p>
        {google.state !== "off" && <SyncGoogleButton />}
      </section>
    </div>
  );
}

/** Case « Visite faite » : cochée, la visite compte dans la transformation du tableau de bord. */
function VisitDoneButton({ event }: { event: PlanningEvent }) {
  const done = Boolean(event.done_at);
  return (
    <form action={setVisitDone}>
      <input type="hidden" name="id" value={event.id} />
      <input type="hidden" name="done" value={done ? "0" : "1"} />
      <button
        aria-pressed={done}
        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
          done ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100" : "border-ink/15 bg-paper text-ink/70 hover:bg-mist"
        }`}
      >
        <span className={`flex size-4 items-center justify-center rounded-[4px] border ${done ? "border-emerald-600 bg-emerald-600 text-paper" : "border-ink/30"}`}>
          {done && <Check className="size-3" />}
        </span>
        Visite faite
      </button>
    </form>
  );
}
