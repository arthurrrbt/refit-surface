import { json, protectedResourceMetadata } from "@/lib/mcp/metadata";

export function GET() {
  return json(protectedResourceMetadata());
}
