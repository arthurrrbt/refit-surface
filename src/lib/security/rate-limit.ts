import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

/** Limites par adresse IP, appliquées côté serveur (table rate_limits, incrément atomique). */
export const LIMITS = {
  connexion: { max: 10, windowSeconds: 15 * 60 },
  devis: { max: 5, windowSeconds: 60 * 60 },
  devisPhotos: { max: 10, windowSeconds: 60 * 60 },
  rendezVous: { max: 5, windowSeconds: 60 * 60 },
  rdvPhotos: { max: 4, windowSeconds: 60 * 60 }, // lots de photos (8 au plus) jointes à une demande de rendez-vous
  signature: { max: 10, windowSeconds: 60 * 60 },
  adresses: { max: 120, windowSeconds: 60 },
  simulateurServeur: { max: 90, windowSeconds: 60 * 60 }, // appels au détourage serveur, réessais compris (serveur occupé : réponse immédiate, réessayée toutes les 3 s)
  simulateurCalcul: { max: 15, windowSeconds: 60 * 60 }, // calculs réellement lancés sur le serveur (≈ 20 s de processeur chacun)
  simulateurIncident: { max: 20, windowSeconds: 60 * 60 }, // échecs du simulateur signalés par le navigateur (journal du serveur)
  jeton: { max: 60, windowSeconds: 60 * 60 }, // renouvellement des jetons de l'application mobile
  connexionCompte: { max: 20, windowSeconds: 60 * 60 }, // échecs de connexion de l'application, par compte (toutes IP confondues)
  // Codes envoyés par e-mail, par compte et par jour. 5 essais par code : ces plafonds bornent aussi les codes devinables.
  codeEnvoi: { max: 15, windowSeconds: 24 * 60 * 60 }, // connexion (mot de passe déjà correct)
  codeAcces: { max: 12, windowSeconds: 24 * 60 * 60 }, // activation / mot de passe oublié
  codeAccesVisiteur: { max: 4, windowSeconds: 24 * 60 * 60 }, // idem, par IP et adresse : un visiteur ne peut pas épuiser le plafond du compte
  codeVerif: { max: 30, windowSeconds: 15 * 60 }, // codes saisis ou redemandés, par IP
  photosMobile: { max: 60, windowSeconds: 60 * 60 }, // photos de chantier envoyées par l'application
  oauth: { max: 300, windowSeconds: 60 * 60 }, // jetons du connecteur Claude (requêtes venant des serveurs d'Anthropic, IP partagées)
} as const;

export type LimitedAction = keyof typeof LIMITS;

/**
 * IP réelle du visiteur, lue dans l'en-tête posé par le serveur frontal de confiance :
 * - CLIENT_IP_HEADER=x-real-ip sur le VPS (Caddy l'écrase avec l'adresse de la connexion, le client ne peut pas le choisir) ;
 * - par défaut x-forwarded-for (première valeur), réécrit par Vercel.
 * Ne jamais lire un en-tête que le frontal ne réécrit pas : il serait falsifiable.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const header = (env("CLIENT_IP_HEADER") ?? "x-forwarded-for").toLowerCase();
  return h.get(header)?.split(",")[0]?.trim() || "inconnue";
}

/** IPv6 : on limite par bloc /64 (un abonné en dispose d'un entier et peut changer d'adresse à volonté). */
export function ipBucket(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) return ip; // IPv4 (ou IPv4 encapsulée)
  const [head, tail = ""] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

/** Empreinte non réversible de l'IP : la table ne contient jamais d'adresse en clair. */
function fingerprint(ip: string) {
  return createHmac("sha256", env("SUPABASE_SECRET_KEY") ?? "refit-rate-limit").update(ipBucket(ip)).digest("hex").slice(0, 32);
}

/**
 * true si l'action dépasse sa limite pour ce visiteur. En cas de panne du compteur, on laisse passer
 * (le site reste utilisable) et on le signale dans les journaux.
 */
export async function isRateLimited(action: LimitedAction, ip?: string): Promise<boolean> {
  const { max, windowSeconds } = LIMITS[action];
  const key = `${action}:${fingerprint(ip ?? (await clientIp()))}`;
  // Délai borné : un compteur qui ne répond plus ne doit pas bloquer la requête (ni une place qu'elle garde)
  const { data, error } = await createAdminClient()
    .rpc("rate_limit_hit", { p_key: key, p_max: max, p_window_seconds: windowSeconds })
    .abortSignal(AbortSignal.timeout(5000));
  if (error) {
    console.warn(`Limitation de débit indisponible (${action}) : ${error.message}`);
    return false;
  }
  return data === false;
}

/**
 * Lecture seule : true si la limite est déjà atteinte, SANS compter une tentative de plus.
 * Sert à ne compter que les échecs (ex. connexion par compte : un tiers ne peut pas bloquer le gérant
 * en envoyant de fausses tentatives… au-delà de la limite d'échecs, qu'il doit lui-même provoquer).
 */
export async function isLimitReached(action: LimitedAction, ip: string): Promise<boolean> {
  const { max, windowSeconds } = LIMITS[action];
  const { data, error } = await createAdminClient().from("rate_limits").select("hits, window_start").eq("key", `${action}:${fingerprint(ip)}`).maybeSingle();
  if (error || !data) return false;
  return Date.parse(data.window_start) > Date.now() - windowSeconds * 1000 && data.hits >= max;
}

export const TOO_MANY = "Trop de tentatives depuis votre connexion. Réessayez un peu plus tard ou appelez-nous.";
