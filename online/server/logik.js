// Server-Logik der Online-Räume. Unabhängig von Vercel und Supabase: Die Datenbank kommt als «Speicher»
// herein (siehe speicher-supabase.js und, für Tests, speicher-test.js). So lässt sich alles mit node --test prüfen.
//
// Ein Raum ist ein JSON-Objekt:
// { code, modus, ersteller, status: 'lobby'|'laeuft'|'beendet', version,
//   sitze: [{ name, ki, geraet, schluessel }], tisch: <Tisch-JSON oder null> }
import { randomInt, randomBytes } from 'node:crypto';
import { Tisch } from '../engine/tisch.js';
import { validieren } from '../engine/validator.js';

export class Fehler extends Error {
  constructor(text, status = 400) { super(text); this.status = status; }
}

const MODI = ['koop', 'team', 'pvp'];
const nameSauber = (n) => String(n ?? '').replace(/[<>]/g, '').trim().slice(0, 24);
const neuerSchluessel = () => randomBytes(18).toString('base64url');

/** Raum erstellen. Platz 0 gehört dem erstellenden Gerät. */
export async function raumErstellen(speicher, cfg, geraet, { modus, sitze }) {
  if (!MODI.includes(modus)) throw new Fehler('Unbekannter Modus.');
  if (!Array.isArray(sitze) || sitze.length < 2 || sitze.length > 4) throw new Fehler('2 bis 4 Plätze.');
  const v = validieren(cfg, { modus, spieler: sitze.length });
  if (!v.ok) throw new Fehler(v.fehler.join(' '));
  const name = nameSauber(sitze[0]?.name) || 'Person 1';
  const raum = {
    modus, ersteller: geraet, status: 'lobby', version: 1,
    sitze: sitze.map((x, k) => ({
      name: k === 0 ? name : x.ki ? `KI ${k}` : '',
      ki: k === 0 ? false : !!x.ki,
      geraet: k === 0 ? geraet : null,
      schluessel: neuerSchluessel(),
    })),
    tisch: null,
  };
  for (let versuch = 0; versuch < 20; versuch++) {
    raum.code = `PYR-${String(randomInt(0, 10000)).padStart(4, '0')}`;
    if (await speicher.anlegen(raum)) { await sichtenSchreiben(speicher, cfg, raum); return raum; }
  }
  throw new Fehler('Kein freier Raumcode gefunden, bitte nochmals versuchen.', 503);
}

/** Einem Raum beitreten oder (mit Platz und Schlüssel) einen Platz auf dieses Gerät holen. */
export async function beitreten(speicher, cfg, geraet, { raum: code, name, platz, schluessel }) {
  return mitRaum(speicher, cfg, code, (raum) => {
    if (schluessel !== undefined && schluessel !== null) {
      const s = raum.sitze[platz];
      if (!s || s.ki || s.schluessel !== schluessel) throw new Fehler('Dieser Link ist ungültig.', 403);
      for (const x of raum.sitze) if (x.geraet === geraet) x.geraet = null; // ein Gerät, ein Platz
      s.geraet = geraet;
      s.schluessel = neuerSchluessel(); // der Link gilt nur einmal
      return { platz };
    }
    const schon = raum.sitze.findIndex((x) => x.geraet === geraet);
    if (schon >= 0) return { platz: schon, unveraendert: true };
    if (raum.status !== 'lobby') throw new Fehler('Diese Partie läuft schon. Frag nach einem Link «Auf anderem Gerät weiterspielen».', 409);
    const frei = raum.sitze.findIndex((x) => !x.ki && !x.geraet);
    if (frei < 0) throw new Fehler('Der Raum ist voll.', 409);
    raum.sitze[frei].geraet = geraet;
    raum.sitze[frei].name = nameSauber(name) || `Person ${frei + 1}`;
    return { platz: frei };
  });
}

/** Stand für das eigene Gerät. */
export async function zustand(speicher, cfg, geraet, code) {
  const raum = await speicher.laden(code);
  if (!raum) throw new Fehler('Diesen Raum gibt es nicht.', 404);
  const platz = raum.sitze.findIndex((x) => x.geraet === geraet);
  if (platz < 0) throw new Fehler('Du bist in diesem Raum nicht dabei.', 403);
  return paketFuer(cfg, raum, platz);
}

