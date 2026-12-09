-- Pyronesos online: Datenbankschema für Supabase
-- Einmal im Supabase-Dashboard unter «SQL Editor» einfügen und «Run» drücken.
-- Das Skript lässt sich gefahrlos mehrmals ausführen.
--
-- Grundsatz: Die Geräte lesen nur. Geschrieben wird ausschliesslich von den
-- Serverfunktionen auf Vercel (Service-Schlüssel, umgeht Row Level Security).

-- ---------------------------------------------------------------------------
-- Räume: ein Raum = eine Partie mit Einladungscode
-- ---------------------------------------------------------------------------
create table if not exists public.raeume (
  code        text primary key,                       -- z. B. 'PYR-4821'
  modus       text not null check (modus in ('koop', 'team', 'pvp')),
  plaetze     smallint not null check (plaetze between 2 and 4),
  status      text not null default 'lobby' check (status in ('lobby', 'laeuft', 'beendet')),
  ersteller   uuid not null,                          -- anonyme Kennung des Geräts
  version     integer not null default 0,             -- steigt mit jedem Zug
  erstellt_am timestamptz not null default now(),
  geaendert_am timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Sitze: wer sitzt auf welchem Platz
-- ---------------------------------------------------------------------------
create table if not exists public.sitze (
  raum        text not null references public.raeume (code) on delete cascade,
  platz       smallint not null check (platz between 0 and 3),
  name        text not null,
  geraet      uuid,                                   -- null = frei oder KI
  ki          boolean not null default false,
  primary key (raum, platz)
);

-- ---------------------------------------------------------------------------
-- Partien: vollständiger Zustand. Nur für den Server lesbar (enthält Seed und
-- verdeckte Karten).
-- ---------------------------------------------------------------------------
create table if not exists public.partien (
  raum        text primary key references public.raeume (code) on delete cascade,
  seed        bigint not null,
  zustand     jsonb not null,
  zuege       jsonb not null default '[]'::jsonb,     -- Zugliste für Replay
  version     integer not null default 0
);

-- ---------------------------------------------------------------------------
-- Sichten: was ein Sitz sehen darf (Ergebnis von sicht(zustand, platz))
-- ---------------------------------------------------------------------------
create table if not exists public.sichten (
  raum        text not null references public.raeume (code) on delete cascade,
  platz       smallint not null,
  geraet      uuid,                                   -- Kopie aus sitze, für die Leseregel
  version     integer not null,
  sicht       jsonb not null,
  primary key (raum, platz)
);

-- ---------------------------------------------------------------------------
-- Leseregeln (Row Level Security)
-- ---------------------------------------------------------------------------
alter table public.raeume  enable row level security;
alter table public.sitze   enable row level security;
alter table public.partien enable row level security;
alter table public.sichten enable row level security;

-- Ist das angemeldete Gerät Mitglied dieses Raums?
create or replace function public.ist_mitglied(r text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.sitze s where s.raum = r and s.geraet = auth.uid());
$$;

drop policy if exists "Mitglieder lesen Raum" on public.raeume;
create policy "Mitglieder lesen Raum" on public.raeume
  for select to authenticated
  using (public.ist_mitglied(code) or ersteller = auth.uid());

drop policy if exists "Mitglieder lesen Sitze" on public.sitze;
create policy "Mitglieder lesen Sitze" on public.sitze
  for select to authenticated
  using (public.ist_mitglied(raum));

-- partien: keine Regel = niemand ausser dem Server darf lesen.

drop policy if exists "Eigene Sicht lesen" on public.sichten;
create policy "Eigene Sicht lesen" on public.sichten
  for select to authenticated
  using (geraet = auth.uid());

-- ---------------------------------------------------------------------------
-- Zugriffsrechte (seit Mai 2026 nötig, Supabase gibt sie neuen Tabellen nicht mehr automatisch)
-- Gleicher Inhalt wie rechte.sql.
-- ---------------------------------------------------------------------------
grant usage on schema public to service_role;
grant select, insert, update, delete on public.raeume, public.sitze, public.partien, public.sichten to service_role;
grant usage on schema public to authenticated;
grant select on public.raeume, public.sitze, public.sichten to authenticated;
grant execute on function public.ist_mitglied(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: Änderungen an diesen Tabellen sofort an die Geräte melden.
-- Supabase hält sich dabei an die Leseregeln oben.
-- ---------------------------------------------------------------------------
do $$
begin
  begin alter publication supabase_realtime add table public.raeume;  exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.sitze;   exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.sichten; exception when duplicate_object then null; end;
end $$;

-- Alte Räume aufräumen (optional, von Hand ausführen):
-- delete from public.raeume where geaendert_am < now() - interval '30 days';
