-- Only One Suivi : base de données Supabase
-- Une seule table « docs » qui reprend les collections de l'appli (clients, prestas, prospects_communes, reels…)
-- La collection « reels » (banque de contenus et planning de publication) utilise la même table, sans migration.

create table if not exists public.docs (
  col text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (col, id)
);

create index if not exists docs_col_idx on public.docs (col);
create index if not exists docs_statut_idx on public.docs (col, (data->>'statut'));

-- Version et date de mise à jour automatiques
create or replace function public.docs_touch() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before insert or update on public.docs
for each row execute function public.docs_touch();

-- Fusion d'un document (équivalent de « update ») : les champs donnés remplacent les anciens,
-- un champ {"__delete__": true} est supprimé
create or replace function public.docs_merge(p_col text, p_id text, p_patch jsonb)
returns void language plpgsql security invoker as $$
declare
  dels text[];
  clean jsonb;
begin
  select coalesce(array_agg(key), '{}') into dels
    from jsonb_each(p_patch) where jsonb_typeof(value) = 'object' and value ? '__delete__';
  clean := p_patch - dels;
  insert into public.docs (col, id, data) values (p_col, p_id, clean)
  on conflict (col, id) do update set data = (public.docs.data || excluded.data) - dels;
end $$;

-- Sécurité : seul le compte de Bryan peut lire et écrire
alter table public.docs enable row level security;

drop policy if exists docs_owner on public.docs;
create policy docs_owner on public.docs
  for all to authenticated
  using ((auth.jwt() ->> 'email') = 'bryancriquipro@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'bryancriquipro@gmail.com');

-- Temps réel (l'appli se met à jour seule quand l'agent écrit)
alter table public.docs replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;

-- ============================================================================
-- Site onlyoneconciergerie.com : demandes (projet, carte cadeau) et avis clients
-- Le public peut seulement écrire ; Bryan lit tout. Les déclencheurs déposent
-- chaque demande dans Only One Suivi (RDV « À relancer », carte « À régler »)
-- et chaque avis en tâche : cocher la tâche publie l'avis sur le site.
-- ============================================================================

create table if not exists public.demandes_site (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  type text not null check (type in ('projet', 'carte_cadeau')),
  langue text not null default 'fr' check (langue in ('fr', 'de', 'en', 'es')),
  nom text not null check (char_length(nom) between 2 and 120),
  email text check (email is null or char_length(email) <= 160),
  telephone text check (telephone is null or char_length(telephone) <= 40),
  contact_prefere text check (contact_prefere is null or char_length(contact_prefere) <= 40),
  details jsonb not null default '{}'::jsonb check (pg_column_size(details) <= 6000),
  statut text not null default 'nouvelle' check (statut in ('nouvelle', 'transmise', 'traitee')),
  constraint demandes_site_contact check (coalesce(email, '') <> '' or coalesce(telephone, '') <> ''),
  constraint demandes_site_montant check (
    case when type = 'carte_cadeau'
      then (case when details ->> 'montant' ~ '^[0-9]{2,4}$' then (details ->> 'montant')::int between 50 and 1200 else false end)
      else true end)
);
alter table public.demandes_site enable row level security;
create policy demandes_site_insert on public.demandes_site for insert to anon, authenticated with check (statut = 'nouvelle');
create policy demandes_site_owner on public.demandes_site for all to authenticated
  using ((select auth.jwt() ->> 'email') = 'bryancriquipro@gmail.com')
  with check ((select auth.jwt() ->> 'email') = 'bryancriquipro@gmail.com');
revoke all on public.demandes_site from anon;
grant insert on public.demandes_site to anon;

create table if not exists public.avis (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  nom_affiche text not null check (char_length(nom_affiche) between 2 and 60),
  prestation text check (prestation is null or char_length(prestation) <= 80),
  note int not null check (note between 1 and 5),
  texte text not null check (char_length(texte) between 20 and 1200),
  langue text not null default 'fr' check (langue in ('fr', 'de', 'en', 'es')),
  consentement boolean not null default false,
  publie boolean not null default false
);
alter table public.avis enable row level security;
create policy avis_insert on public.avis for insert to anon, authenticated with check (publie = false and consentement = true);
create policy avis_lecture on public.avis for select to anon, authenticated using (publie = true);
create policy avis_owner on public.avis for all to authenticated
  using ((select auth.jwt() ->> 'email') = 'bryancriquipro@gmail.com')
  with check ((select auth.jwt() ->> 'email') = 'bryancriquipro@gmail.com');
revoke all on public.avis from anon;
grant select, insert on public.avis to anon;

-- Fonctions des déclencheurs (voir la migration « site_demandes_et_avis » dans Supabase pour le détail) :
--   demandes_site_vers_suivi()  après insertion dans demandes_site : RDV « À relancer » (+ carte « À régler » pour une carte cadeau)
--   avis_vers_suivi()           après insertion dans avis : tâche « Coche pour publier sur le site l'avis de … »
--   avis_publication()          après modification ou suppression dans docs : la tâche cochée publie l'avis, décochée ou supprimée le retire
