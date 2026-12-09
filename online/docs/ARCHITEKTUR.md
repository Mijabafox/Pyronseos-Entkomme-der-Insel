# Architektur der Online-Version

Ziel: Pyronesos auf mehreren Geräten gleichzeitig spielen, jede Person auf ihrem eigenen Handy, Tablet oder Laptop. Ein Raumcode genügt, kein Login.

## Überblick

```
 Handy A ─┐                        ┌──────────── Vercel ────────────┐
 Handy B ─┼── Webseite (statisch) ─┤  Oberfläche (HTML, JS, Bilder)  │
 Laptop C ┘        │               │  Serverfunktionen /api/*        │
                   │  Zug senden   │   └─ Regel-Engine prüft den Zug │
                   └──────────────►│      und rechnet ihn aus        │
                                   └───────────────┬────────────────┘
                                                   │ speichert
                                   ┌───────────────▼────────────────┐
                                   │ Supabase                        │
                                   │  Postgres: Räume, Partien,      │
                                   │            Sicht pro Sitz       │
                                   │  Realtime: meldet Änderungen    │
                                   │            sofort an die Geräte │
                                   │  Anonyme Anmeldung (ohne Konto) │
                                   └────────────────────────────────┘
```

**Warum so?** Vercel liefert die Webseite aus und führt kurze Serverfunktionen aus, hält aber keine dauerhaften Verbindungen offen. Diese Aufgabe übernimmt Supabase Realtime. So läuft alles auf zwei Gratis-Diensten, ohne eigenen Server.

## Grundsätze

1. **Der Server entscheidet.** Jedes Gerät schickt nur einen Zugwunsch («gehe auf Feld X», «baue Seil»). Die Serverfunktion lädt die Partie, prüft mit der Engine, ob die Person am Zug ist und ob der Zug erlaubt ist, und rechnet das Ergebnis aus. Würfelwürfe passieren nur auf dem Server. Schummeln über den Browser ist damit nicht möglich.
2. **Jede Person sieht nur, was sie sehen darf.** Die Engine hat schon eine Funktion `sicht(zustand, sitz)`, die verdeckte Plättchen, Stapel, fremde Handkarten und fremde Routenkarten entfernt. Der Server speichert pro Sitz eine solche Sicht. Die Datenbank gibt jede Sicht nur an das Gerät heraus, dem der Sitz gehört (Row Level Security). Der vollständige Zustand und der Seed verlassen den Server nie, sonst könnte man die Kartenreihenfolge ausrechnen.
3. **Eine Engine für alles.** Die gleiche Engine läuft im Browser (lokales Spiel, Vorschau der erlaubten Züge), auf dem Server (online) und in den Tests.
4. **Nachvollziehbar.** Jeder Zug wird mit Nummer gespeichert. Aus Seed und Zugliste lässt sich jede Partie exakt nachspielen (Replay, Fehlersuche, Playtest-Auswertung für die VA).

## Ablauf einer Online-Partie

1. **Raum erstellen:** Person A wählt Modus und Anzahl Plätze und bekommt einen Code, z. B. `PYR-4821`, und einen Link zum Teilen.
2. **Beitreten:** Die anderen öffnen den Link oder geben den Code ein, dazu einen Namen. Jedes Gerät meldet sich dabei unsichtbar anonym bei Supabase an und bekommt so eine feste Kennung.
3. **Starten:** A startet die Partie. Leere Plätze kann die KI aus V13 übernehmen. Der Server würfelt die Startreihenfolge, die Personen wählen ihr Startfeld (v6 S. 11).
4. **Spielen:** Wer am Zug ist, tippt. Der Server prüft und speichert. Supabase Realtime meldet allen Geräten die neue Sicht in unter einer Sekunde. Ist danach eine KI am Zug, rechnet der Server deren Züge gleich mit.
5. **Wiederverbinden:** Die anonyme Anmeldung bleibt im Browser gespeichert. Wer die Seite neu lädt oder kurz offline war, landet automatisch wieder auf seinem Platz. Für einen Gerätewechsel gibt es pro Platz einen geheimen Link «Auf anderem Gerät weiterspielen».

## Datenbank (Supabase)

Siehe `supabase/schema.sql`.

| Tabelle | Inhalt | Wer darf lesen |
|---|---|---|
| `raeume` | Code, Modus, Status (Lobby, läuft, beendet), Version | alle Mitglieder des Raums |
| `sitze` | Platz-Nummer, Name, Gerät (anonyme Kennung), KI ja/nein | alle Mitglieder des Raums |
| `partien` | vollständiger Zustand, Seed, Zugliste | niemand ausser dem Server |
| `sichten` | Sicht pro Sitz und Versionsnummer | nur das Gerät, dem der Sitz gehört |

Geschrieben wird nur über die Serverfunktionen (mit dem geheimen Service-Schlüssel). Die Geräte lesen nur.

**Gleichzeitige Züge:** Jeder Zug trägt die Versionsnummer, die das Gerät zuletzt gesehen hat. Passt sie nicht mehr, lehnt der Server ab und das Gerät lädt neu. So kann kein Zug doppelt oder auf einem alten Stand ausgeführt werden.

