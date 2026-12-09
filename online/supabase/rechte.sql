-- Zugriffsrechte für die Tabellen der Online-Version.
-- Seit Mai 2026 gibt Supabase neuen Tabellen keine Rechte mehr automatisch (Changelog 45329).
-- Ohne diese Zeilen lehnt die Datenbank jeden Zugriff ab, auch den des Servers.
-- Ist in schema.sql enthalten. Einzeln ausführen, wenn schema.sql schon früher gelaufen ist.

-- Server (geheimer Schlüssel): darf alles
grant usage on schema public to service_role;
grant select, insert, update, delete on public.raeume, public.sitze, public.partien, public.sichten to service_role;

-- Geräte (anonym angemeldet = Rolle authenticated): nur lesen, und nur was die Leseregeln erlauben.
-- partien bekommt bewusst kein Recht: Zustand und Seed sieht nur der Server.
grant usage on schema public to authenticated;
grant select on public.raeume, public.sitze, public.sichten to authenticated;
grant execute on function public.ist_mitglied(text) to authenticated;
