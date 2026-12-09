// Spieltisch der Online-Version im Look von V13: Brett in der Mitte, Stapel und Würfelschale links,
// Spielerablagen mit Spielerkarte, Werkzeugen, Rohstoff- und Spezialkarten, Floss-Tableau rechts, Protokoll.
// Der Tisch rechnet nichts selbst: Er zeigt das Paket, das dieser Platz sehen darf, und schickt Eingaben
// an die Verbindung (lokal: Spieltisch im Browser, online: Server).
import { $, $$, esc, dialog, dialogZu, meldung } from './dom.js';
import { TischAnsicht } from './tisch-ansicht.js';
import { brettSvg, HALB, SE, RAHMEN } from './brett.js';
import { bild, spielerFarbe, chipOrt } from './bilder.js';
import { spezialKarte, tagesKarte, rueckseite, routenKarte } from './karten.js';
import { charakterText, rezeptName, rezeptSymbol } from './texte.js';
import { ROHSTOFFE, rohstoffText } from '../engine/config.js';
import {
  craftGrund, flossGrund, wrackGrund, trinkenGrund, feuerZaehlt, ketteInfo, routenBesitzer, zielStrand, flossKosten, wrackKosten,
  kasseGesamt, kasseAufFeld, rezeptKosten, kampfBonus, tierZiel, siegChance, MODUS_NAME, TEAM_NAMEN, koopFeuerFehlende, shelterGrund,
  ergebnisVon, ERGEBNIS_NAME,
} from '../engine/engine.js';
import { gruppe, herzenMax, fliehende, istGross, gruppenSchluessel } from '../engine/kern.js';
import { tagesKarteDef } from '../engine/effekte.js';
import { STRANDRING } from '../engine/brett.js';
import { pixel } from '../engine/hex.js';
import { ROHSTOFF, ROHSTOFF_SYMBOL, TIER, ENDE } from '../engine/namen.js';

const TEAM_SYMBOL = ['☀️', '🌙'];
const B = HALB;
const WELT = { x: -1210, y: -500, w: 2420, h: 1010 };
const PANEL_ORT = [[520, -470], [860, -470], [520, 0], [860, 0]];
const STAPEL_IM_RAHMEN = { tag: 'oben_rechts', spezial: 'unten_rechts', route: 'unten_links' };
const WERKZEUG_NAME = { axt: 'Steinaxt', hacke: 'Spitzhacke', holzspeer: 'Holzspeer', steinmachete: 'Machete' };
const MODUS_KURZ = { koop: 'Koop', team: 'Team', pvp: 'PvP' };
const handy = () => window.matchMedia('(max-width: 760px)').matches;

/**
 * @param {HTMLElement} el  Ziel-Element
 * @param {object} cfg      Konfiguration
 * @param {object} vb       Verbindung: { titel, abonnieren(fn), senden(aktion) → Promise<Fehler|null>, verlassen(), mehrereMenschen, teilen?, geraetWechsel? }
 */
export function spielAnzeigen(el, cfg, vb) {
  const p = new Partie(el, cfg, vb);
  vb.abonnieren((paket) => p.paketNeu(paket));
}

class Partie extends TischAnsicht {
  constructor(rahmen, cfg, vb) {
    super(WELT);
    this.cfg = cfg;
    this.vb = vb;
    this.pk = null;
    this.s = null;
    this.spur = [];
    this.panelZu = new Set();
    this.leisteZu = handy();
    this.logZu = handy();
    this.buehne = [];
    this.gesehenEreignis = null;
    this.gesehenTag = null;
    this.logLaenge = 0;
    this.letzterPlatz = null;
    this.decke = false;
    this.sendet = false;
    this.endeGezeigt = false;
    this.angebotGezeigt = null;
    this.ansicht = null; // 'lobby' | 'startwahl' | 'tisch'
    document.body.classList.add('tisch-sichtbar');
    rahmen.innerHTML = `
      <header id="toolbar" class="toolbar"></header>
      <div id="hinweisleiste" class="hinweisleiste"></div>
      <main id="ansicht-spiel" class="spiel-ansicht"></main>
      <div id="buehne" class="buehne" hidden></div>`;
    this.el = $('#ansicht-spiel', rahmen);
  }

  // ---------------- Daten ----------------
  // Aus dem Paket einen Zustand bauen, mit dem die Regel-Hilfen der Engine rechnen können.
  // Verdeckte Stapel kommen nur als Anzahl an und werden als leere Listen dieser Länge nachgebildet.
  zustandAus(pk) {
    const sv = pk.sicht, n = sv.anzahl ?? {};
    const leer = (k) => Array.from({ length: k ?? 0 }, () => null);
    return { ...sv, cfg: this.cfg, log: pk.log ?? [], tagesStapel: leer(n.tagesStapel), spezialStapel: leer(n.spezialStapel), routenStapel: leer(n.routenStapel), tierBeutel: leer(n.tierBeutel), routenAblage: leer(n.routenAblage) };
  }

  get sitze() { return this.pk?.sitze ?? []; }
  get wer() { return this.pk?.wer ?? null; }
  get ich() { return this.pk?.platz ?? 0; }
  ichDran() { const pk = this.pk; return !!pk && !pk.ende && pk.wer === pk.platz && !this.decke && !this.sendet; }
  aktionen() { return this.ichDran() ? this.pk.aktionen ?? [] : []; }
  hat(a) { const t = JSON.stringify(a); return this.aktionen().some((x) => JSON.stringify(x) === t); }

  paketNeu(pk) {
    const alt = this.s;
    const neuerPlatz = this.letzterPlatz !== null && pk.platz !== this.letzterPlatz;
    this.pk = pk;
    if (pk.meldung) meldung(pk.meldung);
    if (pk.phase === 'lobby') { this.ansicht = 'lobby'; this.lobby(); return; }
    if (pk.phase === 'startwahl') { this.ansicht = 'startwahl'; this.letzterPlatz = pk.platz; this.startwahl(); return; }
    this.s = this.zustandAus(pk);
    // Bewegungen der anderen als Spur zeigen
    if (alt) {
      this.s.spieler.forEach((p, i) => {
        const von = alt.spieler[i]?.feld;
        if (i !== pk.platz && von && von !== p.feld) this.spur = [...this.spur.filter((x) => x.spieler !== i), { spieler: i, von, nach: p.feld }].slice(-4);
        if (i === pk.platz && von !== p.feld) this.spur = this.spur.filter((x) => x.spieler !== i);
      });
    }
    if (this.ansicht !== 'tisch') this.einhaengen();
    if (this.vb.mehrereMenschen && neuerPlatz && !pk.ende) this.uebergabe();
    this.letzterPlatz = pk.platz;
    this.nachAenderung();
    if (pk.angebot && pk.angebot.mit === pk.platz && !this.decke) this.angebotFrage();
    else if (pk.ende && !this.endeGezeigt) { this.endeGezeigt = true; setTimeout(() => this.endeDialog(), 600); }
  }

  async mensch(a) {
    if (!this.ichDran()) return;
    const s = this.s;
    if (a.typ === 'craften' && a.rezept === 'lagerfeuer' && feuerZaehlt(s, s.spieler[this.ich].feld) === false) {
      const d = dialog(`<h2>🔥 Lagerfeuer bauen?</h2><p>Dieses Lagerfeuer verletzt den Mindestabstand und zählt nicht zur Signalfeuer-Kette. Es wärmt und heilt aber trotzdem.</p><div class="dialog-knoepfe"><button type="button" data-zu>Abbrechen</button><button type="button" class="haupt" id="trotzdem">Trotzdem bauen</button></div>`);
      $('#trotzdem', d).addEventListener('click', () => { dialogZu(); this.senden(a); });
      return;
    }
    this.senden(a);
  }

  async senden(a) {
    if (this.sendet) return;
    this.sendet = true;
    this.el.classList.add('wartet');
    try {
      const f = await this.vb.senden(a);
      if (f) { this.meldung = f; meldung(f, 'fehler'); }
      else this.meldung = null;
    } catch (e) {
      meldung(`Verbindung: ${e.message}`, 'fehler');
    } finally {
      this.sendet = false;
      this.el.classList.remove('wartet');
      if (this.s) this.render();
    }
  }

  // ---------------- Aufbau ----------------
  einhaengen() {
    this.ansicht = 'tisch';
    this.el.innerHTML = this.geruestHtml({ seitenleiste: true, log: true });
    this.tischBedienung();
    this.kamera = null;
    requestAnimationFrame(() => this.startKamera());
  }

  // Am Handy: Brett bildschirmfüllend, sonst der ganze Tisch.
  startKamera() {
    if (!handy()) { this.zentrieren(); return; }
    const f = this.flaeche();
    const z = Math.min(1, (f.w - 16) / (2 * B));
    this.kamera = { z, x: f.w / 2, y: f.h / 2 };
    this.kameraSetzen();
  }

  // Hot-Seat: Gerät weitergeben, Hand bis zur Bestätigung verdecken.
  uebergabe() {
    const name = this.sitze[this.ich]?.name ?? '';
    this.decke = true;
    const d = dialog(`<h2><span class="punkt" style="background:${spielerFarbe[this.ich]}"></span>${esc(name)} ist dran</h2><p class="hinweis">Bitte das Gerät weitergeben. Rohstoffe und Karten werden erst nach dem Bestätigen sichtbar.</p><div class="dialog-knoepfe"><button type="button" class="haupt" id="los">Ich bin ${esc(name)}</button></div>`);
    d.addEventListener('cancel', (e) => e.preventDefault(), { once: true });
    $('#los', d).addEventListener('click', () => { this.decke = false; dialogZu(); this.render(); if (this.pk.angebot?.mit === this.pk.platz) this.angebotFrage(); });
  }

