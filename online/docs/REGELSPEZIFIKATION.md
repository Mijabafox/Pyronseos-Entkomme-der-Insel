# Regelspezifikation Pyronesos online

Einzige Regelquelle: **Spielanleitung v6** (36 Seiten, Stand 20.11.2026). Seitenzahlen = gedruckte Seiten laut Inhaltsverzeichnis. Ergänzend gilt die Dokumentation V10.

Ausgangspunkt der Online-Version ist die Engine von Prototyp V13 (`v13/engine/`, Regelstand 11.11.2026, Anleitung v5). Diese Datei prüft jede Regel aus v6 gegen V13.

- ✅ = V13 setzt die Regel schon so um, keine Änderung nötig
- 🔧 = V13 wich ab, in Phase 1 an v6 angepasst (Test in `test/v6.test.mjs`)
- ❓ = in v6 nicht eindeutig, siehe `OFFENE_FRAGEN.md`

## 1. Material und Aufbau (S. 5–11)

| Regel v6 | Seite | Status |
|---|---|---|
| 169 Inselplättchen: Wald 53, Wiese 27, Gebirge 35, Strand 47, Vulkan 7 (1 Krater, 6 Vulkanfelsen, unter einem der Kompass) | 5 | ✅ |
| 25 Tiere: klein 15 (Hase 4, Huhn 4, Schwein 3, Krebs 4), gross 10 (Schlange 3, Krokodil 2, Bär 3, Tiger 2) | 6 | ✅ |
| Rohstoff-Vorrat begrenzt (Holz 30, Stein 20, Blätter 25, Abfall 20, Seil 12, Nahrung 15). Aufgebraucht = nichts mehr | 7 | ✅ |
| Ausrüstung: Steinaxt 4, Spitzhacke 4, Holzspeer 4, Machete 4, Bandage 6. Pro Sorte höchstens 1 | 8 | ✅ |
| 16 Routenkarten (8 Richtungen je 2), Marker: Feuer 10, Shelter 4, Floss 4 | 8 | ✅ |
| Tageskarten: 7 von 10 ruhigen Tagen + 12 von 19 Ereignissen gemischt, Lava als 20. Karte unten | 10 | ✅ |
| Spezialkarten: aus 35 Karten 19 ziehen, 10 unten, Brennsprit unter die übrigen 9 gemischt oben (Brennsprit in den obersten 10) | 10 | ✅ |
| Charaktere zufällig, Herzen 5 (Überlebenskünstler 6), Energie 6 | 10 | ✅ |
| Feste Startfelder 2: 1 · 22, 3: 1 · 15 · 29, 4: 6 · 17 · 27 · 38 | 11 | ✅ |
| Alle werfen W6, wer am höchsten wirft (Gleichstand nochmals) **wählt** ein Startfeld und zieht so viele Felder gegen den Uhrzeigersinn. Danach die anderen gegen den Uhrzeigersinn | 11 | 🔧 V13 wählt das Startfeld zufällig. Online: Auswahl nach dem Wurf |
| Strandplättchen unter der Figur ungesehen aus dem Spiel. Höchster Wurf = Startperson | 11 | ✅ |

## 2. Tag und Zug (S. 13–18)

