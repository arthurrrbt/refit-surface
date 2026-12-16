-- Connexion de l'espace gérant en deux étapes : mot de passe, puis code à 6 chiffres envoyé par e-mail.
-- Concerne les accès personnels (code_since rempli à leur création). Un ancien compte sans code_since continue de se
-- connecter par mot de passe seul, jusqu'à ce qu'il soit retiré dans Paramètres → Accès gérants.
-- SECOURS (e-mails en panne) : update public.app_admins set code_since = null;

-- Adresse qui reçoit les codes. Volontairement distincte de auth.users.email, que le titulaire d'une simple session
-- « mot de passe » peut demander à changer auprès de Supabase : ici, seul le serveur écrit, après vérification.
alter table public.app_admins
  add column code_email text,
  add column code_since timestamptz,
  add column activated_at timestamptz,   -- mot de passe créé par la personne elle-même (vide = en attente d'activation)
  add constraint app_admins_code_email_unique unique (code_email),
  add constraint app_admins_code_email_minuscules check (code_email = lower(code_email)),
  add constraint app_admins_code_email_requis check (code_since is null or code_email is not null);

-- Lecture directe inutile (le site lit cette table côté serveur) : avec le seul mot de passe, elle aurait révélé
-- l'adresse qui reçoit les codes.
drop policy if exists "admin_read_self" on public.app_admins;
revoke all on public.app_admins from anon, authenticated;

-- ─── Sessions du site validées par un code ─────────────────────────────────
create table public.admin_sessions (
  session_id uuid primary key,            -- identifiant de session Supabase (claim « session_id » du jeton)
  user_id uuid not null references auth.users (id) on delete cascade,
  device_name text not null,
  created_at timestamptz not null default now()
);
create index admin_sessions_user_idx on public.admin_sessions (user_id);
alter table public.admin_sessions enable row level security; -- aucune politique : serveur uniquement
revoke all on public.admin_sessions from anon, authenticated; -- défense en profondeur

-- ─── Codes envoyés par e-mail ──────────────────────────────────────────────
-- Un seul code valable par demande (challenge). Le code n'est jamais stocké en clair (HMAC).
create table public.login_codes (
  challenge text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index login_codes_expires_idx on public.login_codes (expires_at);
create index login_codes_user_idx on public.login_codes (user_id);
alter table public.login_codes enable row level security; -- aucune politique : serveur uniquement
revoke all on public.login_codes from anon, authenticated; -- défense en profondeur

-- Vérifie un code : 5 essais au plus, 10 minutes, usage unique. Tout se joue dans un seul UPDATE (ligne verrouillée) :
-- des essais simultanés ne peuvent ni dépasser la limite, ni utiliser deux fois le même code.
create function public.login_code_check(p_challenge text, p_code_hash text)
returns table (user_id uuid, email text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with essai as (
    update public.login_codes c
      set attempts = c.attempts + 1,
          used_at = case when c.code_hash = p_code_hash then now() end
      where c.challenge = p_challenge and c.used_at is null and c.expires_at > now() and c.attempts < 5
      returning c.user_id, c.email, c.used_at
  )
  select e.user_id, e.email from essai e where e.used_at is not null;

  -- Ménage : codes périmés et sessions de plus de 30 jours (déjà refusées par is_admin)
  delete from public.login_codes c where c.expires_at < now() - interval '1 day';
  delete from public.admin_sessions s where s.created_at < now() - interval '30 days';
end;
$$;
revoke all on function public.login_code_check(text, text) from public, anon, authenticated;
grant execute on function public.login_code_check(text, text) to service_role;

-- ─── Règle « est gérant », utilisée par toutes les politiques RLS ───────────
-- Protection active : le mot de passe seul ne suffit plus, même en appelant Supabase directement.
-- La session doit avoir été validée par un code il y a moins de 30 jours.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_admins a
    where a.user_id = (select auth.uid())
      and (
        a.code_since is null
        or exists (
          select 1 from public.admin_sessions s
          where s.user_id = a.user_id
            and s.session_id = nullif((select auth.jwt()) ->> 'session_id', '')::uuid
            and s.created_at > now() - interval '30 days'
        )
      )
  );
$$;