  // Neue Tageskarten und Karten-Ereignisse gross in der Tischmitte zeigen.
  nachAenderung() {
    const s = this.s;
    const neu = [];
    if (this.gesehenEreignis === null) this.gesehenEreignis = s.ereignisse.at(-1)?.nr ?? 0;
    if (s.tagesKarte !== this.gesehenTag) {
      this.gesehenTag = s.tagesKarte;
      const d = tagesKarteDef(s);
      neu.push({ titel: `☀️ Tag ${s.tag}`, html: tagesKarte(this.cfg, s.tagesKarte, 'gross'), text: d?.text ?? '' });
    }
    for (const e of s.ereignisse) {
      if (e.nr <= this.gesehenEreignis) continue;
      this.gesehenEreignis = e.nr;
      const name = esc(s.spieler[e.spieler]?.name ?? '');
      if (e.art === 'gezogen') neu.push({ titel: `🂠 ${name} zieht eine Handkarte`, html: e.karte ? spezialKarte(this.cfg, e.karte, 'gross') : rueckseite('spezial', 'gross'), text: e.karte ? 'auf die Hand' : 'verdeckt', farbe: spielerFarbe[e.spieler] });
      else if (e.art === 'route') neu.push({ titel: `🧭 ${name} zieht eine Routenkarte`, html: routenKarte(e.karte, !!e.karte, 'gross'), text: e.ergebnis, farbe: spielerFarbe[e.spieler] });
      else neu.push({ titel: e.art === 'gespielt' ? `▶ ${name} spielt eine Karte aus` : `❗ ${name} zieht eine Sofort-Karte`, html: spezialKarte(this.cfg, e.karte, 'gross'), text: e.ergebnis, farbe: spielerFarbe[e.spieler] });
    }
    if (neu.length && !this.decke) this.buehneZeigen(neu);
    this.render();
  }

  buehneZeigen(karten) {
    const el = $('#buehne');
    this.buehne = [...(el.hidden ? [] : this.buehne), ...karten].slice(-6);
    // Wenn andere am Zug sind, schliesst die Bühne von selbst.
    const ms = this.pk.wer !== this.pk.platz ? 2800 : null;
    el.innerHTML = `<div class="buehne-rahmen" role="dialog" aria-label="Karten in der Tischmitte"><div class="buehne-karten">${this.buehne.map((k) => `<figure class="buehne-platz" style="--farbe:${k.farbe ?? 'var(--primaer)'}"><figcaption class="buehne-titel">${k.titel}</figcaption><div class="buehne-karte">${k.html}</div>${k.text ? `<div class="buehne-text">${esc(k.text)}</div>` : ''}</figure>`).join('')}</div>
      <div class="buehne-fuss"><button type="button" class="haupt" id="buehneOk">OK</button><span class="hinweis">${ms ? 'schliesst von selbst' : 'Tippen schliesst'}</span></div></div>`;
    el.hidden = false;
    const zu = () => { clearTimeout(this.buehneTimer); el.hidden = true; this.buehne = []; };
    $('#buehneOk').addEventListener('click', zu);
    el.onclick = (e) => { if (e.target === el) zu(); };
    clearTimeout(this.buehneTimer);
    if (ms) this.buehneTimer = setTimeout(zu, ms);
  }

  tagKarteZeigen() {
    const s = this.s, d = tagesKarteDef(s);
    this.buehneZeigen([{ titel: `☀️ Tag ${s.tag}`, html: tagesKarte(this.cfg, s.tagesKarte, 'gross'), text: d?.text ?? '' }]);
  }

  // ---------------- Darstellung ----------------
  render() {
    if (this.ansicht !== 'tisch' || !this.s) return;
    this.renderKopf(); this.renderTisch(); this.renderLeiste(); this.renderProtokoll(); this.minimapZeichnen();
  }

  toolbarHtml(innen) {
    const pk = this.pk;
    return `<div class="tb-gruppe tb-titel"><span class="tb-logo">🏝️<span class="tb-text"> Pyronesos</span></span><span class="tb-modus">${esc(MODUS_KURZ[pk?.modus] ?? '')}</span></div>
      ${innen}
      <div class="tb-gruppe tb-rechts">
        ${this.vb.teilen ? '<button type="button" id="tbTeilen" title="Mitspielende einladen">🔗<span class="tb-text"> Einladen</span></button>' : ''}
        ${this.ansicht === 'tisch' ? '<button type="button" id="tbMich" title="Meine Ablage zeigen">🧑<span class="tb-text"> Meine Ablage</span></button><button type="button" id="tbZentrieren" title="Ganzen Tisch zeigen">⌖</button>' : ''}
        <button type="button" id="tbMenue" title="Menü">☰<span class="tb-text"> Menü</span></button>
      </div>`;
  }

  toolbarVerdrahten() {
    $('#tbTeilen')?.addEventListener('click', () => this.vb.teilen());
    $('#tbMich')?.addEventListener('click', () => this.panelZeigen(this.ich));
    $('#tbZentrieren')?.addEventListener('click', () => this.zentrieren());
    $('#tbMenue')?.addEventListener('click', () => this.menue());
    $('#tbWetter')?.addEventListener('click', () => this.tagKarteZeigen());
  }

  renderKopf() {
    const s = this.s, pk = this.pk;
    const d = tagesKarteDef(s);
    $('#toolbar').innerHTML = this.toolbarHtml(`<div class="tb-gruppe tb-tag"><span class="tag-anzeige">Tag <b>${s.tag}</b>/${s.tag + s.tagesStapel.length}</span>
      <button type="button" class="wetter" id="tbWetter" title="${esc(d?.text ?? 'Tageskarte')} – gross zeigen">${esc(d?.symbol ?? '')}<span class="wetter-text"> ${esc(d?.name ?? '')}</span></button>
      <span class="tb-raum hinweis">${esc(this.vb.titel)}</span></div>`);
    this.toolbarVerdrahten();
    const leiste = $('#hinweisleiste');
    if (pk.ende) {
      const r0 = ergebnisVon(s, this.ich);
      leiste.innerHTML = `<span class="was-jetzt"><b>Partie zu Ende:</b> ${esc(ENDE[pk.ende.grund] ?? pk.ende.grund)} · Tag ${pk.ende.tag}${r0 ? ` · ${esc(s.spieler[this.ich].name)}: <b>${ERGEBNIS_NAME[r0]}</b>` : ''}</span><button type="button" id="hlEnde">Ergebnis</button>`;
      $('#hlEnde').addEventListener('click', () => this.endeDialog());
      return;
    }
    const wer = this.wer, p = s.spieler[wer];
    const ki = this.sitze[wer]?.ki;
    const meins = wer === this.ich;
    const knoepfe = [];
    if (meins && this.ichDran()) {
      const haupt = s.zug.phase === 'weitsicht_wuerfeln' ? [{ typ: 'wuerfeln' }, '🎲 Würfeln'] : s.zug.phase === 'kampf' ? [{ typ: 'kaempfen' }, '⚔️ Kämpfen'] : ['bewegung', 'aktion'].includes(s.zug.phase) ? [{ typ: 'zugBeenden' }, 'Zug beenden'] : null;
      if (haupt && this.hat(haupt[0])) knoepfe.push(`<button type="button" class="haupt" data-aktion='${esc(JSON.stringify(haupt[0]))}'>${haupt[1]}</button>`);
      knoepfe.push(`<button type="button" id="hlAblage" title="Deine Aktionen in deiner Ablage">🧑 Meine Aktionen</button>`);
    }
    const warten = pk.angebot && pk.angebot.mit !== this.ich ? ` – wartet auf die Antwort von ${esc(this.sitze[pk.angebot.mit]?.name ?? '')} zum Handel` : '';
    leiste.innerHTML = `${s.fluchtRunde ? '<span class="tipp">⛵ Erste Flucht geglückt – die Runde wird zu Ende gespielt.</span>' : ''}<span class="was-jetzt"><span class="punkt" style="background:${spielerFarbe[wer]}"></span><b>${meins ? 'Du' : esc(p.name)}</b>${ki ? ' 🤖' : ''}: ${esc(phaseText(s))}${meins ? ` – ${esc(phaseHilfe(s))}` : warten}</span>
      ${this.meldung ? `<span class="tipp">💡 ${esc(this.meldung)}</span>` : ''}${knoepfe.join('')}`;
    for (const k of $$('[data-aktion]', leiste)) k.addEventListener('click', () => this.mensch(JSON.parse(k.dataset.aktion)));
    $('#hlAblage')?.addEventListener('click', () => this.panelZeigen(this.ich));
  }

  zielFelder() {
    const m = new Map();
    for (const a of this.aktionen()) if (['bewegen', 'aufdecken', 'fliehen', 'rauch'].includes(a.typ) && a.feld) m.set(a.feld, a);
    return m;
  }

