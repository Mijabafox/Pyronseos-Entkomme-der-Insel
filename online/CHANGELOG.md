# Changelog

## Phase 0 · 08.12.2026

- Regelspezifikation: Spielanleitung v6 Regel für Regel mit V13 verglichen, 8 Abweichungen gefunden
- Offene Fragen zu v6 mit Lösungsvorschlägen
- Architektur der Online-Version (Vercel + Supabase), Datenbankschema

## Phase 1 · 08.12.2026

- Engine, Bots, Simulation und Tests aus V13 übernommen
- Regeln an Spielanleitung v6 angepasst: Lagerfeuer heilt +2 Herzen beim Betreten und Stehenbleiben, Abbauen und Kompass bergen beenden den Zug sofort, Duell kostet keine Energie, Fern-Duell kostet 1 Energie, im Team kein Plündern, Startfeld-Wahl nach dem Startwurf (`startReihenfolge`)
- Namen und Texte aller Tages- und Spezialkarten wie in v6
- Neue Tests `test/v6.test.mjs` (12 Tests), gesamt 94 Tests grün
