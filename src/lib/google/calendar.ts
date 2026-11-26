import "server-only";
import { createSign } from "node:crypto";
import { env } from "@/lib/env";

/**
 * Agenda Google du gérant, via un compte de service (aucun mot de passe Google stocké).
 * Le gérant partage son agenda avec l'adresse du compte de service :
 *   - « Voir uniquement les disponibilités » → le site retire ses heures occupées des créneaux proposés ;
 *   - « Modifier les événements » + GOOGLE_CALENDAR_WRITE=1 → chaque rendez-vous pris en ligne s'inscrit dans l'agenda.
 * Sans les variables GOOGLE_*, tout ce module est inactif et le site fonctionne comme avant.
 */

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/calendar/v3";
const TIMEOUT_MS = 4000;

type Config = { email: string; key: string; calendarId: string };

function config(): Config | null {
  const email = env("GOOGLE_SERVICE_ACCOUNT_EMAIL");
  // Clé privée PEM collée sur une ligne dans Vercel : les retours à la ligne y sont écrits « \n »
  const key = env("GOOGLE_SERVICE_ACCOUNT_KEY")?.replace(/\\n/g, "\n");
  const calendarId = env("GOOGLE_CALENDAR_ID");
  return email && key && calendarId ? { email, key, calendarId } : null;
}

export const googleCalendarEnabled = () => config() !== null;
const writeEnabled = () => env("GOOGLE_CALENDAR_WRITE") === "1";

const b64url = (input: string | Buffer) => Buffer.from(input).toString("base64url");

// Jeton d'accès mis en mémoire jusqu'à 5 minutes avant son expiration (valable 1 h)
let cachedToken: { value: string; expiresAt: number } | null = null;

async function accessToken(c: Config): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 5 * 60_000) return cachedToken.value;
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({ iss: c.email, scope: "https://www.googleapis.com/auth/calendar", aud: TOKEN_URL, iat: now, exp: now + 3600 }),
  );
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
  cachedToken = { value: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return data.access_token;
}

/**
 * Plages occupées de l'agenda Google entre deux dates, en millisecondes [début, fin].
 * Seules les heures sont lues (pas les titres ni les lieux). En cas d'erreur ou de délai dépassé :
 * liste vide et message dans les journaux — les créneaux restent calculés sur le planning du site,
 * et la réservation revérifie le créneau au moment de valider.
 */
export async function getGoogleBusy(from: Date, to: Date): Promise<[number, number][]> {
  const c = config();
  if (!c) return [];
  try {
    const res = await fetch(`${API}/freeBusy`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await accessToken(c)}`, "Content-Type": "application/json" },
      body: JSON.stringify({ timeMin: from.toISOString(), timeMax: to.toISOString(), items: [{ id: c.calendarId }] }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`freeBusy ${res.status}`);
    const data = (await res.json()) as {
      calendars: Record<string, { busy?: { start: string; end: string }[]; errors?: { reason: string }[] }>;
    };
    const cal = data.calendars[c.calendarId];
    if (cal?.errors?.length) throw new Error(`Agenda non partagé avec le compte de service (${cal.errors[0].reason})`);
    return (cal?.busy ?? []).map((b) => [new Date(b.start).getTime(), new Date(b.end).getTime()]);
  } catch (error) {
    console.error("getGoogleBusy", error);
    return [];
  }
}

/** Inscrit un rendez-vous pris en ligne dans l'agenda Google (si l'écriture est activée). N'échoue jamais. */
export async function addGoogleEvent(event: {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  description?: string;
}): Promise<void> {
  const c = config();
  if (!c || !writeEnabled()) return;
  try {
    const res = await fetch(`${API}/calendars/${encodeURIComponent(c.calendarId)}/events`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await accessToken(c)}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        summary: event.summary,
        location: event.location,
        description: event.description,
        start: { dateTime: event.start, timeZone: "Europe/Paris" },
        end: { dateTime: event.end, timeZone: "Europe/Paris" },
        // Référence du planning du site, pour retrouver l'événement plus tard
        extendedProperties: { private: { refitEventId: event.id } },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`insert ${res.status}`);
  } catch (error) {
    console.error("addGoogleEvent", error);
  }
}