  renderTisch() {
    const s = this.s, b = this.ich, sv = s;
    const ziele = this.zielFelder();
    const g = gruppe(s, b);
    const info = ketteInfo(s, g);
    const nr = new Map(Object.values(s.felder).filter((f) => f.kuestenNr !== null).map((f) => [f.kuestenNr, f.key]));
    const richtungSichtbar = (sv.spieler[routenBesitzer(s, g) ?? 0]?.route ?? 'verdeckt') !== 'verdeckt';
    const svg = brettSvg(sv, {
      ziele: new Set(ziele.keys()),
      kette: { gueltig: new Set(info.kette.map((n) => nr.get(n))), ungueltig: new Set(info.ungueltig.map((n) => nr.get(n))) },
      spur: this.spur, sammelfeld: s.sammelfeld,
      zielStrand: richtungSichtbar ? new Set(zielStrand(s, g)) : new Set(),
      hervor: this.wer !== null && this.wer !== this.ich ? s.spieler[s.aktiv]?.feld : null,
      trinken: this.hat({ typ: 'trinken' }) ? s.spieler[s.aktiv].feld : null,
    });
    const inhalt = $('.welt-inhalt', this.el);
    const scroll = new Map($$('.spieler-panel', inhalt).map((p) => [p.dataset.panel, $('.panel-inhalt', p)?.scrollTop ?? 0]));
    inhalt.innerHTML = `
      <div class="brett-platz" style="left:${-B}px;top:${-B}px;width:${2 * B}px;height:${2 * B}px">${svg}</div>
      ${this.stapelHtml(sv)}
      ${sv.spieler.map((p, i) => this.panelHtml(sv, p, i)).join('')}`;
    for (const p of $$('.spieler-panel', inhalt)) { const i = $('.panel-inhalt', p); if (i) i.scrollTop = scroll.get(p.dataset.panel) ?? 0; }
    for (const f of $$('.feld.ziel', inhalt)) f.addEventListener('click', () => { if (this.gezogen) return; const a = ziele.get(f.dataset.feld); if (a) this.mensch(a); });
    for (const k of $$('[data-aktion]', inhalt)) k.addEventListener('click', () => this.mensch(JSON.parse(k.dataset.aktion)));
    for (const k of $$('[data-panel-klapp]', inhalt)) k.addEventListener('click', () => { const i = Number(k.dataset.panelKlapp); if (this.panelZu.has(i)) this.panelZu.delete(i); else this.panelZu.add(i); this.renderTisch(); this.minimapZeichnen(); });
    $('#handelKnopf', inhalt)?.addEventListener('click', () => this.handelDialog());
    $('[data-tageskarte]', inhalt)?.addEventListener('click', () => this.tagKarteZeigen());
    for (const k of $$('[data-gross]', inhalt)) k.addEventListener('click', () => dialog(`<h2>${esc(k.dataset.gross)}</h2><div class="gross-bild">${k.innerHTML}</div><div class="dialog-knoepfe"><button type="button" class="haupt" data-zu>Schliessen</button></div>`));
    this.kameraSetzen();
  }

  stapelHtml(sv) {
    const s = this.s;
    const d = tagesKarteDef(s);
    const zahl = (n) => `${n} Karte${n === 1 ? '' : 'n'}`;
    // Tages-, Spezial- und Routenkarten liegen in den Rahmen des Brettbildes.
    const imRahmen = (id, name, n, extra = '') => {
      const r = RAHMEN[STAPEL_IM_RAHMEN[id]];
      return `<div class="stapel auf-brett" style="left:${r.x.toFixed(1)}px;top:${r.y.toFixed(1)}px;width:${r.breite.toFixed(1)}px;height:${r.hoehe.toFixed(1)}px" title="${esc(name)} – Karten zieht das Spiel selbst">
        <div class="stapel-karten">${rueckseite(id, `brett-stapel${n ? '' : ' leer'}`)}</div>
        <div class="stapel-info"><div class="stapel-name">${esc(name)}</div><div class="stapel-zahl">${zahl(n)}</div>${extra}</div></div>`;
    };
    const stapel = (x, y, name, karte, unter) => `<div class="stapel" style="left:${x}px;top:${y}px"><div class="stapel-karten">${karte}</div><div class="stapel-name">${name}</div><div class="stapel-zahl">${unter}</div></div>`;
    const wuerfe = s.wuerfe.slice(-6);
    const letzter = wuerfe.at(-1);
    const vorrat = sv.vorrat;
    return [
      imRahmen('tag', 'Tageskarten', s.tagesStapel.length, `<div class="stapel-zahl">Ablage ${s.tagesAblage.length}</div>`),
      imRahmen('spezial', 'Spezialkarten', s.spezialStapel.length, `<div class="stapel-zahl">Ablage ${s.spezialAblage.length}</div>`),
      imRahmen('route', 'Routenkarten', s.routenStapel.length),
      `<div class="vorrat-auslage" style="left:-1190px;top:-470px"><div class="schale-titel">🪵 Rohstoffkarten ${vorrat ? '<span class="hinweis">Vorrat</span>' : '<span class="hinweis">Vorrat unbegrenzt</span>'}</div>
        <div class="rohstoff-karten">${ROHSTOFFE.map((r) => `<div class="rohstoff-karte${vorrat && !vorrat[r] ? ' null' : ''}" title="${ROHSTOFF[r]}: ${vorrat ? vorrat[r] : '∞'}"><img src="${bild.rohstoff(r)}" alt="${ROHSTOFF[r]}" draggable="false"/><b>${vorrat ? vorrat[r] : '∞'}</b></div>`).join('')}</div></div>`,
      stapel(-1190, -290, 'Heute', `<div data-tageskarte title="${esc(d?.text ?? '')} – Tippen: gross">${tagesKarte(this.cfg, s.tagesKarte, 'mini')}</div>`, `${esc(d?.symbol ?? '')} ${esc(d?.name ?? '')} · Tippen = gross`),
      stapel(-1015, -290, 'Spezial-Ablage', s.spezialAblage.length ? `<div data-gross="Spezial-Ablage: ${esc(s.cfg.spezialkarten.karten[s.spezialAblage.at(-1)]?.name ?? '')}">${spezialKarte(this.cfg, s.spezialAblage.at(-1), 'mini')}</div>` : '<div class="karte mini leer"></div>', s.spezialAblage.length ? 'oberste Karte · Tippen = gross' : 'leer'),
      stapel(-1190, -40, 'Tier-Zugbeutel', `<div class="beutel${s.tierBeutel.length ? '' : ' leer'}"><div class="beutel-knoten"></div><div class="beutel-motiv">🐾</div><div class="beutel-name">${s.tierBeutel.length}</div></div>`, `${zahl(s.tierBeutel.length)} · Ablage ${s.tierAblage.length}`),
      `<div class="wuerfelschale" style="left:-1190px;top:290px"><div class="schale-titel">🎲 Würfelschale</div>
        <div class="schale-boden">${wuerfe.length ? wuerfe.map((w) => `<div class="wuerfel w-${w.wuerfel}" style="--farbe:${spielerFarbe[w.spieler] ?? 'var(--primaer)'}" title="${esc(w.zweck ?? '')}"><span class="w-art">${w.wuerfel}</span><span class="w-wert">${w.wert}</span></div>`).join('') : '<span class="leer-hinweis">leer</span>'}</div>
        <div class="schale-zweck">${letzter ? `${esc(s.spieler[letzter.spieler]?.name ?? '')}: ${esc(letzter.zweck ?? '')}` : 'Noch nicht gewürfelt'}</div></div>`,
    ].join('');
  }

