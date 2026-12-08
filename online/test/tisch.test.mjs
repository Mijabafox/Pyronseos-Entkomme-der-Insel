// Tests für den Spieltisch (gemeinsam für lokales Spiel und Server).
import test from 'node:test';
import assert from 'node:assert/strict';
import { standardLaden } from '../engine/config.js';
import { Tisch } from '../engine/tisch.js';

const sitze = (menschen, n) => Array.from({ length: n }, (_, k) => ({ name: `P${k + 1}`, ki: k >= menschen }));

// Spielt für alle menschlichen Plätze zufällige erlaubte Züge (deterministisch).
function zufallsZug(t, z) {
  const w = t.wer();
  const p = t.paket(w);
  if (p.phase === 'startwahl') return t.eingabe(w, { typ: 'startfeld', nr: p.start.frei[0] });
  if (p.angebot) return t.eingabe(w, { typ: 'handelAntwort', ja: z() < 0.5 });
  const a = p.aktionen;
  const bew = a.filter((x) => x.typ === 'bewegen');
  const x = bew.length && z() < 0.6 ? bew[Math.floor(z() * bew.length)] : a[Math.floor(z() * a.length)];
  return t.eingabe(w, x);
}
function rng(seed) { let x = seed >>> 0; return () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296); }

test('Tisch: Startfeld-Wahl nach v6 S. 11, die Startperson wählt zuerst', async () => {
  const cfg = await standardLaden();
  const t = new Tisch(cfg, { seed: 5, modus: 'koop', sitze: sitze(3, 3) });
  assert.equal(t.phase, 'startwahl');
  const erste = t.wer();
  assert.equal(erste, t.daten.start.startSpieler);
  assert.equal(t.eingabe((erste + 1) % 3, { typ: 'startfeld', nr: 1 }), 'Du bist gerade nicht dran.');
  assert.equal(t.eingabe(erste, { typ: 'startfeld', nr: 15 }), null);
  assert.equal(t.eingabe(t.wer(), { typ: 'startfeld', nr: 15 }), 'Dieses Startfeld ist nicht frei.');
  t.eingabe(t.wer(), { typ: 'startfeld', nr: 1 });
  t.eingabe(t.wer(), { typ: 'startfeld', nr: 29 });
  assert.equal(t.phase, 'spiel');
  assert.deepEqual(t.s.start.wahl[erste], 15);
});

test('Tisch: nur wer dran ist, darf ziehen; KI-Plätze spielen selbst', async () => {
  const cfg = await standardLaden();
  const t = new Tisch(cfg, { seed: 6, modus: 'koop', sitze: sitze(1, 3) });
  while (t.phase === 'startwahl') t.eingabe(t.wer(), { typ: 'startfeld', nr: t.paket(t.wer()).start.frei[0] });
  assert.equal(t.wer(), 0, 'nach den KI-Zügen ist der Mensch dran');
  const p1 = t.paket(1);
  assert.deepEqual(p1.aktionen, [], 'KI-Platz bekommt keine Aktionen');
  assert.ok(t.paket(0).aktionen.length > 0);
});

test('Tisch: Paket verrät weder Seed noch verdeckte Stapel noch fremde Handkarten (PvP)', async () => {
  const cfg = await standardLaden();
  const t = new Tisch(cfg, { seed: 7, modus: 'pvp', sitze: sitze(2, 2) });
  const z = rng(3);
  for (let k = 0; k < 300 && !t.s?.ende; k++) zufallsZug(t, z);
  const p = t.paket(0);
  const text = JSON.stringify(p);
  assert.ok(!text.includes(`"seed":${t.daten.seed}`), 'kein Seed');
  assert.ok(!/Seed \d/.test(text), 'kein Seed im Protokoll');
  assert.equal(p.sicht.spezialStapel, null); assert.equal(p.sicht.tagesStapel, null); assert.equal(p.sicht.rng, null);
  assert.equal(p.sicht.cfg, undefined);
  if (!t.s.ende) assert.equal(p.sicht.spieler[1].karten, null, 'fremde Spezialkarten verdeckt');
});

test('Tisch: Speichern und Laden (JSON) vor jedem Zug ergibt exakt dieselbe Partie', async () => {
  const cfg = await standardLaden();
  const a = new Tisch(cfg, { seed: 8, modus: 'koop', sitze: sitze(3, 3) });
  let b = Tisch.ausJSON(cfg, a.zuJSON());
  const za = rng(9), zb = rng(9);
  for (let k = 0; k < 600 && !a.s?.ende; k++) {
    assert.equal(zufallsZug(a, za), null);
    b = Tisch.ausJSON(cfg, JSON.parse(JSON.stringify(b.zuJSON()))); // wie auf dem Server: laden, ziehen, speichern
    assert.equal(zufallsZug(b, zb), null);
  }
  const ohneLog = (t) => { const d = t.zuJSON(); d.s.log = d.s.log.slice(-50); return JSON.stringify(d); };
  assert.equal(ohneLog(a), ohneLog(b));
});

test('Tisch: Handel zwischen zwei Menschen braucht die Antwort des Partners', async () => {
  const cfg = await standardLaden();
  const t = new Tisch(cfg, { seed: 9, modus: 'koop', sitze: sitze(2, 2) });
  while (t.phase === 'startwahl') t.eingabe(t.wer(), { typ: 'startfeld', nr: t.paket(t.wer()).start.frei[0] });
  const i = t.wer(), j = 1 - i;
  const s = t.s;
  s.spieler[j].feld = s.spieler[i].feld; s.zug.phase = 'bewegung';
  s.spieler[i].hand.holz = 2; s.spieler[j].hand.stein = 1;
  assert.equal(t.eingabe(i, { typ: 'handeln', mit: j, gebe: { holz: 2 }, erhalte: { stein: 1 } }), null);
  assert.equal(t.wer(), j, 'der Partner muss antworten');
  assert.equal(t.paket(j).angebot.mit, j);
  assert.equal(t.eingabe(j, { typ: 'handelAntwort', ja: true }), null);
  assert.equal(s.spieler[i].hand.stein, 1); assert.equal(s.spieler[j].hand.holz, 2);
  assert.equal(t.wer(), i, 'danach geht der Zug weiter');
  assert.match(t.paket(i).meldung, /nimmt den Handel an/);
});

test('Tisch: Partie mit Mensch und KI läuft bis zum Ende durch', async () => {
  const cfg = await standardLaden();
  for (const [modus, n] of [['koop', 3], ['team', 4], ['pvp', 3]]) {
    const t = new Tisch(cfg, { seed: 10 + n, modus, sitze: sitze(1, n) });
    const z = rng(n);
    for (let k = 0; k < 20000 && !(t.s?.ende); k++) assert.equal(zufallsZug(t, z), null);
    assert.ok(t.s.ende, `${modus}: Partie beendet`);
  }
});
