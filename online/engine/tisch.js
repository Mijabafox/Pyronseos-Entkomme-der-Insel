// Spieltisch: verwaltet eine ganze Partie samt Sitzen, KI-Mitspielern, Startfeld-Wahl und Handelsangeboten.
// Der Tisch ist die «Spielleitung», die entscheidet, was gilt. Er läuft gleich im Browser (lokales Spiel)
// und auf dem Server (Online-Spiel). Sein ganzer Zustand ist reines JSON und lässt sich speichern und laden.
//
// Ablauf:  new Tisch(cfg, optionen)  →  Phase «startwahl» (v6 S. 11)  →  Phase «spiel»  →  Ende
// Jede Eingabe kommt über  tisch.eingabe(platz, aktion)  und wird geprüft: Ist dieser Platz dran? Ist der Zug erlaubt?
// Was ein Platz sehen darf, liefert  tisch.paket(platz)  (verdeckte Informationen sind entfernt).
import { neuePartie, erlaubteAktionen, ausfuehren, istErlaubt, entscheider, handelPruefen, handelPartner, startReihenfolge } from './engine.js';
import { sicht } from './sicht.js';
import { ableiten } from './rng.js';
import { botErzeugen } from '../bots/bot.js';

export const MAX_BOT_SCHRITTE = 3000; // Sicherung gegen Endlosschleifen pro Eingabe
const LOG_MAX = 400;

export class Tisch {
  /**
   * @param {object} cfg  vollständige Konfiguration (config.json)
   * @param {object} opt  { seed, modus, sitze: [{ name, ki, stufe }] }
   */
  constructor(cfg, opt = null) {
    this.cfg = cfg;
    if (!opt) return; // wird von ausJSON befüllt
    this.daten = {
      format: 'pyronesos-tisch', version: 1,
      seed: opt.seed >>> 0, modus: opt.modus,
      sitze: opt.sitze.map((x) => ({ name: String(x.name ?? '').slice(0, 24) || 'Person', ki: !!x.ki, stufe: x.stufe ?? null })),
      phase: 'startwahl', start: null, s: null, zuege: [], angebot: null, nummer: 0, meldung: null,
    };
    const r = startReihenfolge(cfg, { seed: this.daten.seed, modus: this.daten.modus, sitze: this.daten.sitze });
    this.daten.start = { wurf: r.wurf, reihe: r.reihe, felder: r.felder, wahl: {}, startSpieler: r.startSpieler };
    this.weiter();
  }

  static ausJSON(cfg, daten) {
    const t = new Tisch(cfg);
    // Flache Kopie, damit das übergebene Objekt nicht die (grosse) Konfiguration angehängt bekommt.
    t.daten = { ...daten, s: daten.s ? { ...daten.s, cfg } : null };
    return t;
  }

  zuJSON() {
    const d = { ...this.daten };
    if (d.s) { const { cfg, ...rest } = d.s; void cfg; d.s = rest; if (d.s.log.length > LOG_MAX) d.s.log = d.s.log.slice(-LOG_MAX); }
    return JSON.parse(JSON.stringify(d));
  }

  get s() { return this.daten.s; }
  get phase() { return this.daten.phase; }

  // Wer muss gerade etwas tun? (Platz-Nummer oder null)
  wer() {
    const d = this.daten;
    if (d.phase === 'startwahl') return d.start.reihe.find((k) => d.start.wahl[k] === undefined) ?? null;
    if (d.phase === 'spiel' && !d.s.ende) return d.angebot ? d.angebot.mit : entscheider(d.s);
    return null;
  }

  // Eine Eingabe eines Menschen. Gibt null zurück, wenn sie gilt, sonst einen Fehlertext.
  eingabe(platz, a) {
    const d = this.daten;
    if (!a || typeof a !== 'object' || typeof a.typ !== 'string') return 'Ungültige Eingabe.';
    if (d.sitze[platz]?.ki) return 'Dieser Platz wird von der KI gespielt.';
    if (this.wer() !== platz) return 'Du bist gerade nicht dran.';
    const f = this.anwenden(platz, a);
    if (f) return f;
    this.weiter();
    return null;
  }