  panelHtml(sv, p, i) {
    const s = this.s;
    const [x, y] = PANEL_ORT[i] ?? [520 + (i % 2) * 340, -470 + Math.floor(i / 2) * 470];
    const aktiv = i === this.wer && !s.ende;
    const meinZug = aktiv && i === this.ich && this.ichDran();
    const offen = meinZug || !this.panelZu.has(i);
    const team = sv.teams ? (sv.teams[0].includes(sv.spieler[i].id) ? 0 : 1) : null;
    const max = herzenMax(s, s.spieler[i]);
    const status = p.geflohen ? '<span class="status geflohen">⛵ geflohen</span>' : p.vomBrett ? '<span class="status aus">✖ geplündert, vom Brett</span>' : p.ausgeschieden ? '<span class="status aus">✖ ausgeschieden (plünderbar)</span>' : p.liegt ? '<span class="status liegt">🩹 K.O.</span>' : '';
    const wer = this.sitze[i]?.ki ? '<span title="KI">🤖</span>' : i === this.ich ? '<span title="Du">🧑 du</span>' : '<span title="Mensch">🧑</span>';
    const kopf = `<header class="panel-kopf"><span class="punkt" style="background:${spielerFarbe[i]}"></span><b class="panel-name">${esc(p.name)}</b> ${wer}${team !== null ? ` <span class="hinweis" title="${TEAM_NAMEN[team]}">${TEAM_SYMBOL[team]}</span>` : ''}${aktiv ? ' <span class="am-zug">am Zug</span>' : ''}
      <span class="panel-kurz">❤️${p.herzen} ⚡${p.energie}${p.route ? ' 🗺️' : ''}</span><button type="button" class="panel-klapp" data-panel-klapp="${i}" title="${offen ? 'Einklappen' : 'Aufklappen'}" ${meinZug ? 'disabled' : ''}>${offen ? '▾' : '▸'}</button></header>`;
    if (!offen) return `<section class="spieler-panel zu${aktiv ? ' ist-aktiv' : ''}" data-panel="${i}" style="left:${x}px;top:${y}px;--farbe:${spielerFarbe[i]}">${kopf}</section>`;
    const char = p.charakter ? s.cfg.charaktere[p.charakter] : null;
    const karte = char
      ? `<div class="spielerkarte" data-gross="${esc(char.name)}" title="${esc(`${char.name}: ${charakterText(s.cfg, p.charakter)} – Herzen ${p.herzen}, Energie ${p.energie}`)}"><img src="${bild.charakter(p.charakter)}" alt="Spielerkarte ${esc(char.name)}" draggable="false"/>
          <img class="chip" src="${bild.herz}" alt="Herzen ${p.herzen}" style="${chipOrt(p.herzen, 'herz')}" draggable="false"/><img class="chip" src="${bild.energie}" alt="Energie ${p.energie}" style="${chipOrt(p.energie, 'energie')}" draggable="false"/></div>`
      : `<div class="spielerkarte verdeckt"><img src="${bild.charakterRueckseite}" alt="Spielerkarte (verdeckt)" draggable="false"/><div class="sk-werte"><span title="Herzen"><img src="${bild.herz}" alt=""/> ${p.herzen}/${max}</span><span title="Energie"><img src="${bild.energie}" alt=""/> ${p.energie}/${s.cfg.figur.energie}</span></div></div>`;
    // Werkzeuge und Waffen liegen offen vor der Person, höchstens 1 pro Sorte.
    const platz = (id, name, n) => `<div class="ausruestung-karte${n ? '' : ' leer'}" title="${esc(n ? `${name}${n > 1 ? ` × ${n}` : ''}` : `${name}: noch nicht gebaut`)}">${n && bild.werkzeug(id) ? `<img src="${bild.werkzeug(id)}" alt="${esc(name)}" draggable="false"/>` : `<span>${esc(name)}</span>`}${n > 1 ? `<b class="ausruestung-anzahl">×${n}</b>` : ''}</div>`;
    const au = p.ausruestung;
    const ausruestung = p.ausruestungBekannt === false
      ? '<div class="ausruestung-karten"><div class="ausruestung-karte leer" title="Werkzeuge und Waffen verdeckt"><span>verdeckt</span></div></div>'
      : `<div class="ausruestung-karten" title="Werkzeuge und Waffen liegen offen vor der Person (höchstens 1 pro Sorte)">${platz('axt', 'Steinaxt', au.axt)}${platz('hacke', 'Spitzhacke', au.hacke)}${platz('holzspeer', 'Holzspeer', au.holzspeer)}${platz('steinmachete', 'Machete', au.steinmachete)}</div>`;
    const rohstoffe = p.hand
      ? `<div class="rohstoff-karten">${ROHSTOFFE.map((r) => `<div class="rohstoff-karte${p.hand[r] ? '' : ' null'}" title="${ROHSTOFF[r]}: ${p.hand[r]}"><img src="${bild.rohstoff(r)}" alt="${ROHSTOFF[r]}" draggable="false"/><b>${p.hand[r]}</b></div>`).join('')}</div>`
      : `<div class="rohstoffe verdeckt">🂠 ${p.anzahlRohstoffe ?? 0} Rohstoffe verdeckt</div>`;
    const karten = p.karten
      ? (p.karten.length ? `<div class="hand-raster">${p.karten.map((k) => `<div data-gross="${esc(s.cfg.spezialkarten.karten[k]?.name ?? k)}">${spezialKarte(s.cfg, k, 'hand')}</div>`).join('')}</div>` : '<div class="hinweis">Keine Spezialkarten</div>')
      : (p.anzahlKarten ? `<div class="hand-raster">${Array.from({ length: p.anzahlKarten }, () => rueckseite('spezial', 'hand')).join('')}</div>` : '<div class="hinweis">Keine Spezialkarten</div>');
    const route = p.route ? `<div class="route-zeile" title="Die Routenkarte liegt verdeckt vor der Person (keine Handkarte)."><div class="route-karte">${routenKarte(p.route, p.route !== 'verdeckt')}</div><span>🗺️ Routenkarte liegt ${s.modus === 'koop' ? 'offen' : 'verdeckt'} vor der Figur ${p.route === 'verdeckt' ? '(Richtung geheim)' : `– Abschnitt <b>${esc(p.route)}</b>`}</span></div>` : '';
    let aktionen = '';
    if (meinZug) aktionen = `<div class="panel-aktionen">${this.aktionenHtml()}</div>`;
    else if (aktiv) aktionen = `<div class="panel-aktionen"><b>${this.sitze[i]?.ki ? '🤖' : '🧑'} ist dran</b> <span class="hinweis">${esc(phaseText(s))}</span></div>`;
    return `<section class="spieler-panel${aktiv ? ' ist-aktiv' : ''}${i === this.ich ? ' meins' : ''}" data-panel="${i}" style="left:${x}px;top:${y}px;--farbe:${spielerFarbe[i]}">${kopf}
      <div class="panel-inhalt">
        <div class="karten-reihe">${karte}${ausruestung}</div>
        <div class="charakter-text hinweis">${char ? `${esc(char.symbol)} <b>${esc(char.name)}</b>: ${esc(charakterText(s.cfg, p.charakter))}` : 'Charakter verdeckt'} ${status}</div>
        ${rohstoffe}
        ${route}<div class="panel-zeile"><b>Handkarten:</b> Rohstoffe oben, Spezialkarten</div>${karten}
      </div>${aktionen}</section>`;
  }

