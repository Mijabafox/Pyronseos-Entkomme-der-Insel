// Regeltests Spielanleitung v6 (20.11.2026): je ein Test pro Abweichung zu V13.
// Seitenzahlen = gedruckte Seiten der Anleitung. Übersicht: docs/REGELSPEZIFIKATION.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { standardLaden } from '../engine/config.js';
import { nachbarn, schluessel } from '../engine/hex.js';
import { ausfuehren, erlaubteAktionen, neuerZug, neuePartie, startReihenfolge } from '../engine/engine.js';
import { validieren } from '../engine/validator.js';
import { partie, sitze } from './hilfe.mjs';

function bereit(s, i = 0) {
  s.aktiv = i; s.tagesKarte = 'ruhig'; s._modsFuer = null; s.startSpieler = 0;
  s.spieler.forEach((p, k) => { if (['ueberlebenskuenstler', 'laeufer', 'sammlerin'].includes(p.charakter)) p.charakter = k === i ? 'sanitaeter' : 'kundschafter'; p.herzen = 5; });
  s.zug = neuerZug(s); s.zug.phase = 'bewegung';
  return s.spieler[i];
}
const feld = (s, pred) => Object.values(s.felder).find(pred);
const nachbar = (s, key, pred = () => true) => nachbarn(s.felder[key].coord).map(schluessel).find((k) => s.felder[k] && pred(s.felder[k]));
const hat = (s, a) => erlaubteAktionen(s).some((x) => JSON.stringify(x) === JSON.stringify(a));
const leer = (s, key) => Object.assign(s.felder[key], { aufgedeckt: true, inhalt: 'leer', tier: null });

test('v6: Standard-Konfiguration ist gültig für alle Modi und Spielerzahlen', async () => {
  const cfg = await standardLaden();
  for (const [modus, n] of [['koop', 2], ['koop', 3], ['koop', 4], ['team', 4], ['pvp', 2], ['pvp', 3], ['pvp', 4]]) {
    const v = validieren(cfg, { modus, spieler: n });
    assert.ok(v.ok, `${modus} ${n}: ${v.fehler?.join(' ')}`);
  }
});

test('v6 S. 14, 17, 24: Lagerfeuer betreten gibt +2 Herzen, höchstens 1× pro Zug', async () => {
  const s = partie(await standardLaden(), { seed: 101, n: 2 });
  const p = bereit(s, 0); p.herzen = 2; p.energie = 6;
  const a = nachbar(s, p.feld, (f) => f.kuestenNr !== null);
  leer(s, a); s.felder[a].bau = { art: 'lagerfeuer', besitzer: 's2', brennt: true };
  ausfuehren(s, { typ: 'bewegen', feld: a });
  assert.equal(p.herzen, 4, '+2 beim Betreten');
  const zurueck = p.feld === a ? nachbar(s, a, (f) => f.key !== a && f.kuestenNr !== null) : null;
  leer(s, zurueck);
  ausfuehren(s, { typ: 'bewegen', feld: zurueck });
  ausfuehren(s, { typ: 'bewegen', feld: a });
  assert.equal(p.herzen, 4, 'nicht nochmals im selben Zug');
});

test('v6 S. 14, 17, 24: Wer auf dem Lagerfeuer stehen bleibt, bekommt zu Beginn des nächsten Zuges +2 Herzen', async () => {
  const s = partie(await standardLaden(), { seed: 102, n: 2 });
  const p = bereit(s, 0);
  s.felder[p.feld].bau = { art: 'lagerfeuer', besitzer: 's1', brennt: true };
  p.herzen = 1;
  // Zug beenden, Gegenüber beendet auch, dann ist Person 0 wieder dran.
  let n = 0;
  while (!(s.aktiv === 0 && n > 0) && n++ < 50) {
    const a = erlaubteAktionen(s);
    ausfuehren(s, a.find((x) => x.typ === 'zugBeenden') ?? a.find((x) => x.typ === 'wuerfeln') ?? a[0]);
  }
  assert.equal(s.aktiv, 0);
  assert.ok(p.herzen >= 3, `Herzen ${p.herzen}: +2 fürs Stehenbleiben (Tageskarten können zusätzlich wirken)`);
  assert.ok(s.log.some((l) => /steht auf einem Lagerfeuer: \+2/.test(l)));
});

test('v6 S. 23: Das Bauen eines Lagerfeuers allein heilt nicht', async () => {
  const s = partie(await standardLaden(), { seed: 103, n: 2 });
  const p = bereit(s, 0); p.herzen = 2;
  leer(s, p.feld);
  Object.assign(p.hand, { holz: 2, stein: 1, abfall: 1 });
  ausfuehren(s, { typ: 'craften', rezept: 'lagerfeuer' });
  assert.equal(p.herzen, 2);
});

test('v6 S. 15, 18: Abbauen beendet den Zug sofort, auch mit genug Rohstoffen fürs Bauen', async () => {
  const s = partie(await standardLaden(), { seed: 104, n: 2 });
  const p = bereit(s, 0);
  Object.assign(s.felder[p.feld], { aufgedeckt: true, inhalt: 'strandgut', tier: null });
  p.hand.blaetter = 4;
  ausfuehren(s, { typ: 'abbauen' });
  assert.notEqual(s.aktiv, 0);
  assert.equal(p.hand.abfall, 1);
  assert.equal(p.hand.seil, 0, 'kein Seil nach dem Abbau');
});

