import "server-only";
import { createSign } from "node:crypto";
import { env } from "@/lib/env";

/**
 * Agenda Google du gérant, via un compte de service (aucun mot de passe Google stocké).
 * Le gérant partage son agenda avec l'adresse du compte de service :
 *   - « Voir uniquement les disponibilités » → le site retire ses heures occupées des créneaux proposés ;
 *   - « Modifier les événements » + GOOGLE_CALENDAR_WRITE=1 → chaque rendez-vous pris en ligne s'inscrit dans l'agenda.
 * Sans les variables GOOGLE_*, tout ce module est inactif et le site fonctionne comme avant.
 * Guide : docs/agenda-google.md
 */

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/calendar/v3";
const TIMEOUT_MS = 4000;
// Lecture des disponibilités + écriture d'événements uniquement (pas de gestion des agendas ni des partages)
const SCOPES = "https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events";
// Les heures occupées sont gardées 60 s : une rafale de visites (ou un robot) ne fait qu'un appel à Google
const BUSY_TTL_MS = 60_000;

type Config = { email: string; key: string; calendarId: string };
type Busy = [number, number][];

function config(): Config | null {
  const email = env("GOOGLE_SERVICE_ACCOUNT_EMAIL");
  // Clé privée PEM collée sur une ligne dans l'hébergeur : les retours à la ligne y sont écrits « \n »
  const key = env("GOOGLE_SERVICE_ACCOUNT_KEY")?.replace(/\\n/g, "\n");
  const calendarId = env("GOOGLE_CALENDAR_ID");
  return email && key && calendarId ? { email, key, calendarId } : null;
}

const writeEnabled = () => env("GOOGLE_CALENDAR_WRITE") === "1";
const b64url = (input: string | Buffer) => Buffer.from(input).toString("base64url");

// Jeton d'accès (valable 1 h) gardé en mémoire ; une seule demande en cours à la fois
let token: { value: string; expiresAt: number } | null = null;
let tokenRequest: Promise<string> | null = null;

function accessToken(c: Config): Promise<string> {
  if (token && token.expiresAt > Date.now() + 5 * 60_000) return Promise.resolve(token.value);
  tokenRequest ??= requestToken(c).finally(() => (tokenRequest = null));
  return tokenRequest;
}

async function requestToken(c: Config): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iss: c.email, scope: SCOPES, aud: TOKEN_URL, iat: now, exp: now + 3600 }));
  const signature = createSign("RSA-SHA256").update(`${header}.${claims}`).sign(c.key);
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claims}.${b64url(signature)}`,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Jeton Google refusé (${res.status})`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return data.access_token;
}

/** Appel freeBusy brut : lève une erreur lisible si l'agenda n'est pas joignable ou pas partagé. */
async function fetchBusy(c: Config, from: Date, to: Date): Promise<Busy> {
  const res = await fetch(`${API}/freeBusy`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken(c)}`, "Content-Type": "application/json" },
    body: JSON.stringify({ timeMin: from.toISOString(), timeMax: to.toISOString(), items: [{ id: c.calendarId }] }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Google a répondu ${res.status}`);
  const data = (await res.json()) as {
    calendars: Record<string, { busy?: { start: string; end: string }[]; errors?: { reason: string }[] }>;
  };
  const cal = data.calendars[c.calendarId];
  if (cal?.errors?.length) throw new Error(`agenda non partagé avec le compte de service (${cal.errors[0].reason})`);
  return (cal?.busy ?? []).map((b) => [new Date(b.start).getTime(), new Date(b.end).getTime()]);
}

let busyCache: { at: number; from: number; to: number; busy: Busy } | null = null;

/**
 * Plages occupées de l'agenda Google entre deux dates, en millisecondes [début, fin].
 * Seules les heures sont lues (pas les titres ni les lieux). `fresh` : ignore le cache (validation d'une réservation).
 * En cas d'erreur : liste vide + journal, les créneaux restent calculés sur le planning du site ; la panne est
 * visible par le gérant sur la page Planning (getGoogleCalendarStatus).
 */
export async function getGoogleBusy(from: Date, to: Date, { fresh = false } = {}): Promise<Busy> {
  const c = config();
  if (!c) return [];
  const cached = busyCache;
  if (!fresh && cached && Date.now() - cached.at < BUSY_TTL_MS && cached.from <= from.getTime() && cached.to >= to.getTime()) {
    return cached.busy;
  }
  try {
    const busy = await fetchBusy(c, from, to);
    busyCache = { at: Date.now(), from: from.getTime(), to: to.getTime(), busy };
    return busy;
  } catch (error) {
    console.error("getGoogleBusy", error instanceof Error ? error.message : error);
    return [];
  }
}

/** État du branchement, pour la page Planning de l'espace gérant. */
export async function getGoogleCalendarStatus(): Promise<
  { state: "off" } | { state: "ok"; write: boolean } | { state: "error"; message: string }
> {
  const c = config();
  if (!c) return { state: "off" };
  try {
    const now = new Date();
    await fetchBusy(c, now, new Date(now.getTime() + 3600_000));
    return { state: "ok", write: writeEnabled() };
  } catch (error) {
    return { state: "error", message: error instanceof Error ? error.message : "erreur inconnue" };
  }
}

/** Texte saisi par un client, nettoyé avant d'être affiché dans Google Agenda (pas de balises ni de lien HTML). */
const clean = (text: string) => text.replace(/[<>]/g, "").slice(0, 300);

/**
 * Inscrit un rendez-vous pris en ligne dans l'agenda Google (si l'écriture est activée). N'échoue jamais.
 * Minimisation : ni téléphone, ni e-mail, ni message du client chez Google — le détail reste dans l'espace gérant.
 */
export async function addGoogleEvent(event: { id: string; summary: string; start: string; end: string; location?: string }): Promise<void> {
  const c = config();
  if (!c || !writeEnabled()) return;
  try {
    const res = await fetch(`${API}/calendars/${encodeURIComponent(c.calendarId)}/events`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await accessToken(c)}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        summary: clean(event.summary),
        location: event.location ? clean(event.location) : undefined,
        description: "Rendez-vous pris sur le site. Coordonnées et message : espace gérant, page Planning.",
        start: { dateTime: event.start, timeZone: "Europe/Paris" },
        end: { dateTime: event.end, timeZone: "Europe/Paris" },
        // Référence du planning du site, pour retrouver l'événement plus tard
        extendedProperties: { private: { refitEventId: event.id } },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`insert ${res.status}`);
    busyCache = null; // le nouveau rendez-vous doit apparaître tout de suite comme occupé
  } catch (error) {
    console.error("addGoogleEvent", error instanceof Error ? error.message : error);
  }
}