  aktionenHtml() {
    const s = this.s, p = s.spieler[this.ich];
    const ak = this.aktionen();
    const knopf = (a, text, haupt = false, grund = null) => (this.hat(a) ? `<button type="button" class="${haupt ? 'haupt' : ''}" data-aktion='${esc(JSON.stringify(a))}'>${text}</button>` : grund ? `<button type="button" disabled title="${esc(grund)}">${text}</button>` : '');
    const z = s.zug, teile = [];
    const rezepte = () => Object.keys(s.cfg.crafting.rezepte).filter((r) => s.cfg.crafting.rezepte[r].aktiv).map((r) => knopf({ typ: 'craften', rezept: r }, `${rezeptSymbol(r)} ${rezeptName(r)} <small>${rohstoffText(rezeptKosten(s, p, r))}</small>`, false, craftGrund(s, r))).join('');
    switch (z.phase) {
      case 'weitsicht_wuerfeln': teile.push(`<div><b>1 · Weitsicht</b> W${s.cfg.zug.weitsicht.wuerfel} würfeln, dann Plättchen im Umkreis ${z.weitsichtRadius} aufdecken.</div>`, `<div class="knopf-reihe">${knopf({ typ: 'wuerfeln' }, '🎲 Würfeln', true)}</div>`); break;
      case 'weitsicht_waehlen': teile.push(`<div><b>Aufdecken</b>: noch ${z.weitsichtOffen} markierte${z.weitsichtOffen === 1 ? 's' : ''} Plättchen auf dem Brett antippen${z.aufdeckenQuelle ? ` (${esc(z.aufdeckenQuelle)})` : ''}.</div>`); break;
      case 'kampf': {
        const k = z.kampf, chance = Math.round(100 * siegChance(tierZiel(s, k.tier), kampfBonus(s, p)));
        teile.push(`<div class="kampf-zeile"><img src="${bild.tier(k.tier)}" width="44" alt=""/> <span><b>Kampf gegen ${esc(TIER[k.tier]?.name)}</b>: W6 + ${kampfBonus(s, p)} ≥ ${tierZiel(s, k.tier)} (${chance} %). Sieg: Nahrung, weiterziehen erlaubt. Niederlage: −${s.cfg.tiere.schaden[k.tier] ?? 1} Herz${(s.cfg.tiere.schaden[k.tier] ?? 1) === 1 ? '' : 'en'}, ${k.hinterhalt || k.steht ? 'du bleibst stehen' : istGross(s, k.tier) ? 'zurück aufs Herkunftsfeld, das Tier bleibt' : 'das Tier verschwindet, du bleibst stehen'}, der Zug endet. ${ak.some((a) => a.typ === 'fliehen') ? 'Oder markiertes Feld antippen = Flucht.' : '<b>Pflichtkampf, kein Ausweichen.</b>'}</span></div>`, `<div class="knopf-reihe">${knopf({ typ: 'kaempfen' }, '⚔️ Kämpfen', true)}</div>`);
        break;
      }
      case 'wahl': teile.push(`<div><b>${esc(z.wahl.quelle)}</b>: wähle</div>`, `<div class="knopf-reihe">${z.wahl.optionen.map((o) => knopf({ typ: 'wahl', index: o.index }, esc(o.name))).join('')}</div>`); break;
      case 'rauch': {
        const r = z.rauch;
        teile.push(`<div><b>💨 Verloren!</b> Du hast eine Rauchbombe: 0 Schaden${r.art === 'duell' ? ', keine Beute' : ''}. Tippe ein markiertes, nicht verdecktes Nachbarfeld an (${rauchEnergie(s)} Energie)${r.art === 'tier' ? ', danach geht dein Zug normal weiter' : ''}.</div>`, `<div class="knopf-reihe">${knopf({ typ: 'rauch', feld: null }, 'Rauchbombe nicht einsetzen')}</div>`);
        break;
      }
      case 'beute': teile.push(`<div><b>Duell gewonnen!</b> Genau eins – wähle die Beute von ${esc(s.spieler[z.beute.von].name)}:</div>`, `<div class="knopf-reihe">${ak.filter((a) => a.typ === 'beute').map((a) => knopf(a, { karte: '🂠 1 Handkarte blind ziehen', route: '🗺️ Verdeckte Routenkarte nehmen' }[a.wahl] ?? esc(a.wahl), true)).join('')}</div>`); break;
      case 'aktion': {
        teile.push('<div><b>3 · Nach dem Abbau</b>: jetzt nur noch craften (beliebig viele Rezepte, auch mit den gerade abgebauten Rohstoffen), dann endet der Zug.</div>');
        teile.push(`<details class="rezepte" open><summary>🛠 Craften</summary><div class="rezept-raster">${rezepte()}</div></details>`);
        teile.push(`<div class="knopf-reihe">${knopf({ typ: 'zugBeenden' }, 'Zug beenden', true)}</div>`);
        break;
      }
      default: {
        teile.push('<div class="hinweis"><b>2 · Unterwegs</b>: Feld auf dem Brett antippen = gehen. Essen, Bauen, Karten, Handeln und Duell beliebig dazwischen. <b>3 · Zum Schluss</b>: Abbauen oder Kompass bergen oder Rasten. Abbauen, Kompass bergen, Trinken, Shelter und Duell beenden den Zug.</div>');
        teile.push(`<div class="knopf-reihe">${knopf({ typ: 'abbauen' }, '⛏ Abbauen (Zugende)')}${knopf({ typ: 'trinken' }, '💧 Trinken (Zugende)', false, trinkenGrund(s) === 'kein Wasserfeld' ? null : trinkenGrund(s))}${knopf({ typ: 'shelterErholen' }, `⛺ In den Shelter (+${s.cfg.zug.rastenShelter} Energie, Zugende)`, false, shelterGrund(s) === 'kein Shelter auf diesem Feld' ? null : shelterGrund(s))}${knopf({ typ: 'essen' }, '🍖 Essen (+3 Energie)')}${knopf({ typ: 'kompassBergen' }, `🧭 Kompass bergen (${s.cfg.zug.kompassEnergie} Energie, Zugende)`, true)}</div>`);
        teile.push(`<details class="rezepte"><summary>🛠 Craften (auch die Bandage: wird direkt eingesetzt)</summary><div class="rezept-raster">${rezepte()}</div></details>`);
        teile.push(`<div class="knopf-reihe">${knopf({ typ: 'flossBauen', art: 'solide' }, '🛶 Solides Floss', true, flossGrund(s, 'solide'))}${knopf({ typ: 'flossBauen', art: 'not' }, '🛶 Not-Floss (W6)', false, flossGrund(s, 'not'))}${knopf({ typ: 'wrackReparieren' }, '✈️ Wrack reparieren', true, wrackGrund(s))}</div>`);
        const extra = ak.filter((a) => ['reanimieren', 'sammelfeld', 'angreifen', 'duell'].includes(a.typ)).map((a) => knopf(a, a.typ === 'reanimieren' ? `🩹 ${esc(s.spieler[a.ziel].name)} wiederbeleben` : a.typ === 'sammelfeld' ? `📍 Sammelfeld Strand ${s.felder[a.feld].kuestenNr}` : a.typ === 'angreifen' ? `⚔️ ${esc(s.spieler[a.ziel].name)} angreifen (Zugende)` : `⚔️ Fern-Duell (Karte) gegen ${esc(s.spieler[a.ziel].name)} (Zugende)`));
        if (extra.length) teile.push(`<div class="knopf-reihe">${extra.join('')}</div>`);
        teile.push(`<div class="knopf-reihe">${this.pk.handelPartner?.length ? '<button type="button" id="handelKnopf">🤝 Handeln / Schenken</button>' : ''}${knopf({ typ: 'zugBeenden' }, z.schritte === 0 && !z.abgebaut ? (s.felder[p.feld].shelter ? `Zug beenden (im Shelter bleiben, +${s.cfg.zug.rastenShelter})` : 'Zug beenden (rasten)') : 'Zug beenden', true)}</div>`);
      }
    }
    const joker = ak.filter((a) => a.typ === 'joker');
    if (joker.length) teile.push(`<div class="knopf-reihe"><span class="hinweis">Handkarten:</span>${joker.map((a) => knopf(a, `${esc(s.cfg.spezialkarten.karten[a.karte]?.name)}: ${esc(s.cfg.spezialkarten.karten[a.karte]?.ausspielen.find((o) => o.wahl === a.wahl)?.name ?? a.wahl)}`)).join('')}</div>`);
    return teile.join('');
  }

  // Seitenleiste rechts: Floss-Tableau, Signalfeuer-Kette, Gruppe. Einklappbar.
  renderLeiste() {
    const s = this.s, b = this.ich;
    const el = $('#seitenleiste', this.el);
    this.el.classList.toggle('leiste-zu', this.leisteZu);
    if (this.leisteZu) {
      el.innerHTML = '<button type="button" class="leiste-klapp" data-leiste-klapp title="Aufklappen">◂</button><div class="leiste-kurz">🛶<br>🔥<br>👥</div>';
    } else {
      const scroll = $('.leiste-inhalt', el)?.scrollTop ?? 0;
      el.innerHTML = `<div class="leiste-kopf"><b>Floss und Spieler</b> <span class="hinweis">${esc(MODUS_NAME[s.modus])}</span><button type="button" class="leiste-klapp" data-leiste-klapp title="Einklappen (mehr Platz für das Brett)">▸</button></div>
        <div class="leiste-inhalt">${this.flossHtml(s, b)}${this.ketteHtml(s)}${this.gruppeHtml(s)}</div>`;
      $('.leiste-inhalt', el).scrollTop = scroll;
      for (const z of $$('[data-zeige]', el)) z.addEventListener('click', () => { if (handy()) { this.leisteZu = true; this.renderLeiste(); } this.panelZeigen(Number(z.dataset.zeige)); });
    }
    $('[data-leiste-klapp]', el).addEventListener('click', () => { this.leisteZu = !this.leisteZu; this.renderLeiste(); this.minimapZeichnen(); });
  }

  flossHtml(sv, b) {
    const s = this.s;
    const fw = s.cfg.fluchtwege;
    if (!fw.floss.aktiv && !fw.wrack.aktiv) return '';
    const g = gruppe(s, b);
    const koop = s.modus === 'koop';
    const kasse = sv.spieler.every((p, k) => !g.includes(k) || p.hand) ? kasseGesamt(s, g) : null;
    const amSammel = koop && s.sammelfeld && kasse ? kasseAufFeld(s, s.sammelfeld, g) : null;
    const teil = (titel, kosten, klein = false, zusatz = '') => {
      const arten = ROHSTOFFE.filter((r) => kosten[r]);
      const zeilen = arten.map((r) => {
        const ok = kasse && kasse[r] >= kosten[r];
        return `<tr class="${ok ? 'ok' : ''}"><td>${ROHSTOFF_SYMBOL[r]} ${ROHSTOFF[r]}</td><td>${kosten[r]}</td><td>${kasse ? kasse[r] : '?'}</td><td>${amSammel ? amSammel[r] : '–'}</td><td><span class="haken">${ok ? '✓' : '○'}</span></td></tr>`;
      }).join('');
      const fehlt = kasse ? arten.filter((r) => kasse[r] < kosten[r]).map((r) => `${kosten[r] - kasse[r]} ${ROHSTOFF[r]}`).join(', ') : null;
      return `<div class="floss-teil${klein ? ' klein' : ''}"><b>${titel}</b><table class="floss-tabelle"><tr><th></th><th title="pro Person × fliehende Figuren">benötigt</th><th title="Vorrat der Gruppe insgesamt">Gruppe</th><th title="Figuren auf dem Sammelfeld">Sammelf.</th><th></th></tr>${zeilen}</table>
        <div class="fehlt-zeile">${fehlt === null ? '<span class="hinweis">Rohstoffe der anderen verdeckt</span>' : fehlt ? `Fehlt noch: <b>${fehlt}</b>` : '<span class="erfuellt">✓ Material komplett</span>'}${zusatz}</div></div>`;
    };
    const besitzer = routenBesitzer(s, g);
    const richtung = besitzer === null ? null : sv.spieler[besitzer].route;
    const ziel = new Set(zielStrand(s, g));
    const n = fliehende(s);
    const amOrt = koop ? (s.sammelfeld ? g.filter((i) => s.spieler[i].feld === s.sammelfeld && !s.spieler[i].liegt && !s.spieler[i].ausgeschieden).length : 0)
      : Math.max(0, ...[...ziel].map((f) => g.filter((i) => s.spieler[i].feld === f && !s.spieler[i].liegt).length));
    const amBoden = g.filter((i) => s.spieler[i].liegt).length;
    const sturm = tagesKarteDef(s)?.effekte?.some((e) => e.typ === 'flossSperre');
    const haken = [
      [besitzer !== null, besitzer !== null ? `Routenkarte liegt vor ${esc(s.spieler[besitzer].name)}${richtung && richtung !== 'verdeckt' ? `: Abschnitt <b>${esc(richtung)}</b>` : ''}` : 'Routenkarte (Kompass unter einem der 6 Vulkanfelsen durch Betreten finden, mit Spitzhacke bergen)'],
      [besitzer !== null && ziel.has(s.spieler[besitzer].feld), 'wer die Routenkarte hat, steht am Zielstrand und gibt sie beim Bau ab'],
      ...(koop ? [[s.sammelfeld !== null, s.sammelfeld ? `Sammelfeld gewählt: Strandfeld <b>${s.felder[s.sammelfeld].kuestenNr}</b>` : 'Sammelfeld gewählt']] : []),
      [amOrt >= n, `alle fliehenden Figuren am Ort (${amOrt}/${n})${koop ? '' : ' – auf einem Feld im Abschnitt'}`],
      [amBoden === 0, amBoden === 0 ? 'niemand K.O.' : `niemand K.O. (${amBoden} K.O.)`],
      [!sturm, 'heute kein «Sturm»'],
    ];
    const notFloss = s.notFloss?.[gruppenSchluessel(s, g[0] ?? s.aktiv)];
    const notZusatz = notFloss?.feld && s.felder[notFloss.feld] ? ` · liegt auf Strandfeld ${s.felder[notFloss.feld].kuestenNr} bereit` : '';
    const ziel1 = koop ? `für ${n} Figuren` : s.modus === 'team' ? `für das Team (${n} Figur${n === 1 ? '' : 'en'})` : 'für 1 Figur';
    return `<section class="floss-tableau" aria-label="Floss-Tableau">
      ${fw.floss.aktiv ? `<h3>🛶 Floss <span class="hinweis">${ziel1}</span></h3>
      <div class="hinweis">Pro Person: solide ${rohstoffText(fw.floss.solide.proPerson)}${fw.floss.not.aktiv ? ` · Not-Floss ${rohstoffText(fw.floss.not.proPerson)}` : ''}</div>
      ${teil('Solides Floss', flossKosten(s, 'solide'))}
      ${fw.floss.not.aktiv ? teil(`Not-Floss <span class="hinweis">(W6${koop ? ', Gruppenwurf' : ''})</span>`, flossKosten(s, 'not'), true, notZusatz) : ''}
      <ul class="haken-liste">${haken.map(([ok, t]) => `<li><span class="haken${ok ? ' ok' : ''}">${ok ? '✓' : '○'}</span> ${t}</li>`).join('')}</ul>` : ''}
      ${fw.wrack.aktiv ? `<h3 class="abstand-oben">✈️ Flugzeugwrack <span class="hinweis">${fw.wrack.brennsprit ? 'plus 🧪 Brennsprit' : ''}</span></h3>${teil('Reparatur', wrackKosten(s), true)}` : ''}
    </section>`;
  }

