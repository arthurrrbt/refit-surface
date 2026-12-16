/**
 * Page où revenir après la connexion : uniquement l'autorisation du connecteur Claude, jamais une adresse externe
 * (redirections piégées). null = espace gérant.
 */
export function safeNextPath(next: unknown): string | null {
  return typeof next === "string" && next.startsWith("/oauth/authorize?") && !next.includes("//") && !next.includes("\\") ? next : null;
}
