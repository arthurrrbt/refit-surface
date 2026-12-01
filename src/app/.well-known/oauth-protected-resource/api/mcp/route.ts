import { json, protectedResourceMetadata } from "@/lib/mcp/metadata";

// Variante avec le chemin de la ressource (RFC 9728 § 3.1), sondée par Claude
export function GET() {
  return json(protectedResourceMetadata());
}