  ketteHtml(s) {
    if (!s.cfg.fluchtwege.feuer.aktiv) return '';
    const gruppen = s.modus === 'koop' ? [s.spieler.map((_, k) => k)] : s.modus === 'team' ? [0, 1].map((t) => s.spieler.flatMap((p, k) => (s.teams[t].includes(p.id) ? [k] : []))) : s.spieler.flatMap((p, k) => (p.ausgeschieden ? [] : [[k]]));
    const teile = gruppen.map((g) => {
      const info = ketteInfo(s, g);
      const t = s.modus === 'team' ? (s.teams[0].includes(s.spieler[g[0]].id) ? 0 : 1) : null;
      const name = s.modus === 'koop' ? 'Gruppe' : s.modus === 'team' ? `${TEAM_SYMBOL[t]} ${TEAM_NAMEN[t]}` : `<span class="punkt" style="background:${spielerFarbe[g[0]]}"></span>${esc(s.spieler[g[0]].name)}`;
      return `<div class="kette">${ringSvg(info)}<div><b>${name}</b><div class="kette-stand${info.fertig ? ' fertig' : ''}">${info.kette.length} von ${info.feuer} Feuern</div><div>${info.kette.map((n) => `<span class="feuer-nr gueltig">${n}</span>`).join('')}${info.ungueltig.map((n) => `<span class="feuer-nr verletzt" title="verletzt den Abstand, zählt nicht">${n}</span>`).join('')}</div></div></div>`;
    });
    const fehlen = s.modus === 'koop' && s.cfg.fluchtwege.feuer.koopAlleAufFeuer ? koopFeuerFehlende(s) : null;
    if (fehlen !== null) teile.push(`<div class="fehlt-zeile"><b>Die Kette brennt!</b> Jetzt müssen alle auf ein Feuerfeld der Kette${fehlen.length ? `: es fehlen ${fehlen.map((k) => esc(s.spieler[k].name)).join(', ')}` : ''}.</div>`);
    const zeile = ketteInfo(s, gruppen[0] ?? []);
    return `<section class="ketten-leiste"><h3>🔥 Signalfeuer-Kette <span class="hinweis">${zeile.feuer} Feuer, Abstand ≥ ${zeile.abstand}</span></h3><div class="hinweis">Strandfelder 1–42 rundum · ${s.modus === 'koop' ? 'alle Feuer gehören der Gruppe' : s.modus === 'team' ? 'nur Feuer des eigenen Teams' : 'nur eigene Feuer'} · gebaute Feuer bleiben stehen</div>${teile.join('')}</section>`;
  }

  gruppeHtml(sv) {
    const s = this.s;
    const zeilen = sv.spieler.map((p, i) => {
      const char = p.charakter ? s.cfg.charaktere[p.charakter] : null;
      const status = p.geflohen ? ' <span class="status geflohen">⛵ geflohen</span>' : p.vomBrett ? ' <span class="status aus">✖ vom Brett</span>' : p.ausgeschieden ? ' <span class="status aus">✖ ausgeschieden</span>' : p.liegt ? ' <span class="status liegt">🩹 K.O.</span>' : '';
      const team = sv.teams ? (sv.teams[0].includes(p.id) ? 0 : 1) : null;
      const karten = p.karten ? p.karten.length : p.anzahlKarten ?? 0;
      const roh = p.hand ? `<div class="gruppe-rohstoffe">${ROHSTOFFE.map((r) => `<span class="${p.hand[r] ? '' : 'null'}" title="${ROHSTOFF[r]}">${ROHSTOFF_SYMBOL[r]} ${p.hand[r]}</span>`).join('')}</div>` : `<div class="hinweis">🂠 ${p.anzahlRohstoffe ?? 0} Rohstoffe verdeckt</div>`;
      const mal2 = (n, name) => (n > 0 ? `${name}${n > 1 ? ` ×${n}` : ''}` : null);
      const werkzeug = Object.keys(WERKZEUG_NAME).map((w) => mal2(p.ausruestung[w], WERKZEUG_NAME[w])).filter(Boolean);
      return `<li class="gruppe-eintrag${i === this.wer && !s.ende ? ' am-zug-zeile' : ''}" data-zeige="${i}" title="Ablage auf dem Tisch zeigen" style="--farbe:${spielerFarbe[i]}">
        <div class="gruppe-kopf"><span class="punkt" style="background:${spielerFarbe[i]}"></span><b>${esc(p.name)}</b> ${this.sitze[i]?.ki ? '🤖' : '🧑'}${i === this.ich ? ' (du)' : ''}${team !== null ? ` ${TEAM_SYMBOL[team]}` : ''}${status}</div>
        <div class="gruppe-charakter">${char ? `<span>${esc(char.symbol)} <b>${esc(char.name)}</b></span><span class="hinweis">${esc(charakterText(s.cfg, p.charakter))}</span>` : '<span class="hinweis">Charakter verdeckt</span>'}</div>
        <div class="gruppe-werte">❤️ ${p.herzen}/${herzenMax(s, s.spieler[i])} · ⚡ ${p.energie}/${s.cfg.figur.energie} · 🂠 ${karten} Spezialkarte${karten === 1 ? '' : 'n'}${p.route ? ' · 🗺️ Routenkarte' : ''}</div>
        ${roh}<div class="hinweis">${p.ausruestungBekannt === false ? '🂠 Werkzeuge verdeckt' : werkzeug.length ? `🛠 offen: ${werkzeug.join(', ')}` : 'keine Werkzeuge'}</div></li>`;
    }).join('');
    const offen = s.modus === 'koop' ? 'alles offen ausser Spezialkarten' : s.modus === 'team' ? 'Teampartner offen, Charakter, Herzen, Energie und Werkzeuge für alle' : 'Hand verdeckt, Charakter, Herzen, Energie und Werkzeuge offen';
    return `<section class="gruppen-leiste"><h3>🤝 ${s.modus === 'koop' ? 'Gruppe' : 'Spieler'} <span class="hinweis">${offen}</span></h3><ul class="gruppe-liste">${zeilen}</ul></section>`;
  }

  renderProtokoll() {
    const s = this.s;
    const el = $('#logBox', this.el);
    const alt = $('.log-liste', el);
    const unten = !alt || alt.scrollHeight - alt.scrollTop - alt.clientHeight < 30;
    el.innerHTML = `<header class="log-kopf"><b>📜 Spielprotokoll</b> <span class="hinweis">${s.log.length} Einträge</span><button type="button" data-log-klapp title="${this.logZu ? 'Aufklappen' : 'Einklappen'}">${this.logZu ? '▴' : '▾'}</button></header>
      ${this.logZu ? '' : `<ol class="log-liste">${s.log.map((l, k) => `<li class="${k >= this.logLaenge ? 'ki-jetzt' : ''}">${esc(l)}</li>`).join('')}</ol>`}`;
    this.logLaenge = s.log.length;
    const liste = $('.log-liste', el);
    if (liste) liste.scrollTop = unten || !alt ? liste.scrollHeight : alt.scrollTop;
    $('[data-log-klapp]', el).addEventListener('click', () => { this.logZu = !this.logZu; this.renderProtokoll(); });
  }

