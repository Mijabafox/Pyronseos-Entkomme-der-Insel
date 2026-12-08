// Tests der Online-Räume (Server-Logik mit Test-Speicher statt Supabase).
import test from 'node:test';
import assert from 'node:assert/strict';
import { standardLaden } from '../engine/config.js';
import { raumErstellen, beitreten, zustand, zug, platzSchluessel } from '../server/logik.js';
import { testSpeicher } from '../server/speicher-test.js';

function rng(seed) { let x = seed >>> 0; return () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296); }

async function vorbereiten(modus = 'pvp', n = 3, ki = []) {
  const cfg = await standardLaden();
  const sp = testSpeicher();
  const sitze = Array.from({ length: n }, (_, k) => ({ name: k === 0 ? 'Ana' : '', ki: ki.includes(k) }));
  const raum = await raumErstellen(sp, cfg, 'g0', { modus, sitze });
  return { cfg, sp, code: raum.code };
}

test('Server: Raum erstellen, beitreten, Warteraum, starten', async () => {
  const { cfg, sp, code } = await vorbereiten('koop', 3, [2]);
  assert.match(code, /^PYR-\d{4}$/);
  let p = await zustand(sp, cfg, 'g0', code);
  assert.equal(p.phase, 'lobby'); assert.equal(p.ersteller, true);
  assert.deepEqual(p.sitze.map((x) => x.frei), [false, true, false]);
  assert.deepEqual(await beitreten(sp, cfg, 'g1', { raum: code, name: 'Ben' }), { platz: 1 });
  assert.equal((await beitreten(sp, cfg, 'g1', { raum: code, name: 'Ben' })).platz, 1, 'nochmals beitreten = gleicher Platz');
  await assert.rejects(beitreten(sp, cfg, 'g2', { raum: code, name: 'Cem' }), /voll/);
  await assert.rejects(zug(sp, cfg, 'g1', { raum: code, aktion: { typ: 'starten' } }), /Nur wer den Raum erstellt/);
  const r = await zug(sp, cfg, 'g0', { raum: code, aktion: { typ: 'starten' } });
  assert.equal(r.paket.phase, 'startwahl');
  assert.equal(sp.sichtZeilen.get(`${code}/1`).geraet, 'g1', 'Sicht für Ben gespeichert');
  assert.equal(sp.sichtZeilen.has(`${code}/2`), false, 'keine Sicht für die KI');
  await assert.rejects(beitreten(sp, cfg, 'g3', { raum: code, name: 'Dan' }), /läuft schon/);
  await assert.rejects(zustand(sp, cfg, 'fremd', code), /nicht dabei/);
});

test('Server: Partie über mehrere Geräte bis zum Ende, nur wer dran ist, darf ziehen', async () => {
  const { cfg, sp, code } = await vorbereiten('pvp', 3, []);
  await beitreten(sp, cfg, 'g1', { raum: code, name: 'Ben' });
  await beitreten(sp, cfg, 'g2', { raum: code, name: 'Cem' });
  await zug(sp, cfg, 'g0', { raum: code, aktion: { typ: 'starten' } });
  const z = rng(4);
  let falsch = 0;
  for (let k = 0; k < 6000; k++) {
    const p0 = await zustand(sp, cfg, 'g0', code);
    if (p0.ende) break;
    const wer = p0.wer;
    const g = `g${wer}`;
    const andere = `g${(wer + 1) % 3}`;
    const p = await zustand(sp, cfg, g, code);
    if (k % 50 === 0) { const r = await zug(sp, cfg, andere, { raum: code, aktion: { typ: 'zugBeenden' } }); if (r.fehler) falsch++; }
    let a;
    if (p.phase === 'startwahl') a = { typ: 'startfeld', nr: p.start.frei[0] };
    else if (p.angebot) a = { typ: 'handelAntwort', ja: z() < 0.5 };
    else { const bew = p.aktionen.filter((x) => x.typ === 'bewegen'); a = bew.length && z() < 0.6 ? bew[Math.floor(z() * bew.length)] : p.aktionen[Math.floor(z() * p.aktionen.length)]; }
    const r = await zug(sp, cfg, g, { raum: code, aktion: a });
    assert.equal(r.fehler, null, JSON.stringify(a));
  }
  assert.ok(falsch > 0, 'Züge vom falschen Gerät werden abgelehnt');
  const ende = await zustand(sp, cfg, 'g1', code);
  assert.ok(ende.ende, 'Partie beendet');
  assert.equal(sp.raeume.get(code).status, 'beendet');
});

test('Server: Sichten verraten keine fremden Handkarten und keinen Seed', async () => {
  const { cfg, sp, code } = await vorbereiten('pvp', 2, []);
  await beitreten(sp, cfg, 'g1', { raum: code, name: 'Ben' });
  await zug(sp, cfg, 'g0', { raum: code, aktion: { typ: 'starten' } });
  const seed = sp.raeume.get(code).tisch.seed;
  for (let k = 0; k < 2; k++) { const p = await zustand(sp, cfg, 'g0', code); const g = `g${p.wer}`; const q = await zustand(sp, cfg, g, code); await zug(sp, cfg, g, { raum: code, aktion: { typ: 'startfeld', nr: q.start.frei[0] } }); }
  const s = sp.raeume.get(code).tisch.s;
  const zeile = sp.sichtZeilen.get(`${code}/0`);
  const text = JSON.stringify(zeile);
  assert.ok(!text.includes(String(seed)) || String(seed).length < 4, 'Seed nicht in der Sicht');
  assert.equal(zeile.sicht.sicht.spieler[1].hand, null, 'fremde Rohstoffe verdeckt (PvP)');
  assert.equal(zeile.sicht.sicht.tagesStapel, null);
  assert.ok(s.tagesStapel.length > 0);
});

test('Server: Platz per geheimem Link auf ein anderes Gerät holen (Link gilt einmal)', async () => {
  const { cfg, sp, code } = await vorbereiten('koop', 2, [1]);
  const { platz, schluessel } = await platzSchluessel(sp, 'g0', code);
  await assert.rejects(beitreten(sp, cfg, 'neu', { raum: code, platz, schluessel: 'falsch' }), /ungültig/);
  assert.deepEqual(await beitreten(sp, cfg, 'neu', { raum: code, platz, schluessel }), { platz: 0 });
  await assert.rejects(zustand(sp, cfg, 'g0', code), /nicht dabei/, 'altes Gerät ist draussen');
  assert.equal((await zustand(sp, cfg, 'neu', code)).platz, 0);
  await assert.rejects(beitreten(sp, cfg, 'dritt', { raum: code, platz, schluessel }), /ungültig/, 'Link gilt nur einmal');
});

test('Server: gleichzeitige Speicherung wird erkannt und wiederholt', async () => {
  const { cfg, sp, code } = await vorbereiten('koop', 3, []);
  const [a, b] = await Promise.all([beitreten(sp, cfg, 'g1', { raum: code, name: 'Ben' }), beitreten(sp, cfg, 'g2', { raum: code, name: 'Cem' })]);
  assert.notEqual(a.platz, b.platz);
});