| Regel v6 | Seite | Status |
|---|---|---|
| Tag: alle +1 Energie (max. 6, nicht bei K.O.), Startperson deckt Tageskarte auf, Züge gegen den Uhrzeigersinn. Höchstens 20 Tage | 13 | ✅ |
| Energie: Tag +1, Rasten +2, Nahrung +3, Shelter +4, Teich auf 6 | 14 | ✅ |
| Herzen: **Lagerfeuer +2** beim Betreten oder Stehenbleiben, Bandage +2, Kräuterfund +2, Proviant +2 | 14, 17, 24 | 🔧 V13: Lagerfeuer heilt gar nicht. ❓ Zeitpunkt von «stehen bleiben» |
| Zug: Weitsicht immer zuerst, danach alles in beliebiger Reihenfolge, Abbauen oder Rasten zuletzt | 15 | ✅ |
| **Sofortiges Zugende** bei: Abbauen, Kompass bergen, Rasten, Teich trinken, Shelter betreten, Tierkampf verloren, Duell, Plündern, Fallgrube | 15, 34 | 🔧 V13 erlaubt nach Abbauen und Kompass-Bergen noch Rezepte. v6 S. 23: «Bauen … bevor du abbaust oder rastest» |
| Weitsicht: W3, Plättchen im Umkreis 2 nach Wahl. Tierfeld zieht sofort ein Tier. Spezialfeld gibt erst beim Betreten eine Karte. Vulkanfelsen nie per Weitsicht | 16 | ✅ |
| Kundschafter +1 Plättchen, Fernglas Umkreis 3, Nebel keine Weitsicht | 16 | ✅ |
| Schritt 1 Energie, durchlaufen erlaubt, mehrere Figuren pro Feld | 17 | ✅ |
| Felder: verdeckt aufdecken, leer vom Brett, Tierfeld = Kampf ohne Ausweichen, offenes Tier angreifen = 1 Schritt, Spezialfeld = Karte + Plättchen weg | 17 | ✅ |
| Teich/Quelle: durchlaufen erlaubt, trinken = Energie auf 6 + Zugende | 17 | ✅ |
| Shelter: betreten = +4 Energie + Zugende, drin bleiben = im nächsten Zug wieder +4 | 17 | ✅ |
| Vulkanfels nur durch Betreten, leer vom Brett, Kompass-Fels bleibt | 17 | ✅ |
| Handel: 1× pro Zug, Umkreis 2, max. 4 Karten pro Seite, Brennsprit und Routenkarte tauschbar. Koop: schenken erlaubt | 17 | ✅ |
| Duell 1× pro Zug (Team, PvP) | 17 | ✅ |
| Abbau: Baum 2 Holz + 1 Blatt (Steinaxt 3 Holz), Fels 2 Stein (Spitzhacke 3), Busch 2 Blätter, Strandgut 1 Abfall. Keine Energie, Plättchen weg, Zugende | 18 | 🔧 Zugende sofort (siehe oben) |
| Kompass bergen: Spitzhacke, zählt wie Abbauen, sofort 1 Routenkarte | 18, 29 | 🔧 Zugende sofort |
| Rasten nur ohne Bewegung: +2, bei Brise +3 | 18 | ✅ |

## 3. Kämpfe und K.O. (S. 19–22)

| Regel v6 | Seite | Status |
|---|---|---|
| Tierkampf: W6 + Boni, Zielwert klein 3+, gross 5+. Speer +1, Machete +2, Jäger +1, Schärfstein +2, Wildnis: Tiere +1 | 19 | ✅ |
| Klein: Sieg 1 Nahrung, Tier in den Beutel. Niederlage −1 Herz, Tier weg, Figur bleibt, Zugende | 19 | ✅ |
| Gross: Sieg 2 Nahrung. Niederlage −2 Herzen, zurück aufs vorherige Feld, Tier bleibt, Zugende | 20 | ✅ |
| Duell: Ziel im Umkreis 2, **kostet keine Energie**, beide W6 + Waffe, Gleichstand nichts. Sieger nimmt 1 Handkarte blind oder die Routenkarte. Zugende | 21 | 🔧 V13 verlangt 1 Energie |
| Fern-Duell (Spezialkarte): beliebige Distanz, **kostet 1 Energie**, nur W6, nur Handkarte, Zugende | 21 | 🔧 V13 verlangt keine Energie |
| K.O. Koop/Team: Wiederbeleben mit Bandage vom selben oder Nachbarfeld, 2 Herzen. Team: nur der eigene Partner. K.O.-Figur setzt aus, keine +1 Energie, keine Tageskarten, **kann nicht ausgeraubt werden** | 22 | 🔧 V13 lässt im Team das andere Team die K.O.-Figur plündern |
| K.O. PvP: ausgeschieden. Plündern beim Betreten des Feldes: alles inkl. Routenkarte, Zugende | 22 | ✅ |

## 4. Bauen und Karten (S. 23–28)