  panelZeigen(i) {
    const [x, y] = PANEL_ORT[i] ?? [520, -470];
    this.panelZu.delete(i);
    this.zeigeWelt(x + 160, y + 220, handy() ? 1 : 0.6);
    this.renderTisch(); this.minimapZeichnen();
  }

  minimapZeichnen() {
    const el = $('#minimap', this.el);
    if (!el) return;
    const s = this.s;
    const rand = SE;
    const figuren = s.spieler.map((p, i) => { const f = s.felder[p.feld]; if (!f || p.vomBrett || p.geflohen) return ''; const c = pixel(f.coord, SE); return `<circle cx="${c.x.toFixed(0)}" cy="${c.y.toFixed(0)}" r="${rand.toFixed(0)}" fill="${spielerFarbe[i]}" stroke="#fff" stroke-width="10"/>`; }).join('');
    const panels = s.spieler.map((_, i) => { const [x, y] = PANEL_ORT[i] ?? [520, -470]; return `<rect x="${x}" y="${y}" width="320" height="${this.panelZu.has(i) ? 40 : 440}" rx="12" fill="${spielerFarbe[i]}" opacity="0.35"/>`; }).join('');
    el.innerHTML = `<svg viewBox="${WELT.x} ${WELT.y} ${WELT.w} ${WELT.h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <rect x="${WELT.x}" y="${WELT.y}" width="${WELT.w}" height="${WELT.h}" fill="#f3efe6"/>
      <rect x="-1190" y="-470" width="330" height="700" rx="12" fill="#e2dbcc"/><rect x="-1190" y="290" width="330" height="150" rx="40" fill="#e2dbcc"/>
      <image href="${bild.brett}" x="${-B}" y="${-B}" width="${2 * B}" height="${2 * B}" preserveAspectRatio="none"/>
      ${panels}${figuren}<rect class="sicht" x="0" y="0" width="0" height="0"/></svg>`;
    this.minimapSicht();
  }

  // ---------------- Dialoge ----------------
  handelDialog() {
    const s = this.s, p = s.spieler[this.ich];
    const partner = this.pk.handelPartner ?? [];
    if (!partner.length) return;
    const max = s.cfg.zug.handel.maxKarten;
    const zeilen = ROHSTOFFE.map((r) => `<tr><td>${ROHSTOFF_SYMBOL[r]} ${ROHSTOFF[r]}</td><td><input type="number" inputmode="numeric" min="0" max="${p.hand[r]}" value="0" data-gebe="${r}"/></td><td><input type="number" inputmode="numeric" min="0" max="${max}" value="0" data-erhalte="${r}"/></td></tr>`).join('');
    const d = dialog(`<h2>🤝 Handeln oder schenken</h2><p class="hinweis">Höchstens ${max} Karten pro Seite, 1 Mal pro Zug, Umkreis ${s.cfg.zug.handel.radius}. Erhalte nichts = Geschenk.</p>
      <label>Mit <select id="mit">${partner.map((k) => `<option value="${k}">${esc(s.spieler[k].name)}</option>`).join('')}</select></label>
      <table class="tabelle"><tr><th></th><th>Ich gebe</th><th>Ich erhalte</th></tr>${zeilen}
      <tr><td>🧪 Brennsprit</td><td><input type="checkbox" id="bgebe"/></td><td><input type="checkbox" id="berhalte"/></td></tr>
      <tr><td>🗺️ Routenkarte</td><td><input type="checkbox" id="rgebe"/></td><td><input type="checkbox" id="rerhalte"/></td></tr>
      ${Object.keys(WERKZEUG_NAME).map((w) => `<tr><td>🛠 ${esc(WERKZEUG_NAME[w])}</td><td><input type="checkbox" data-agebe="${w}" ${p.ausruestung[w] ? '' : 'disabled'}/></td><td><input type="checkbox" data-aerhalte="${w}"/></td></tr>`).join('')}
      ${[...new Set((p.karten ?? []).filter((k) => k !== 'brennsprit'))].map((k) => `<tr><td>🂠 ${esc(s.cfg.spezialkarten.karten[k]?.name ?? k)} (eigene)</td><td><input type="checkbox" data-kgebe="${k}"/></td><td></td></tr>`).join('')}</table>
      <p class="hinweis">Werkzeug-Limit (1 pro Sorte) gilt auch beim Empfänger. Fremde Spezialkarten sind verdeckt und können nicht gezielt verlangt werden.</p>
      <div class="dialog-knoepfe"><button type="button" data-zu>Abbrechen</button><button type="button" class="haupt" id="anbieten">Anbieten</button></div>`);
    $('#anbieten', d).addEventListener('click', () => {
      const gebe = {}, erhalte = {};
      for (const i of $$('[data-gebe]', d)) if (Number(i.value) > 0) gebe[i.dataset.gebe] = Number(i.value);
      for (const i of $$('[data-erhalte]', d)) if (Number(i.value) > 0) erhalte[i.dataset.erhalte] = Number(i.value);
      const a = { typ: 'handeln', mit: Number($('#mit', d).value), gebe, erhalte };
      if ($('#bgebe', d).checked) a.brennsprit = 'gebe'; else if ($('#berhalte', d).checked) a.brennsprit = 'erhalte';
      if ($('#rgebe', d).checked) a.route = 'gebe'; else if ($('#rerhalte', d).checked) a.route = 'erhalte';
      const gA = $$('[data-agebe]', d).filter((x) => x.checked).map((x) => x.dataset.agebe), eA = $$('[data-aerhalte]', d).filter((x) => x.checked).map((x) => x.dataset.aerhalte);
      const gK = $$('[data-kgebe]', d).filter((x) => x.checked).map((x) => x.dataset.kgebe);
      if (gA.length) a.gebeAusr = gA; if (eA.length) a.erhalteAusr = eA; if (gK.length) a.gebeKarten = gK;
      dialogZu();
      this.senden(a);
    });
  }

  // Ein anderer Platz bietet diesem Platz einen Handel an.
  angebotFrage() {
    const a = this.pk.angebot, s = this.s;
    const schluessel = JSON.stringify(a);
    if (this.angebotGezeigt === schluessel && $('#dialog')?.open) return;
    this.angebotGezeigt = schluessel;
    const wz = (l) => (l ?? []).map((x) => ` + ${WERKZEUG_NAME[x] ?? x}`).join('');
    const kz = (l) => (l ?? []).map((x) => ` + ${s.cfg.spezialkarten.karten[x]?.name ?? x}`).join('');
    const von = this.sitze[a.von]?.name ?? '';
    const d = dialog(`<h2>🤝 Angebot von ${esc(von)}</h2>
      <p><b>Du bekommst:</b> ${esc(rohstoffText(a.gebe ?? {}))}${a.brennsprit === 'gebe' ? ' + Brennsprit' : ''}${a.route === 'gebe' ? ' + Routenkarte' : ''}${esc(wz(a.gebeAusr))}${esc(kz(a.gebeKarten))}</p>
      <p><b>Du gibst:</b> ${esc(rohstoffText(a.erhalte ?? {}))}${a.brennsprit === 'erhalte' ? ' + Brennsprit' : ''}${a.route === 'erhalte' ? ' + Routenkarte' : ''}${esc(wz(a.erhalteAusr))}</p>
      <div class="dialog-knoepfe"><button type="button" id="nein">Ablehnen</button><button type="button" class="haupt" id="ja">Annehmen</button></div>`);
    d.addEventListener('cancel', (e) => e.preventDefault(), { once: true });
    $('#ja', d).addEventListener('click', () => { dialogZu(); this.vb.senden({ typ: 'handelAntwort', ja: true }); });
    $('#nein', d).addEventListener('click', () => { dialogZu(); this.vb.senden({ typ: 'handelAntwort', ja: false }); });
  }

  endeDialog() {
    const s = this.s, e = this.pk.ende;
    if (!e) return;
    const sieg = (e.gewinner ?? []).length > 0;
    const symbol = { gewonnen: '🏆', nichtVerloren: '⛵', verloren: '🌋' };
    const zeilen = s.spieler.map((p, i) => { const r = ergebnisVon(s, i); const zusatz = r === 'verloren' ? (p.vomBrett ? ' (geplündert)' : p.ausgeschieden ? ' (ausgeschieden)' : p.liegt ? ' (K.O.)' : '') : ''; return `<tr class="ergebnis-${r}"><td><span class="punkt" style="background:${spielerFarbe[i]}"></span>${esc(p.name)} ${this.sitze[i]?.ki ? '🤖' : ''}</td><td>${esc(s.cfg.charaktere[p.charakter]?.name ?? '')}</td><td><b>${symbol[r]} ${ERGEBNIS_NAME[r]}</b>${zusatz}</td><td>${'♥'.repeat(Math.max(0, p.herzen))}</td></tr>`; }).join('');
    const d = dialog(`<h2>${sieg ? '🎉' : '🌋'} ${esc(ENDE[e.grund] ?? e.grund)}</h2><p class="hinweis">${esc(MODUS_NAME[s.modus])} · Tag ${e.tag}</p>
      <table class="tabelle"><tr><th>Spieler</th><th>Charakter</th><th>Ergebnis</th><th>Herzen</th></tr>${zeilen}</table>
      <div class="dialog-knoepfe"><button type="button" data-zu>Tisch ansehen</button><button type="button" class="haupt" id="dNeu">Zum Startbildschirm</button></div>`);
    $('#dNeu', d).addEventListener('click', () => { dialogZu(); this.verlassen(); });
  }

