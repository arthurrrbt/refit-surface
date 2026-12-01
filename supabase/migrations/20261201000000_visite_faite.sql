-- Rendez-vous : « visite faite », cochée par le gérant dans le Planning.
-- Sert au tableau de bord (étape « Visites faites » de la transformation rendez-vous → devis signé).
-- Vide = visite pas (encore) faite ; une date = visite faite à ce moment-là.
alter table public.events add column done_at timestamptz;

-- Comptage rapide des visites faites sur une période
create index events_done_at_idx on public.events (done_at) where done_at is not null;