test('v6 S. 18, 29: Kompass bergen beendet den Zug sofort', async () => {
  const s = partie(await standardLaden(), { seed: 105, n: 2 });
  const v = feld(s, (f) => f.kompass);
  v.aufgedeckt = true;
  const p = bereit(s, 0); p.feld = v.key; p.ausruestung.hacke = 1;
  ausfuehren(s, { typ: 'kompassBergen' });
  assert.ok(p.route);
  assert.notEqual(s.aktiv, 0);
});

test('v6 S. 21: Duell kostet keine Energie, auch bei 0 Energie möglich', async () => {
  const s = partie(await standardLaden(), { seed: 106, modus: 'pvp', n: 2 });
  const p = bereit(s, 0), q = s.spieler[1];
  q.feld = p.feld; p.energie = 0;
  assert.ok(hat(s, { typ: 'angreifen', ziel: 1 }), 'Angriff bei 0 Energie erlaubt');
  s.testWuerfe = [3, 3];
  ausfuehren(s, { typ: 'angreifen', ziel: 1 });
  assert.equal(p.energie, 0);
});

test('v6 S. 21: Fern-Duell kostet 1 Energie und ist bei 0 Energie nicht möglich', async () => {
  const s = partie(await standardLaden(), { seed: 107, modus: 'pvp', n: 2 });
  const p = bereit(s, 0);
  p.karten.push('duell'); p.energie = 0;
  assert.ok(!hat(s, { typ: 'duell', ziel: 1 }), 'bei 0 Energie nicht möglich');
  p.energie = 3;
  assert.ok(hat(s, { typ: 'duell', ziel: 1 }));
  s.testWuerfe = [3, 3];
  ausfuehren(s, { typ: 'duell', ziel: 1 });
  assert.equal(p.energie, 2);
});

test('v6 S. 22: Im Team kann eine K.O.-Figur nicht ausgeraubt werden', async () => {
  const s = partie(await standardLaden(), { seed: 108, modus: 'team' });
  const p = bereit(s, 0), gegner = s.spieler[1];
  const nb = nachbar(s, p.feld, (f) => !f.tier && f.inhalt !== 'tier');
  leer(s, nb);
  gegner.feld = nb; gegner.liegt = true; gegner.herzen = 0; gegner.hand.holz = 3;
  ausfuehren(s, { typ: 'bewegen', feld: nb });
  assert.equal(gegner.hand.holz, 3, 'nichts geplündert');
  assert.equal(gegner.vomBrett, false);
  assert.equal(s.aktiv, 0, 'der Zug geht weiter');
});

test('v6 S. 22: Im PvP wird eine ausgeschiedene Figur beim Betreten geplündert', async () => {
  const s = partie(await standardLaden(), { seed: 109, modus: 'pvp', n: 2 });
  const p = bereit(s, 0), q = s.spieler[1];
  const nb = nachbar(s, p.feld, (f) => !f.tier && f.inhalt !== 'tier');
  leer(s, nb);
  q.feld = nb; q.ausgeschieden = true; q.pluenderbar = true; q.herzen = 0; q.hand.stein = 2;
  ausfuehren(s, { typ: 'bewegen', feld: nb });
  assert.equal(p.hand.stein, 2);
});

test('v6 S. 11: Startreihenfolge und Startfeld-Wahl: gleiche Würfe unabhängig von der Wahl, gewählte Felder werden genommen', async () => {
  const cfg = await standardLaden();
  for (const n of [2, 3, 4]) {
    const opt = { seed: 110 + n, modus: 'koop', sitze: sitze(n) };
    const r = startReihenfolge(cfg, opt);
    assert.equal(r.wurf.length, n);
    assert.equal(r.reihe[0], r.startSpieler, 'die Startperson wählt zuerst');
    assert.equal(Math.max(...r.wurf), r.wurf[r.startSpieler], 'Startperson hat den höchsten Wurf');
    const wahl = [...r.felder].reverse();
    const s = neuePartie(cfg, { ...opt, sitze: opt.sitze.map((x, k) => ({ ...x, startfeld: wahl[k] })) });
    assert.deepEqual(s.start.wurf, r.wurf, 'Würfe gleich');
    assert.deepEqual(s.start.wahl, wahl, 'Wahl übernommen');
    s.spieler.forEach((p, k) => {
      const erwartet = ((((wahl[k] - r.wurf[k] - 1) % 42) + 42) % 42) + 1;
      assert.equal(s.felder[p.feld].kuestenNr, erwartet, 'Würfelzahl Felder gegen den Uhrzeigersinn');
      assert.equal(s.felder[p.feld].inhalt, 'leer', 'Strandplättchen unter der Figur weg');
    });
  }
});

test('v6 S. 25–28: Karten heissen wie in der Anleitung', async () => {
  const cfg = await standardLaden();
  assert.equal(cfg.spezialkarten.karten.schaerfstein.name, 'Schärfstein');
  assert.equal(cfg.spezialkarten.karten.jagdmesser.name, 'Gezücktes Jagdmesser');
  assert.equal(cfg.spezialkarten.karten.duell.name, 'Duell-Herausforderung');
  assert.equal(cfg.tageskarten.karten.vulkanausstoss.name, 'Giftwolke');
  assert.equal(cfg.tageskarten.karten.sterne.name, 'Vollmond');
  const alle = JSON.stringify(cfg);
  assert.ok(!alle.includes('\u00df'), 'Schweizer Schreibweise ohne scharfes S');
});
