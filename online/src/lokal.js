// Lokale Verbindung: Der Spieltisch läuft im Browser. Für Partien auf einem Gerät (gegen die KI oder
// zu mehreren, das Gerät wird weitergereicht). Die Partie wird nach jedem Zug im Browser gespeichert.
import { Tisch } from '../engine/tisch.js';
import { speicher } from './dom.js';

const SCHLUESSEL = 'pyronesos-lokal';
const KI_PAUSE_MS = 450; // KI-Züge nacheinander zeigen, damit man ihnen folgen kann

export function lokaleVerbindung(cfg, { neu = null, verlassen }) {
  let tisch;
  if (neu) tisch = new LangsamerTisch(cfg, neu);
  else {
    const daten = speicher.lesen(SCHLUESSEL);
    if (!daten) return null;
    tisch = LangsamerTisch.laden(cfg, daten);
  }
  const menschen = tisch.daten.sitze.map((x, k) => (x.ki ? null : k)).filter((k) => k !== null);
  let hoerer = null;

  const sichtPlatz = () => {
    const w = tisch.wer();
    if (w !== null && !tisch.daten.sitze[w].ki) return w;
    // Wenn die KI dran ist oder die Partie fertig ist: Sicht des letzten Menschen
    return sichtPlatz.letzter ?? menschen[0] ?? 0;
  };
  const melden = () => {
    const platz = sichtPlatz();
    sichtPlatz.letzter = platz;
    speicher.schreiben(SCHLUESSEL, tisch.zuJSON());
    hoerer?.(tisch.paket(platz));
  };

  // KI-Schritte einzeln mit Pause abspielen
  const kiLaufen = () => {
    clearTimeout(kiLaufen.t);
    const w = tisch.wer();
    if (w === null || !tisch.daten.sitze[w].ki) return;
    kiLaufen.t = setTimeout(() => { tisch.einSchritt(); melden(); kiLaufen(); }, KI_PAUSE_MS);
  };

  return {
    titel: 'Lokal',
    mehrereMenschen: menschen.length > 1,
    abonnieren(fn) { hoerer = fn; melden(); kiLaufen(); },
    async senden(a) {
      const f = tisch.eingabe(sichtPlatz(), a);
      melden();
      kiLaufen();
      return f;
    },
    verlassen() { clearTimeout(kiLaufen.t); hoerer = null; verlassen(); },
  };
}

export const lokalGespeichert = () => !!speicher.lesen(SCHLUESSEL)?.s && !speicher.lesen(SCHLUESSEL)?.s?.ende;
export const lokalLoeschen = () => speicher.loeschen(SCHLUESSEL);

// Tisch, der die KI nicht sofort durchspielt, sondern Schritt für Schritt (für die Anzeige).
class LangsamerTisch extends Tisch {
  static laden(cfg, daten) { const t = new LangsamerTisch(cfg); t.daten = daten; if (daten.s) daten.s.cfg = cfg; return t; }
  weiter() { /* nichts: die Anzeige ruft einSchritt() auf */ }
  einSchritt() { Tisch.prototype.weiter.call(this, 1); }
}
