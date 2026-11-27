import "server-only";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Agenda Google du gérant, via un petit script Google Apps Script déployé dans SON compte Google
 * (gratuit, sans Google Cloud ni clé). Code du script : docs/agenda-google-apps-script.gs ; guide : docs/agenda-google.md.
 *   - le planning du site est recopié instantanément dans l'agenda (création, modification, suppression) ;
 *   - les heures occupées de l'agenda sont retirées des créneaux proposés en ligne.
 * Variables : GOOGLE_AGENDA_URL (adresse /exec du script) et GOOGLE_AGENDA_SECRET (même code que dans le script).
 * Sans elles, ce module est inactif et le site fonctionne comme avant.
 */

const BUSY_TIMEOUT_MS = 4000; // page publique : on n'attend pas plus (Apps Script répond en 1 à 3 s)
const SYNC_TIMEOUT_MS = 25_000; // recopie en arrière-plan : le script crée les événements un par un
const BUSY_TTL_MS = 60_000; // heures occupées gardées 60 s : une rafale de visites ne fait qu'un appel
const FAILURE_TTL_MS = 30_000; // après un échec, on ne réessaie pas avant 30 s (le script lent ne ralentit pas chaque visite)
// Fenêtre de recopie : 3 ans en arrière (durée de conservation annoncée : une suppression sur le site est répercutée,
// et le script efface ses propres événements plus anciens), 6 mois en avant
const SYNC_PAST_DAYS = 3 * 365;
const SYNC_FUTURE_DAYS = 180;
const SYNC_MAX_EVENTS = 1000;

type Config = { url: string; secret: string };
type Busy = [number, number][];

function config(): Config | null {
  const url = env("GOOGLE_AGENDA_URL");
  const secret = env("GOOGLE_AGENDA_SECRET");
  return url && secret && url.startsWith("https://script.google.com/") ? { url, secret } : null;
}

/** Appel du script : le code secret part dans le corps (jamais dans l'URL). Lève une erreur lisible. */
async function call<T>(c: Config, action: string, payload: Record<string, unknown> = {}, timeoutMs = BUSY_TIMEOUT_MS): Promise<T> {
  const res = await fetch(c.url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" }, // évite la pré-requête que Apps Script ne gère pas
    body: JSON.stringify({ secret: c.secret, action, ...payload }),
    redirect: "follow", // Apps Script répond par une redirection vers le résultat
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`le script Google a répondu ${res.status}`);
  const text = await res.text();
  let data: { ok: boolean; error?: string } & T;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("réponse illisible : vérifiez que le script est déployé en « Application Web », accès « Tout le monde »");
  }
  if (!data.ok) throw new Error(data.error === "unauthorized" ? "code secret différent entre Vercel et le script" : (data.error ?? "erreur du script"));
  return data;
}

let busyCache: { at: number; from: number; to: number; busy: Busy } | null = null;
let lastFailureAt = 0;
let busyInFlight: Promise<Busy> | null = null;

/**
 * Plages occupées de l'agenda Google (hors événements recopiés depuis le site), en millisecondes [début, fin].
 * `fresh` : ignore le cache (validation d'une réservation). En cas d'erreur : liste vide + journal ; les créneaux
 * restent calculés sur le planning du site et la panne s'affiche sur la page Planning (getGoogleCalendarStatus).
 */
export async function getGoogleBusy(from: Date, to: Date, { fresh = false } = {}): Promise<Busy> {
  const c = config();
  if (!c) return [];
  const cached = busyCache;
  if (!fresh && cached && Date.now() - cached.at < BUSY_TTL_MS && cached.from <= from.getTime() && cached.to >= to.getTime()) {
    return cached.busy;
  }
  if (!fresh && Date.now() - lastFailureAt < FAILURE_TTL_MS) return [];
  // Une seule demande à la fois : les visiteurs simultanés attendent la même réponse
  busyInFlight ??= call<{ busy: Busy }>(c, "busy", { from: from.toISOString(), to: to.toISOString() })
    .then(({ busy }) => {
      busyCache = { at: Date.now(), from: from.getTime(), to: to.getTime(), busy };
      return busy;
    })
    .catch((error) => {
      lastFailureAt = Date.now();
      console.error("getGoogleBusy", error instanceof Error ? error.message : error);
      return [] as Busy;
    })
    .finally(() => (busyInFlight = null));
  return busyInFlight;
}

/** État du branchement, pour la page Planning de l'espace gérant. */
export async function getGoogleCalendarStatus(): Promise<{ state: "off" } | { state: "ok"; calendar: string } | { state: "error"; message: string }> {
  const c = config();
  if (!c) return { state: "off" };
  try {
    const { calendar } = await call<{ calendar: string }>(c, "ping");
    return { state: "ok", calendar };
  } catch (error) {
    return { state: "error", message: error instanceof Error ? error.message : "erreur inconnue" };
  }
}

/** Texte envoyé à Google : sans balises (Google Agenda interprète un peu de HTML). */
const clean = (text: string) => text.replace(/[<>]/g, "").slice(0, 300);

/**
 * Recopie le planning du site (3 ans en arrière, 6 mois en avant) dans l'agenda Google. Le script fait le rapprochement :
 * il crée, déplace ou supprime les événements qu'il a lui-même créés, sans toucher aux autres.
 * Minimisation : titre et lieu seulement (ni téléphone, ni e-mail, ni notes). Ne lève jamais d'erreur.
 * À appeler après chaque modification du planning (via after()).
 */
export async function syncPlanningToGoogle(): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const c = config();
  if (!c) return { ok: false, error: "agenda Google non branché" };
  try {
    const from = new Date(Date.now() - SYNC_PAST_DAYS * 86_400_000);
    const to = new Date(Date.now() + SYNC_FUTURE_DAYS * 86_400_000);
    const { data, error } = await createAdminClient()
      .from("events")
      .select("id, title, starts_at, ends_at, location")
      .gte("ends_at", from.toISOString())
      .lte("starts_at", to.toISOString())
      .limit(SYNC_MAX_EVENTS + 1);
    if (error) throw error;
    // Liste peut-être tronquée : on n'envoie rien plutôt que de laisser le script supprimer des événements à tort
    if ((data ?? []).length > SYNC_MAX_EVENTS) throw new Error(`plus de ${SYNC_MAX_EVENTS} événements à recopier`);
    const events = (data ?? []).map((e) => ({
      id: e.id,
      title: clean(`REFIT · ${e.title || "Planning"}`),
      start: e.starts_at,
      end: e.ends_at,
      location: e.location ? clean(e.location) : "",
    }));
    await call(c, "sync", { from: from.toISOString(), to: to.toISOString(), events }, SYNC_TIMEOUT_MS);
    busyCache = null;
    return { ok: true, count: events.length };
  } catch (error) {
    const message = error instanceof Error ? error.message : "erreur inconnue";
    console.error("syncPlanningToGoogle", message);
    return { ok: false, error: message };
  }
}
