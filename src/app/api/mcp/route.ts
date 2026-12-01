import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server";
import { authenticate } from "@/lib/mobile/auth";
import { json } from "@/lib/mcp/metadata";
import { SCOPE } from "@/lib/mcp/oauth";
import { buildMcpServer } from "@/lib/mcp/server";
import { site } from "@/content/site";

/**
 * Connecteur Claude (MCP, transport « Streamable HTTP », sans état).
 * Sans jeton valide : 401 + en-tête WWW-Authenticate qui indique à Claude où se connecter (RFC 9728).
 */
const MAX_BODY = 256 * 1024;

function unauthorized() {
  return json({ error: "invalid_token" }, 401, {
    "WWW-Authenticate": `Bearer resource_metadata="${site.url}/.well-known/oauth-protected-resource/api/mcp", scope="${SCOPE}"`,
  });
}

async function handle(request: Request) {
  const user = await authenticate(request, "mcp");
  if (!user) return unauthorized();
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return json({ error: "Requête trop volumineuse." }, 413);

  const server = buildMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } catch (error) {
    console.error("Connecteur Claude :", (error as Error).message);
    return json({ error: "Erreur du serveur." }, 500);
  }
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
