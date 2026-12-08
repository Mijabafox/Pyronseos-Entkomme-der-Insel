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

## Phase 2 · 08.12.2026

- Spieltisch `engine/tisch.js`: Startwurf und Startfeld-Wahl, Zugrecht, Handel zwischen Personen, KI-Züge, Pakete mit nur der eigenen Sicht (ohne Seed)
- Serverlogik `server/logik.js` mit Räumen (Code `PYR-####`), Beitreten, Zügen und Versionsprüfung gegen gleichzeitige Züge
- Serverfunktionen in `api/` für Vercel, Speicher für Supabase und im Arbeitsspeicher
- Tests für Tisch (6) und Server (5)

## Phase 3 · 08.12.2026

- Oberfläche für das Handy im Hochformat: Brett mit Zoomen und Verschieben, Aktionsleiste, Reiter Ich / Mitspieler / Protokoll, Bau-Menü, Handel, Wahl-Dialoge, Spielende
- Lokales Spiel auf einem Gerät mit KI und Gerät weitergeben (Hand wird abgedeckt), automatisches Speichern
- PWA: Manifest, Icons, Service Worker, Kurzregeln als eigene Seite

## Phase 4 · 08.12.2026

- Online-Client mit Supabase Realtime (Sicht pro Gerät) und Rückfall auf Abfragen
- Warteraum mit Code und Einladungslink, Wiederverbinden, Platz per geheimem Link auf ein anderes Gerät holen
- Testserver ohne Supabase für Tests im WLAN (`npm run testserver`)
- Durchgespielt mit zwei Browsern gegen den Testserver

## Phase 5 · 08.12.2026

- Start-Rückfrage im Warteraum als eigener Dialog statt Browser-Fenster
- Brett bleibt beim Verschieben im Bild, Zentrieren auf die eigene Figur korrigiert
- README, Architektur und offene Fragen nachgeführt