  anwenden(platz, a) {
    const d = this.daten;
    d.meldung = null;
    if (d.phase === 'startwahl') {
      if (a.typ !== 'startfeld') return 'Zuerst das Startfeld wählen.';
      if (!this.freieStartfelder().includes(a.nr)) return 'Dieses Startfeld ist nicht frei.';
      d.start.wahl[platz] = a.nr;
      if (this.wer() === null) this.partieBauen();
      d.nummer += 1;
      return null;
    }
    if (d.phase !== 'spiel' || d.s.ende) return 'Die Partie ist zu Ende.';
    if (d.angebot) {
      if (a.typ !== 'handelAntwort') return 'Zuerst das Handelsangebot beantworten.';
      return this.handelAbschliessen(!!a.ja, a.ja ? 'angenommen' : 'abgelehnt');
    }
    if (a.typ === 'handeln') {
      const angebot = { ...a, typ: 'handeln' };
      const fehler = handelPruefen(d.s, angebot);
      if (fehler) return fehler;
      d.angebot = { ...angebot, von: platz };
      d.nummer += 1;
      if (d.sitze[angebot.mit].ki) {
        const bot = this.bot(angebot.mit);
        const r = bot.handelAnnehmen(sicht(d.s, angebot.mit), angebot, d.s.aktiv);
        return this.handelAbschliessen(!!r.angenommen, r.grund ?? '');
      }
      return null;
    }
    if (!istErlaubt(d.s, a)) return 'Dieser Zug ist gerade nicht erlaubt.';
    ausfuehren(d.s, a);
    d.zuege.push(a);
    d.nummer += 1;
    return null;
  }

  handelAbschliessen(ja, grund) {
    const d = this.daten, a = d.angebot;
    d.angebot = null;
    const { von, ...aktion } = a; void von;
    if (ja && handelPruefen(d.s, aktion) === null) {
      ausfuehren(d.s, aktion);
      d.zuege.push(aktion);
      d.meldung = { an: a.von, text: `${d.sitze[a.mit].name} nimmt den Handel an.` };
    } else {
      d.s.log.push(`Tag ${d.s.tag} · ${d.sitze[a.mit].name} lehnt den Handel ab${grund && grund !== 'abgelehnt' ? `: ${grund}` : ''}`);
      d.meldung = { an: a.von, text: `${d.sitze[a.mit].name} lehnt den Handel ab.` };
    }
    d.nummer += 1;
    return null;
  }

  freieStartfelder() {
    const st = this.daten.start;
    const belegt = new Set(Object.values(st.wahl));
    return st.felder.filter((n) => !belegt.has(n));
  }

  partieBauen() {
    const d = this.daten;
    const sitze = d.sitze.map((x, k) => ({ name: x.name, ki: x.ki, stufe: x.stufe, startfeld: d.start.wahl[k] }));
    d.s = neuePartie(this.cfg, { seed: d.seed, modus: d.modus, sitze, protokoll: true });
    d.phase = 'spiel';
  }

  // KI-Plätze spielen, bis ein Mensch dran ist oder die Partie endet.
  weiter(max = MAX_BOT_SCHRITTE) {
    const d = this.daten;
    for (let n = 0; n < max; n++) {
      const w = this.wer();
      if (w === null || !d.sitze[w].ki) return;
      if (d.phase === 'startwahl') {
        // KI wählt das erste freie Startfeld.
        this.anwenden(w, { typ: 'startfeld', nr: this.freieStartfelder()[0] });
        continue;
      }
      if (d.angebot) { // KI beantwortet ein Angebot eines Menschen
        const r = this.bot(w).handelAnnehmen(sicht(d.s, w), d.angebot, d.s.aktiv);
        this.handelAbschliessen(!!r.angenommen, r.grund ?? '');
        continue;
      }
      this.botSchritt(w);
    }
    // Nur wenn die volle Sicherung ausgeschöpft ist und immer noch die KI dran ist: Partie abbrechen.
    const w = this.wer();
    if (max >= MAX_BOT_SCHRITTE && w !== null && d.sitze[w].ki && d.s && !d.s.ende) d.s.ende = { grund: 'abbruch', sieger: null, gewinner: [], nichtVerloren: [], tag: d.s.tag };
  }

