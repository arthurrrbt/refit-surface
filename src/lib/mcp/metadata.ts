import "server-only";
import { issuer, mcpResource, SCOPE } from "./oauth";

// Documents de découverte OAuth lus par Claude à l'ajout du connecteur (RFC 9728 et RFC 8414)

export const protectedResourceMetadata = () => ({
  resource: mcpResource(),
  authorization_servers: [issuer()],
  scopes_supported: [SCOPE],
  bearer_methods_supported: ["header"],
  resource_name: "REFIT Surface",
});

export const authorizationServerMetadata = () => ({
  issuer: issuer(),
  authorization_endpoint: `${issuer()}/oauth/authorize`,
  token_endpoint: `${issuer()}/api/oauth/token`,
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none"],
  scopes_supported: [SCOPE],
  authorization_response_iss_parameter_supported: true,
  // Client unique « refit-claude » déclaré à la main dans Claude (« Use your own OAuth client ») :
  // pas d'enregistrement dynamique (registration_endpoint absent)
});


export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