/** Eine Eingabe: Partie starten (Warteraum) oder ein Spielzug. */
export async function zug(speicher, cfg, geraet, { raum: code, aktion }) {
  let fehler = null, platz = -1;
  const raum = await mitRaum(speicher, cfg, code, (r) => {
    platz = r.sitze.findIndex((x) => x.geraet === geraet);
    if (platz < 0) throw new Fehler('Du bist in diesem Raum nicht dabei.', 403);
    if (r.status === 'lobby') {
      if (aktion?.typ !== 'starten') throw new Fehler('Die Partie hat noch nicht begonnen.');
      if (r.ersteller !== geraet) throw new Fehler('Nur wer den Raum erstellt hat, kann starten.', 403);
      r.sitze.forEach((x, k) => { if (!x.ki && !x.geraet) { x.ki = true; x.name = `KI ${k}`; } });
      const t = new Tisch(cfg, { seed: randomInt(1, 2 ** 31), modus: r.modus, sitze: r.sitze.map((x) => ({ name: x.name, ki: x.ki })) });
      r.tisch = t.zuJSON();
      r.status = 'laeuft';
      return;
    }
    const t = Tisch.ausJSON(cfg, r.tisch);
    fehler = t.eingabe(platz, aktion);
    if (fehler) return false; // nichts geändert, nicht speichern
    r.tisch = t.zuJSON();
    if (t.s?.ende) r.status = 'beendet';
  });
  return { fehler, paket: paketFuer(cfg, raum, platz) };
}

/** Geheimer Link, um den eigenen Platz auf ein anderes Gerät zu holen. */
export async function platzSchluessel(speicher, geraet, code) {
  const raum = await speicher.laden(code);
  if (!raum) throw new Fehler('Diesen Raum gibt es nicht.', 404);
  const platz = raum.sitze.findIndex((x) => x.geraet === geraet);
  if (platz < 0) throw new Fehler('Du bist in diesem Raum nicht dabei.', 403);
  return { platz, schluessel: raum.sitze[platz].schluessel };
}

// Laden, ändern, mit Versionsprüfung speichern. Hat ein anderes Gerät gleichzeitig gespeichert, wird neu geladen
// und die Änderung nochmals versucht (höchstens 4 Mal). Gibt `ändern` false zurück, wird nichts gespeichert.
async function mitRaum(speicher, cfg, code, aendern) {
  for (let versuch = 0; versuch < 4; versuch++) {
    const raum = await speicher.laden(code);
    if (!raum) throw new Fehler('Diesen Raum gibt es nicht.', 404);
    const alt = raum.version;
    const erg = aendern(raum);
    if (erg === false || erg?.unveraendert) return erg?.unveraendert ? { ...erg } : raum;
    raum.version = alt + 1;
    if (await speicher.speichern(raum, alt)) {
      await sichtenSchreiben(speicher, cfg, raum);
      return erg && typeof erg === 'object' ? { ...erg } : raum;
    }
  }
  throw new Fehler('Gerade sehr viel los, bitte nochmals tippen.', 409);
}

// Für jeden besetzten Platz das eigene Paket speichern (Realtime verteilt es an das Gerät).
async function sichtenSchreiben(speicher, cfg, raum) {
  const pakete = paketeFuer(cfg, raum);
  const zeilen = raum.sitze.flatMap((x, k) => (x.geraet ? [{ platz: k, geraet: x.geraet, version: raum.version, sicht: pakete[k] }] : []));
  await speicher.sichten(raum.code, zeilen);
}

export function paketFuer(cfg, raum, platz) {
  if (raum.status === 'lobby' || !raum.tisch) {
    return {
      nummer: raum.version, phase: 'lobby', code: raum.code, modus: raum.modus, platz, ersteller: raum.sitze[platz]?.geraet === raum.ersteller,
      sitze: raum.sitze.map((x) => ({ name: x.name, ki: x.ki, frei: !x.ki && !x.geraet })),
    };
  }
  const t = Tisch.ausJSON(cfg, raum.tisch);
  return { ...t.paket(platz), nummer: raum.version, code: raum.code };
}

// Alle Pakete eines Raums auf einmal (ein Tisch statt einer pro Platz)
export function paketeFuer(cfg, raum) {
  const t = raum.tisch ? Tisch.ausJSON(cfg, raum.tisch) : null;
  return raum.sitze.map((_, k) => (t && raum.status !== 'lobby' ? { ...t.paket(k), nummer: raum.version, code: raum.code } : paketFuer(cfg, raum, k)));
}
