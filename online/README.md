# Pyronesos – Entkomme der Insel · Online

Online-Version des Brettspiels: mehrere Personen spielen auf ihren eigenen Geräten in derselben Partie. Grundlage sind die Regel-Engine von Prototyp V13 und die **Spielanleitung v6**.

Stand: Phase 0 (Analyse und Planung). Noch nicht spielbar.

## Dokumente

- [`docs/REGELSPEZIFIKATION.md`](docs/REGELSPEZIFIKATION.md): jede Regel aus v6 mit Seitenzahl, verglichen mit V13
- [`docs/OFFENE_FRAGEN.md`](docs/OFFENE_FRAGEN.md): Unklarheiten in v6 mit Lösungsvorschlag
- [`docs/ARCHITEKTUR.md`](docs/ARCHITEKTUR.md): Aufbau mit Vercel und Supabase, Ablauf, Phasen
- [`supabase/schema.sql`](supabase/schema.sql): Datenbank für die Online-Partien

## Hosting

Oberfläche und Serverfunktionen laufen auf Vercel (Root Directory `online`), Datenbank und Live-Updates auf Supabase. Die Schlüssel legt die Vercel-Supabase-Integration als Umgebungsvariablen an, im Repo liegt keiner.
