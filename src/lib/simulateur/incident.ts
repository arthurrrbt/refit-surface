// Signale au serveur un échec du simulateur (photo illisible, photo perdue en route, analyse interrompue).
// Sert à comprendre les pannes sur les appareils qu'on n'a pas sous la main (iPhone…). Ni photo ni donnée
// personnelle : l'étape et le message d'erreur technique. Ne gêne jamais le visiteur (aucune erreur remontée).

export type EtapeIncident = "photo-perdue" | "lecture" | "analyse";

export function signalerIncident(etape: EtapeIncident, message: string) {
  try {
    void fetch("/api/simulateur/incident", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ etape, message: message.slice(0, 300) }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // rien : le signalement est facultatif
  }
}
