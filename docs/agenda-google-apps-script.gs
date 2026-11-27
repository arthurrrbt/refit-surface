/**
 * REFIT Surface — pont entre le site et Google Agenda (Google Apps Script, gratuit).
 * À coller dans https://script.google.com (Nouveau projet), avec le compte Google de l'agenda.
 * Guide complet : docs/agenda-google.md
 *
 * Le site appelle ce script pour :
 *   - « busy » : lire les heures occupées (sans titres ni lieux) et ne pas proposer ces créneaux en ligne ;
 *   - « sync » : recopier son planning dans l'agenda (il ne crée, déplace ou supprime QUE ses propres événements) ;
 *   - « ping » : vérifier le branchement (page Planning de l'espace gérant).
 */

// Même valeur que la variable GOOGLE_AGENDA_SECRET dans Vercel. Ne la partagez avec personne.
const SECRET = "COLLER_ICI_LE_CODE_SECRET";

const TAG = "refitEventId"; // marque des événements créés par le site
const DESCRIPTION = "Planning REFIT Surface : détail dans l'espace gérant (page Planning).";

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (!SECRET || SECRET.indexOf("COLLER_ICI") === 0 || body.secret !== SECRET) return reply_({ ok: false, error: "unauthorized" });
    const cal = CalendarApp.getDefaultCalendar();
    if (body.action === "ping") return reply_({ ok: true, calendar: cal.getName() });
    if (body.action === "busy") return reply_({ ok: true, busy: busy_(cal, new Date(body.from), new Date(body.to)) });
    if (body.action === "sync") return reply_(sync_(cal, body));
    return reply_({ ok: false, error: "action inconnue" });
  } catch (err) {
    return reply_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/** Heures occupées : tous les événements de l'agenda, sauf ceux recopiés depuis le site et ceux refusés. */
function busy_(cal, from, to) {
  return cal
    .getEvents(from, to)
    .filter(function (ev) {
      return !ev.getTag(TAG) && ev.getMyStatus() !== CalendarApp.GuestStatus.NO;
    })
    .map(function (ev) {
      return [ev.getStartTime().getTime(), ev.getEndTime().getTime()];
    });
}

/** Rapproche l'agenda du planning du site sur la période donnée. */
function sync_(cal, body) {
  const lock = LockService.getScriptLock(); // deux modifications rapprochées ne se marchent pas dessus
  lock.waitLock(20000);
  try {
    const existing = {};
    cal.getEvents(new Date(body.from), new Date(body.to)).forEach(function (ev) {
      const id = ev.getTag(TAG);
      if (id) (existing[id] = existing[id] || []).push(ev);
    });
    const wanted = {};
    let created = 0, updated = 0, deleted = 0;
    (body.events || []).forEach(function (e) {
      wanted[e.id] = true;
      const start = new Date(e.start), end = new Date(e.end);
      const evs = existing[e.id] || [];
      if (!evs.length) {
        const ev = cal.createEvent(e.title, start, end, { location: e.location || "", description: DESCRIPTION });
        ev.setTag(TAG, e.id);
        created++;
        return;
      }
      const ev = evs[0];
      let changed = false;
      if (ev.getTitle() !== e.title) { ev.setTitle(e.title); changed = true; }
      if (ev.getStartTime().getTime() !== start.getTime() || ev.getEndTime().getTime() !== end.getTime()) { ev.setTime(start, end); changed = true; }
      if ((ev.getLocation() || "") !== (e.location || "")) { ev.setLocation(e.location || ""); changed = true; }
      if (changed) updated++;
      evs.slice(1).forEach(function (dup) { dup.deleteEvent(); deleted++; });
    });
    Object.keys(existing).forEach(function (id) {
      if (!wanted[id]) existing[id].forEach(function (ev) { ev.deleteEvent(); deleted++; });
    });
    // Conservation : les événements créés par le site, plus anciens que la fenêtre (3 ans), sont effacés
    const from = new Date(body.from);
    cal.getEvents(new Date(from.getTime() - 365 * 86400000), from).forEach(function (ev) {
      if (ev.getTag(TAG) && ev.getEndTime().getTime() < from.getTime()) { ev.deleteEvent(); deleted++; }
    });
    return { ok: true, created: created, updated: updated, deleted: deleted };
  } finally {
    lock.releaseLock();
  }
}

function reply_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

/** À lancer une fois depuis l'éditeur (bouton ▶ Exécuter) pour accorder l'accès à l'agenda. */
function autoriser() {
  Logger.log("Agenda : " + CalendarApp.getDefaultCalendar().getName());
}