| Regel v6 | Seite | Status |
|---|---|---|
| Rezepte: Seil 2 Blätter, Steinaxt 2 Holz + 1 Stein + 1 Seil, Spitzhacke 1 Holz + 2 Stein + 1 Seil, Holzspeer 2 Holz + 1 Seil, Machete 2 Holz + 2 Stein + 1 Seil + 1 Abfall, Bandage 2 Blätter + 1 Nahrung (Sanitäter 1 Blatt), Lagerfeuer 2 Holz + 1 Stein + 1 Abfall, Shelter 1 Holz + 1 Abfall | 23–24 | ✅ |
| Lagerfeuer wärmt eigenes Feld und Nachbarfelder (Frost, Mücken). Am Strand Teil des Signalfeuers | 24 | ✅ |
| Feuer und Shelter nur auf leeren oder abgebauten Feldern, pro Feld max. 1 Feuer und 1 Shelter. Feuer gehört dem Erbauer | 24 | ✅ |
| 19 Ereignis-Tageskarten mit Texten S. 25–26 | 25–26 | ✅ Wirkung gleich. 🔧 Texte an v6 angleichen |
| «Gebirge» gilt auch, wenn das Plättchen weg ist | 25 | ✅ |
| 36 Spezialkarten: 17 Handkarten, 7 Glücksfunde, 12 Gefahren, Wirkungen S. 27–28 | 27–28 | ✅ Wirkung gleich. 🔧 Namen an v6 angleichen (z. B. «Wetzstein» → «Schärfstein», «Messer» → «Gezücktes Jagdmesser») |
| Duell-Herausforderung nur Team und PvP | 28 | ❓ was im Koop mit der Karte passiert |

## 5. Flucht und Spielende (S. 29–33)

| Regel v6 | Seite | Status |
|---|---|---|
| Fluchtkosten pro fliehende Figur (Koop alle, Team beide, PvP nur du) | 29 | ✅ |
| Kompass → Routenkarte verdeckt vor sich (Koop offen). Abschnitte N 41–3, NO 4–8, O 9–14, SO 15–19, S 20–24, SW 25–29, W 30–35, NW 36–40 | 29 | ✅ |
| Team: Kompass und Routenkarte gelten fürs Team. Team/PvP: Routenkarte im Duell raubbar | 29 | ✅ |
| Solides Floss pro Figur 4 Holz + 3 Seil + 1 Nahrung + 1 Blatt. Not-Floss 2 Holz + 1 Seil + 1 Nahrung, W6: 1–2 −2 Herzen, 3–4 zurück (Routenkarte bleibt), 5–6 Flucht. Koop: bei 3–4 Floss bleibt liegen | 30 | ✅ |
| Floss: auf Strandfeld im Abschnitt, Routenkarte abgeben, nicht bei Sturm. Team: beide auf demselben Feld | 30 | ✅ |
| Signalfeuer 1/2/3/4 Figuren: 3/4/5/6 Feuer, Abstand 9/7/5/4. Koop: alle auf einem Feuerfeld. Team: nur Teamfeuer. PvP: nur eigene | 31 | ✅ |
| Flugzeugwrack pro Figur 3 Abfall + 1 Seil + 1 Nahrung + 1 Brennsprit, alle Fliehenden beim Wrack, niemand K.O. | 32 | ✅ |
| Ende: nach erster Flucht Runde fertig spielen (andere dürfen noch fliehen), Lava, PvP letzte Person, Koop alle K.O. | 33 | ✅ |
| Sieg Koop gemeinsam, Team: zuerst geflohenes Team, gleiche Runde «nicht verloren». PvP: zuerst geflohen oder letzte Person | 33 | ✅ |

## Zusammenfassung der Änderungen (Phase 1, umgesetzt)

1. Lagerfeuer heilt +2 Herzen beim Betreten und beim Stehenbleiben.
2. Abbauen beendet den Zug sofort, danach kein Bauen mehr.
3. Kompass bergen beendet den Zug sofort.
4. Duell kostet 0 Energie.
5. Fern-Duell kostet 1 Energie.
6. Team: K.O.-Figuren können nicht geplündert werden.
7. Startfeld wird nach dem Wurf gewählt (Reihenfolge nach Wurf).
8. Karten- und Tageskartentexte an v6 angleichen.

Jede Änderung hat einen eigenen Test mit Seitenverweis in `test/v6.test.mjs`. Alle Werte stehen in `config/config.json` (z. B. `zug.abbauBeendetZug`, `crafting.lagerfeuerHeilung`, `duelle.fernEnergie`, `duelle.teamPluendern`).