## Serverfunktionen (`api/`)

| Funktion | Zweck |
|---|---|
| `GET /api/konfig` | öffentliche Supabase-Adresse und öffentlicher Schlüssel (nie der geheime) |
| `POST /api/raum` | Raum erstellen, Antwort: Code |
| `POST /api/beitreten` | Platz im Raum übernehmen (auch per geheimem Link-Schlüssel) |
| `GET /api/zustand` | aktuelles Paket für das eigene Gerät |
| `POST /api/zug` | `starten` (nur wer den Raum erstellt hat) oder einen Zug prüfen und ausführen, KI-Züge anhängen, Sichten speichern |
| `GET /api/schluessel` | geheimer Link-Schlüssel für den eigenen Platz (Gerätewechsel) |

Die eigentliche Logik steckt in `server/logik.js`, die Dateien in `api/` sind nur dünne Hüllen. Den Speicher gibt es zweimal mit derselben Schnittstelle: `server/speicher-supabase.js` für Vercel und `server/speicher-test.js` (im Arbeitsspeicher) für Tests und den Testserver.

## Spieltisch (`engine/tisch.js`)

Der Tisch ist der Schiedsrichter über der Engine, gleich für lokales Spiel und Server: Startwurf und Startfeld-Wahl, wer gerade entscheiden darf, Handelsangebote zwischen Personen, KI-Züge. `paket(platz)` liefert genau das, was ein Gerät sehen darf: die eigene Sicht ohne Seed, die erlaubten Aktionen und ein bereinigtes Protokoll. Der Zustand lässt sich als JSON speichern und wieder laden.

## Testserver ohne Supabase

`npm run testserver` startet einen kleinen Server (Port 8080), der die gebaute Seite und alle Serverfunktionen im Arbeitsspeicher bereitstellt. Damit lässt sich die Online-Version im eigenen WLAN mit mehreren Handys testen, ohne Vercel und Supabase. Die Geräte fragen dort alle 1,5 Sekunden nach dem neuen Stand statt über Realtime.

## Ordnerstruktur

```
online/
├─ engine/           Regel-Engine (aus V13, an v6 angepasst) und Spieltisch
├─ bots/             KI-Mitspieler aus V13
├─ config/           config.json mit allen Werten aus Spielanleitung v6
├─ sim/              Simulation vieler KI-Partien (Balancing)
├─ test/             Tests (node --test)
├─ src/              Oberfläche: Brett, Karten, Handy-Bedienung
├─ public/           Bilder, Icons, Manifest, Service Worker
├─ api/              Serverfunktionen für Vercel
├─ server/           Serverlogik, Speicher, Testserver
├─ supabase/         schema.sql für die Datenbank
├─ docs/             Regelspezifikation, offene Fragen, diese Datei
├─ index.html        Spiel
├─ anleitung.html    Kurzregeln
├─ vercel.json
└─ vite.config.js
```

## Technik

- **Sprache:** JavaScript (ES-Module) mit JSDoc-Kommentaren. Die V13-Engine ist getestet und deterministisch, ein Neuschreiben in TypeScript brächte für die VA keinen Mehrwert und kostet Zeit.
- **Oberfläche:** Vite als Werkzeug zum Bauen, SVG für das Brett, ohne grosses Framework. Hochformat auf dem Handy zuerst, Zoomen und Verschieben mit zwei Fingern. Look wie ein echtes Brettspiel: hell, matt, Karton und Holz, Farben aus V13 (die Gestaltung von pyronesos.com liess sich von hier aus nicht auslesen).
- **PWA:** Die Seite lässt sich auf dem Handy wie eine App auf den Startbildschirm legen. Das lokale Spiel funktioniert auch offline.
- **Tests:** `node --test`, ohne zusätzliche Abhängigkeiten.
- **Schlüssel:** Die Vercel-Supabase-Integration legt die Umgebungsvariablen automatisch an. Im Repo liegt kein Schlüssel. `.env` steht in `.gitignore`.

## Grenzen der Gratis-Stufen

- Supabase pausiert ein Gratis-Projekt nach 7 Tagen ohne Aktivität. Im Dashboard lässt es sich mit einem Klick wieder starten, die Daten bleiben erhalten.
- Für Testpartien in der Klasse und mit Interviewpartnern reichen die Gratis-Kontingente beider Dienste deutlich.

## Phasen

| Phase | Inhalt | Ergebnis |
|---|---|---|
| 0 | Analyse, Abgleich mit v6, Architektur | diese Dokumente |
| 1 | Engine an v6 anpassen, Tests | `node --test` grün, Abweichungsliste abgearbeitet |
| 2 | Lokal spielbar auf einem Gerät (Hot-Seat und gegen KI), Handy-Bedienung | spielbare Seite auf Vercel |
| 3 | PWA | installierbar, offline lokal spielbar |
| 4 | Online: Räume, Serverfunktionen, Realtime, Wiederverbinden | Partie über mehrere Geräte |
| 5 | Feinschliff nach Testspielen | Version für Playtests und VA |

Alle Phasen liegen im selben Pull Request (OK für alle Phasen am 08.12.2026).