  menue() {
    const d = dialog(`<h2>☰ Menü</h2><div class="knopf-spalte">
      ${this.vb.teilen ? '<button type="button" id="m-teilen">🔗 Einladungslink teilen</button>' : ''}
      ${this.vb.geraetWechsel ? '<button type="button" id="m-geraet">📱 Auf anderem Gerät weiterspielen</button>' : ''}
      <a class="knopf-link" href="./anleitung.html" target="_blank" rel="noopener">📖 Kurzregeln</a>
      <button type="button" id="m-verlassen">🚪 Zum Startbildschirm</button>
      <button type="button" class="haupt" data-zu>Zurück zum Spiel</button></div>`);
    $('#m-teilen', d)?.addEventListener('click', () => { dialogZu(); this.vb.teilen(); });
    $('#m-geraet', d)?.addEventListener('click', () => { dialogZu(); this.vb.geraetWechsel(); });
    $('#m-verlassen', d).addEventListener('click', () => { dialogZu(); this.verlassen(); });
  }

  verlassen() {
    clearTimeout(this.buehneTimer);
    $('#buehne')?.setAttribute('hidden', '');
    document.body.classList.remove('tisch-sichtbar');
    this.vb.verlassen();
  }

  // ---------------- Vor der Partie: Warteraum und Startaufstellung ----------------
  vorraum(innen, hinweis) {
    $('#toolbar').innerHTML = this.toolbarHtml(`<div class="tb-gruppe tb-tag"><span class="tb-raum">${esc(this.vb.titel)}</span></div>`);
    this.toolbarVerdrahten();
    $('#hinweisleiste').innerHTML = `<span class="was-jetzt">${hinweis}</span>`;
    this.el.innerHTML = `<div class="tisch leer vorraum-tisch"><img class="vorraum-brett" src="${bild.brett}" alt="" draggable="false"/><section class="vorraum">${innen}</section></div>`;
  }

  lobby() {
    const pk = this.pk;
    const besetzt = pk.sitze.filter((x) => x.ki || !x.frei).length;
    const modus = { koop: 'Kooperativ', team: 'Team 2 gegen 2', pvp: 'Jeder gegen jeden' }[pk.modus] ?? '';
    this.vorraum(`<h2>Warteraum</h2>
      <div class="raum-code"><span class="hinweis">Raumcode</span><b>${esc(pk.code)}</b><span class="hinweis">${esc(modus)} · ${besetzt} von ${pk.sitze.length} Plätzen besetzt</span></div>
      <ol class="sitz-liste">${pk.sitze.map((x, k) => `<li><span class="punkt" style="background:${spielerFarbe[k]}"></span>${x.ki ? 'KI 🤖' : x.frei ? '<span class="hinweis">frei – wartet auf eine Person</span>' : esc(x.name)}${k === pk.platz ? ' <b>(du)</b>' : ''}</li>`).join('')}</ol>
      <div class="dialog-knoepfe">${this.vb.teilen ? '<button type="button" id="l-teilen">🔗 Einladen</button>' : ''}${pk.ersteller ? '<button type="button" class="haupt gross" id="l-start">▶ Partie starten</button>' : ''}</div>`,
    pk.ersteller ? 'Teile den Code oder Link. Freie Plätze kann beim Start die KI übernehmen.' : 'Warte, bis die Person, die den Raum erstellt hat, die Partie startet.');
    $('#l-teilen', this.el)?.addEventListener('click', () => this.vb.teilen());
    $('#l-start', this.el)?.addEventListener('click', () => {
      const frei = pk.sitze.filter((x) => x.frei).length;
      if (!frei) { this.senden({ typ: 'starten' }); return; }
      const d = dialog(`<h2>Partie starten?</h2><p>${frei === 1 ? 'Ein Platz ist' : `${frei} Plätze sind`} noch frei. Die KI übernimmt ${frei === 1 ? 'ihn' : 'sie'}.</p>
        <div class="dialog-knoepfe"><button type="button" data-zu>Noch warten</button><button type="button" class="haupt" id="l-trotzdem">▶ Trotzdem starten</button></div>`);
      $('#l-trotzdem', d).addEventListener('click', () => { dialogZu(); this.senden({ typ: 'starten' }); });
    });
  }

  startwahl() {
    const pk = this.pk, st = pk.start, ich = pk.platz;
    const ziel = (nr, w) => ((((nr - w - 1) % STRANDRING) + STRANDRING) % STRANDRING) + 1;
    const dran = pk.wer === ich && !pk.sitze[ich]?.ki;
    const reihe = st.reihe.map((k, n) => `<li class="${st.wahl[k] !== undefined ? 'fertig' : k === pk.wer ? 'dran' : ''}"><span class="punkt" style="background:${spielerFarbe[k]}"></span>${n + 1}. ${esc(pk.sitze[k].name)}${k === ich ? ' (du)' : ''} würfelt <b>${st.wurf[k]}</b>${st.wahl[k] !== undefined ? ` → Startfeld ${st.wahl[k]}` : k === pk.wer ? ' · wählt …' : ''}</li>`).join('');
    this.vorraum(`<h2>Startaufstellung</h2>
      <p class="hinweis">Wer am höchsten würfelt, wählt zuerst ein Startfeld und läuft so viele Felder gegen den Uhrzeigersinn (Anleitung S. 11).</p>
      <ol class="sitz-liste">${reihe}</ol>
      ${dran ? `<div class="startfeld-knoepfe">${st.frei.map((nr) => `<button type="button" class="haupt" data-nr="${nr}">Startfeld ${nr} <small>→ du landest auf Feld ${ziel(nr, st.wurf[ich])}</small></button>`).join('')}</div>` : ''}`,
    dran ? '<b>Du</b> wählst dein Startfeld.' : `<b>${esc(pk.sitze[pk.wer]?.name ?? '')}</b> wählt das Startfeld …`);
    for (const b of $$('[data-nr]', this.el)) b.addEventListener('click', () => this.senden({ typ: 'startfeld', nr: Number(b.dataset.nr) }));
  }
}

const rauchEnergie = (s) => (s.cfg.spezialkarten.karten.rauchbombe?.effekte ?? []).find((e) => e.typ === 'rauch')?.energie ?? 1;

export function phaseText(s) {
  const z = s.zug;
  return { weitsicht_wuerfeln: 'Weitsicht würfeln', weitsicht_waehlen: 'Plättchen aufdecken', bewegung: 'Unterwegs (laufen, essen, bauen, Karten, handeln)', aktion: 'Nach dem Abbau: nur noch craften', kampf: `Kampf gegen ${TIER[z.kampf?.tier]?.name ?? 'ein Tier'}`, wahl: 'Wahl treffen', beute: 'Duell-Beute wählen', rauch: 'Rauchbombe: Feld wählen' }[z.phase] ?? z.phase;
}

function phaseHilfe(s) {
  const z = s.zug;
  return {
    weitsicht_wuerfeln: `würfle den W${s.cfg.zug.weitsicht.wuerfel} für die Weitsicht.`,
    weitsicht_waehlen: `tippe ${z.weitsichtOffen} markierte${z.weitsichtOffen === 1 ? 's' : ''} Plättchen auf dem Brett an.`,
    bewegung: 'Feld antippen = gehen, Aktionen in deiner Ablage. Zum Schluss abbauen oder rasten.',
    aktion: 'nach dem Abbau: nur noch craften, dann Zug beenden.',
    kampf: 'kämpfe (Pflichtkampf).',
    wahl: 'triff die Wahl in deiner Ablage.',
    beute: 'wähle die Beute in deiner Ablage.',
    rauch: 'Rauchbombe: tippe ein markiertes Feld an oder setze sie nicht ein.',
  }[z.phase] ?? '';
}

export function ringSvg(info) {
  const pos = (n, r = 36) => { const w = ((n - 1) / STRANDRING) * 2 * Math.PI; return { x: 48 + Math.sin(w) * r, y: 48 - Math.cos(w) * r }; };
  const boegen = info.luecken.map((l) => {
    const a = pos(l.von), c = pos(l.von + l.laenge), gross = l.laenge > STRANDRING / 2 ? 1 : 0;
    return `<path class="${l.gueltig ? 'gueltig' : 'verletzt'}" style="fill:none" d="M ${a.x.toFixed(1)} ${a.y.toFixed(1)} A 36 36 0 ${gross} 1 ${c.x.toFixed(1)} ${c.y.toFixed(1)}"><title>${l.von} → ${((l.von + l.laenge - 1) % STRANDRING) + 1}: Abstand ${l.laenge}</title></path>`;
  }).join('');
  const punkte = [...info.kette.map((n) => [n, 'gueltig']), ...info.ungueltig.map((n) => [n, 'verletzt'])].map(([n, k]) => { const p = pos(n); return `<circle class="${k}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4"><title>Feuer auf Strandfeld ${n}</title></circle>`; }).join('');
  const zahlen = [1, 11, 22, 32].map((n) => { const p = pos(n, 45); return `<text x="${p.x.toFixed(1)}" y="${(p.y + 2.5).toFixed(1)}">${n}</text>`; }).join('');
  return `<svg class="ring-leiste" viewBox="0 0 96 96" width="96" height="96" aria-hidden="true"><circle class="ring" cx="48" cy="48" r="36"/>${boegen}${punkte}${zahlen}</svg>`;
}
