import { authorizationServerMetadata, json } from "@/lib/mcp/metadata";

export function GET() {
  return json(authorizationServerMetadata());
}
