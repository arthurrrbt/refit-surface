-- Connecteur Claude (MCP) : codes d'autorisation OAuth, à usage unique et valables 5 minutes.
-- Le code n'est jamais stocké en clair (empreinte SHA-256). PKCE S256 obligatoire (code_challenge).
create table public.oauth_codes (
  code_hash text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id text not null,
  redirect_uri text not null,
  code_challenge text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index oauth_codes_expires_idx on public.oauth_codes (expires_at);

alter table public.oauth_codes enable row level security; -- aucune politique : serveur uniquement
revoke all on public.oauth_codes from anon, authenticated; -- défense en profondeur

-- Sessions : destinataire fixé à l'ouverture (application mobile ou connecteur Claude). Un jeton de renouvellement
-- ne peut produire que des jetons de son propre destinataire (cloisonnement mobile / connecteur).
alter table public.mobile_sessions add column audience text not null default 'mobile' check (audience in ('mobile', 'mcp'));