  bot(i) {
    this.bots ??= {};
    if (!this.bots[i]) {
      const x = this.daten.sitze[i];
      this.bots[i] = botErzeugen({ index: i, stufe: x.stufe ?? this.cfg.ki?.standardStufe ?? 'normal', seed: ableiten(this.daten.seed, `bot${i}-${this.daten.zuege.length}`), cfg: this.cfg });
    }
    return this.bots[i];
  }

  botSchritt(i) {
    const d = this.daten, s = d.s;
    const bot = this.bot(i);
    bot.mem?.beobachten?.(sicht(s, i));
    const aktionen = erlaubteAktionen(s);
    if (!aktionen.length) { s.ende = { grund: 'abbruch', sieger: null, gewinner: [], nichtVerloren: [], tag: s.tag }; return; }
    let a = bot.entscheiden(sicht(s, i), aktionen);
    if (a?.typ === 'handeln') {
      // Ein Bot bietet einem Menschen nichts an (das würde den Menschen mitten im fremden Zug unterbrechen).
      const partner = a.mit;
      if (handelPruefen(s, a) === null && d.sitze[partner]?.ki) {
        const r = this.bot(partner).handelAnnehmen(sicht(s, partner), a, s.aktiv);
        if (r.angenommen) { ausfuehren(s, a); d.zuege.push(a); d.nummer += 1; return; }
      }
      a = null;
    }
    if (!a || !istErlaubt(s, a)) a = aktionen.find((x) => x.typ === 'zugBeenden') ?? aktionen[0];
    ausfuehren(s, a);
    d.zuege.push(a);
    d.nummer += 1;
  }

  // Alles, was der Platz `platz` sehen und tun darf. Wird ans Gerät geschickt.
  paket(platz) {
    const d = this.daten;
    const basis = {
      nummer: d.nummer, platz, phase: d.phase, modus: d.modus,
      sitze: d.sitze.map((x) => ({ name: x.name, ki: x.ki })),
      wer: this.wer(),
      meldung: d.meldung?.an === platz ? d.meldung.text : null,
    };
    if (d.phase === 'startwahl') {
      return { ...basis, start: { wurf: d.start.wurf, reihe: d.start.reihe, felder: d.start.felder, wahl: d.start.wahl, frei: this.freieStartfelder() } };
    }
    const s = d.s;
    const ich = platz ?? 0;
    const dran = !s.ende && this.wer() === platz && !d.sitze[platz]?.ki;
    let aktionen = [];
    let partner = [];
    if (dran && !d.angebot) {
      aktionen = erlaubteAktionen(s);
      partner = handelPartner(s);
    }
    const { cfg, ...sv } = sicht(s, ich); void cfg; // die Konfiguration hat jedes Gerät selbst
    return {
      ...basis,
      sicht: sv,
      aktionen,
      handelPartner: partner,
      angebot: d.angebot && (d.angebot.mit === platz || d.angebot.von === platz) ? d.angebot : null,
      log: logFuer(s.log),
      ende: s.ende,
    };
  }
}

// Protokollzeilen für die Geräte: ohne Seed (damit niemand die Kartenreihenfolge ausrechnen kann) und ohne KI-Pläne.
export function logFuer(log, n = 120) {
  return log.slice(-n).filter((l) => !/plant:/.test(l)).map((l) => l.replace(/ mit Seed \d+/, ''));
}
