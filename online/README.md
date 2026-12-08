# Pyronesos – Entkomme der Insel · Online

Online-Version des Brettspiels: mehrere Personen spielen auf ihren eigenen Geräten in derselben Partie. Grundlage sind die Regel-Engine von Prototyp V13 und die **Spielanleitung v6**.

Stand: Phasen 0 bis 5 fertig. Lokal (ein Gerät, gegen KI oder Gerät weitergeben) und online (Räume mit Code) spielbar.

## Spielen

- **Online:** Namen eingeben, «Raum erstellen», Modus und Plätze wählen. Den Code (z. B. `PYR-4821`) oder den Einladungslink teilen. Die anderen geben den Code ein und treten bei. Freie Plätze übernimmt beim Start die KI.
- **Auf diesem Gerät:** «Neue Partie», jeden Platz als Mensch oder KI einstellen. Mehrere Menschen geben das Gerät weiter, dazwischen wird die Hand abgedeckt.
- **Wiederverbinden:** Seite neu laden, «Weiterspielen in Raum …» tippen. Über Menü → «Auf anderem Gerät weiterspielen» lässt sich der eigene Platz mit einem geheimen Link auf ein anderes Gerät holen.
- **Als App:** Im Browser «Zum Startbildschirm hinzufügen». Das lokale Spiel läuft dann auch offline.

Modi: Kooperativ (2–4), Team 2 gegen 2 (genau 4), Jeder gegen jeden (2–4).

## Entwickeln

```
cd online
npm install
npm test            # alle Regel- und Servertests
npm run dev         # Oberfläche mit Vite (nur lokales Spiel)
npm run build       # baut nach dist/
npm run testserver  # dist/ plus Serverfunktionen im Arbeitsspeicher, Port 8080
npm run sim         # viele KI-Partien für das Balancing
```

Mit `npm run build && npm run testserver` lässt sich die Online-Version ohne Vercel und Supabase im eigenen WLAN testen: die anderen Geräte öffnen `http://<IP dieses Computers>:8080`.

## Einrichten auf Vercel und Supabase

1. Vercel → Projekt → Settings → Build and Deployment → **Root Directory** `online`.
2. Vercel → Storage → **Supabase** verbinden. Die Integration legt die Umgebungsvariablen (`SUPABASE_URL`, öffentlicher und geheimer Schlüssel) selbst an.
3. Supabase → Authentication → Sign In / Providers → **Allow anonymous sign-ins** einschalten.
4. Supabase → SQL Editor → Inhalt von [`supabase/schema.sql`](supabase/schema.sql) einfügen und ausführen.
5. In Vercel neu deployen.

Schlüssel gehören nur in die Umgebungsvariablen von Vercel, nie ins Repo. `.env` steht in `.gitignore`.

## Dokumente

- [`docs/REGELSPEZIFIKATION.md`](docs/REGELSPEZIFIKATION.md): jede Regel aus v6 mit Seitenzahl, verglichen mit V13
- [`docs/OFFENE_FRAGEN.md`](docs/OFFENE_FRAGEN.md): Unklarheiten in v6 mit der gewählten Lösung
- [`docs/ARCHITEKTUR.md`](docs/ARCHITEKTUR.md): Aufbau mit Vercel und Supabase, Spieltisch, Testserver
- [`CHANGELOG.md`](CHANGELOG.md): was in welcher Phase dazukam
