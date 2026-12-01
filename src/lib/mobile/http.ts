import "server-only";
import { NextResponse } from "next/server";
import { authenticate, type MobileUser } from "./auth";

// Réponses de l'API mobile : JSON, jamais mis en cache, messages sans détail interne.

const NO_STORE = { "Cache-Control": "no-store" };

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: NO_STORE });
export const fail = (status: number, error: string) => NextResponse.json({ error }, { status, headers: NO_STORE });

/**
 * Lit un corps JSON de petite taille (routes de connexion, accessibles sans jeton) : au-delà de maxBytes,
 * la requête est refusée sans être lue en entier. Renvoie undefined si le corps est trop gros ou illisible.
 */
export async function readSmallJson(request: Request, maxBytes = 4096): Promise<unknown> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) return undefined;
  const reader = request.body?.getReader();
  if (!reader) return undefined;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return undefined;
  }
}

/** Exécute le traitement seulement si la requête porte un jeton d'accès valide. */
export async function withUser(request: Request, handler: (user: MobileUser) => Promise<Response>) {
  const user = await authenticate(request);
  if (!user) return fail(401, "Session expirée : reconnectez-vous.");
  try {
    return await handler(user);
  } catch (error) {
    console.error("API mobile", request.method, new URL(request.url).pathname, error);
    return fail(500, "Erreur du serveur, réessayez dans un instant.");
  }
}
