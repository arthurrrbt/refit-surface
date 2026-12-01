-- Application mobile (iOS / Android) : sessions par appareil.
-- Le jeton de renouvellement n'est jamais stocké en clair (empreinte SHA-256) ; il change à chaque utilisation
-- (rotation) et une session peut être révoquée depuis le back-office (appareil perdu).
create table public.mobile_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  device_name text not null,
  refresh_hash text not null unique,
  prev_refresh_hash text,                -- jeton précédent : sa réutilisation révoque la session (vol probable)
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index mobile_sessions_user_idx on public.mobile_sessions (user_id);
create index mobile_sessions_prev_idx on public.mobile_sessions (prev_refresh_hash) where prev_refresh_hash is not null;

alter table public.mobile_sessions enable row level security; -- aucune politique : serveur uniquement
revoke all on public.mobile_sessions from anon, authenticated; -- défense en profondeur
