// Spielansicht: zeigt das Paket, das ein Platz sehen darf, und schickt Eingaben an die Verbindung.
// Dieselbe Ansicht dient dem lokalen Spiel (Verbindung = Tisch im Browser) und dem Online-Spiel (Verbindung = Server).
import { $, $$, esc, dialog, dialogZu, meldung } from './dom.js';
import { brettSvg, SE, HALB } from './brett.js';
import { bild, spielerFarbe } from './bilder.js';
import { zoombar } from './zoom.js';
import { aktionText, phaseHinweis, FELD_AKTIONEN } from './aktionen.js';
import { rezeptName, rezeptSymbol, rezeptWirkung, charakterText } from './texte.js';
import { rohstoffText, ROHSTOFFE } from '../engine/config.js';
import { pixel } from '../engine/hex.js';
import { ROHSTOFF, ROHSTOFF_SYMBOL, CHARAKTER_NAME, ENDE } from '../engine/namen.js';
import { AUSRUESTUNG_NAME, TEAM_NAMEN } from '../engine/kern.js';

const STRANDRING = 42;

/**
 * @param {HTMLElement} el  Ziel-Element
 * @param {object} cfg      Konfiguration
 * @param {object} vb       Verbindung: { titel, abonnieren(fn), senden(aktion) → Promise<Fehler|null>, verlassen(), mehrereMenschen }
 */
export function spielAnzeigen(el, cfg, vb) {
  el.innerHTML = `
    <div class="spiel">
      <header class="kopf">
        <button class="knopf-icon" id="menue-knopf" aria-label="Menü">☰</button>
        <div class="kopf-mitte"><div id="kopf-tag"></div><div id="kopf-wer" class="leise"></div></div>
        <button class="tageskarte-knopf" id="tageskarte-knopf"></button>
      </header>
      <main class="buehne" id="buehne">
        <div class="brett-inhalt" id="brett-inhalt"></div>
        <div class="zoom-knoepfe"><button data-zoom="1.3" aria-label="Hineinzoomen">＋</button><button data-zoom="0.77" aria-label="Herauszoomen">−</button><button data-zoom="0" aria-label="Zu meiner Figur">◎</button></div>
        <div class="wurf" id="wurf" hidden></div>
      </main>
      <section class="steuer">
        <div class="hinweis-zeile" id="hinweis"></div>
        <div class="aktionen" id="aktionen"></div>
      </section>
      <section class="tafel">
        <nav class="reiter"><button data-reiter="ich" class="an">Ich</button><button data-reiter="alle">Mitspieler</button><button data-reiter="log">Protokoll</button></nav>
        <div class="reiter-inhalt" id="reiter-inhalt"></div>
      </section>
    </div>`;

  const zustand = { paket: null, reiter: 'ich', letzterPlatz: null, letzterWurf: null, gesendet: false, erstesMal: true, decke: false };
  const z = zoombar($('#buehne', el), $('#brett-inhalt', el), { beiTipp: tippen });

  $$('.zoom-knoepfe button', el).forEach((b) => b.addEventListener('click', () => {
    const f = Number(b.dataset.zoom);
    if (f) z.zoom(f); else zuMeinerFigur();
  }));
  $$('.reiter button', el).forEach((b) => b.addEventListener('click', () => { zustand.reiter = b.dataset.reiter; tafel(); }));
  $('#menue-knopf', el).addEventListener('click', menue);
  $('#tageskarte-knopf', el).addEventListener('click', tageskarteZeigen);

  async function senden(a) {
    if (zustand.gesendet) return;
    zustand.gesendet = true;
    $('#aktionen', el).classList.add('wartet');
    try {
      const f = await vb.senden(a);
      if (f) meldung(f, 'fehler');
    } catch (e) {
      meldung(`Verbindung: ${e.message}`, 'fehler');
    } finally {
      zustand.gesendet = false;
      $('#aktionen', el)?.classList.remove('wartet');
    }
  }

  function tippen(ziel) {
    const p = zustand.paket;
    if (!p?.sicht || zustand.decke) return;
    const knopf = ziel.closest('[data-aktion]');
    if (knopf) { senden(JSON.parse(knopf.dataset.aktion)); return; }
    const feld = ziel.closest('[data-feld]')?.dataset.feld;
    if (!feld) return;
    const a = p.aktionen.find((x) => FELD_AKTIONEN.has(x.typ) && x.feld === feld);
    if (a) { senden(a); return; }
    feldInfo(feld);
  }

  function feldInfo(key) {
    const f = zustand.paket.sicht.felder[key];
    if (!f) return;
    const leute = zustand.paket.sicht.spieler.filter((x) => x.feld === key && !x.geflohen && !x.vomBrett).map((x) => x.name);
    meldung(`${f.kuestenNr !== null ? `Strandfeld ${f.kuestenNr} · ` : ''}${f.aufgedeckt ? (f.tier ? `Tier: ${f.tier}` : f.inhalt === 'leer' ? 'leer' : f.inhalt) : 'verdeckt'}${f.bau ? ' · Lagerfeuer' : ''}${f.shelter ? ' · Shelter' : ''}${leute.length ? ` · ${leute.join(', ')}` : ''}`);
  }

  function zuMeinerFigur() {
    const sv = zustand.paket?.sicht;
    if (!sv) return;
    const p = sv.spieler[sv.ich];
    const f = sv.felder[p.feld];
    const r = $('#buehne', el).getBoundingClientRect();
    const svg = $('#brett-inhalt svg', el);
    const breite = svg?.getBoundingClientRect().width / z.faktor || r.width;
    const c = pixel(f.coord, SE);
    const proEinheit = breite / (2 * HALB);
    // Das Brett liegt zentriert im Inhalt, darum seinen Versatz dazuzählen.
    const ri = $('#brett-inhalt', el).getBoundingClientRect(), rs = svg?.getBoundingClientRect() ?? ri;
    const ox = (rs.left - ri.left) / z.faktor, oy = (rs.top - ri.top) / z.faktor;
    z.zentrieren(ox + (c.x + HALB) * proEinheit, oy + (c.y + HALB) * proEinheit, Math.max(z.faktor, 2.2));
  }

  // ---------- Darstellung ----------
  function zeigen(paket) {
    const neuerPlatz = zustand.letzterPlatz !== null && paket.platz !== zustand.letzterPlatz;
    zustand.paket = paket;
    if (paket.meldung) meldung(paket.meldung);
    if (paket.phase === 'lobby') { lobby(paket); return; }
    if (paket.phase === 'startwahl') { startwahl(paket); zustand.letzterPlatz = paket.platz; return; }
    if (vb.mehrereMenschen && neuerPlatz && !paket.ende) { decke(paket); }
    zustand.letzterPlatz = paket.platz;
    kopf(); brett(); steuer(); tafel(); wurf();
    if (paket.angebot && paket.angebot.mit === paket.platz) angebotFrage(paket);
    else if (paket.sicht.zug.phase === 'wahl' && paket.wer === paket.platz && !zustand.decke) wahlDialog(paket);
    else if (paket.ende) endeZeigen(paket);
    else if ($('#dialog')?.open && $('#dialog').classList.contains('auto')) dialogZu();
    if (zustand.erstesMal) { zustand.erstesMal = false; setTimeout(zuMeinerFigur, 50); }
  }

  function kopf() {
    const p = zustand.paket, sv = p.sicht;
    $('#kopf-tag', el).textContent = `Tag ${sv.tag} von 20 · ${vb.titel}`;
    $('#kopf-wer', el).textContent = p.ende ? 'Partie zu Ende' : p.wer === p.platz ? 'Du bist dran' : `${p.sitze[p.wer]?.name ?? ''} ist dran`;
    const def = tagesDef(sv.tagesKarte);
    $('#tageskarte-knopf', el).innerHTML = def ? `<span class="klein">Tageskarte</span><b>${esc(def.symbol ?? '')} ${esc(def.name)}</b>` : '';
  }

  function tagesDef(id) {
    if (!id) return null;
    return cfg.tageskarten.karten[id] ?? (id === 'lava' ? cfg.tageskarten.lava : id === 'ruhig' ? cfg.tageskarten.ruhig : null);
  }
  function tageskarteZeigen() {
    const id = zustand.paket?.sicht?.tagesKarte;
    const def = tagesDef(id);
    if (!def) return;
    const src = bild.tag(def);
    dialog(`<h2>${esc(def.symbol ?? '')} ${esc(def.name)}</h2>${src ? `<img class="karte-bild" src="${src}" alt="">` : ''}<p>${esc(def.text)}</p><p class="leise">Noch ${zustand.paket.sicht.anzahl.tagesStapel} Karten im Stapel.</p><div class="knopfreihe"><button class="haupt" data-zu>OK</button></div>`);
  }

  function brett() {
    const p = zustand.paket, sv = p.sicht;
    const ziele = new Set(p.aktionen.filter((a) => FELD_AKTIONEN.has(a.typ) && a.feld).map((a) => a.feld));
    const trinken = p.aktionen.some((a) => a.typ === 'trinken') ? sv.spieler[sv.ich].feld : null;
    $('#brett-inhalt', el).innerHTML = brettSvg(sv, { ziele, trinken, sammelfeld: sv.sammelfeld });
  }

  function steuer() {
    const p = zustand.paket, sv = p.sicht;
    $('#hinweis', el).textContent = phaseHinweis(p, cfg);
    const knoepfe = [];
    if (!p.ende && p.wer === p.platz && !p.angebot) {
      const crafts = p.aktionen.filter((a) => a.typ === 'craften');
      for (const a of p.aktionen) {
        if (FELD_AKTIONEN.has(a.typ) && a.feld) continue;
        if (a.typ === 'craften' || a.typ === 'trinken' || a.typ === 'wahl') continue;
        const haupt = ['wuerfeln', 'kaempfen', 'beute'].includes(a.typ);
        knoepfe.push(`<button class="${haupt ? 'haupt' : ''}${a.typ === 'zugBeenden' ? ' ende' : ''}" data-a='${esc(JSON.stringify(a))}'>${esc(aktionText(a, sv, cfg))}</button>`);
      }
      if (p.aktionen.some((a) => a.typ === 'trinken')) knoepfe.unshift(`<button data-a='${esc(JSON.stringify({ typ: 'trinken' }))}'>${esc(aktionText({ typ: 'trinken' }, sv, cfg))}</button>`);
      if (sv.zug.phase === 'bewegung' || sv.zug.phase === 'aktion') knoepfe.splice(knoepfe.length - 1, 0, `<button id="bau-knopf">🛠️ Bauen${crafts.length ? ` (${crafts.length})` : ''}</button>`);
      if (p.handelPartner?.length) knoepfe.splice(knoepfe.length - 1, 0, '<button id="handel-knopf">🤝 Handeln</button>');
      if (sv.zug.phase === 'wahl') knoepfe.push('<button class="haupt" id="wahl-knopf">Wahl treffen</button>');
    }
    if (p.ende) knoepfe.push('<button class="haupt" id="ende-knopf">Ergebnis</button>');
    $('#aktionen', el).innerHTML = knoepfe.join('');
    $$('#aktionen [data-a]', el).forEach((b) => b.addEventListener('click', () => senden(JSON.parse(b.dataset.a))));
    $('#bau-knopf', el)?.addEventListener('click', bauMenue);
    $('#handel-knopf', el)?.addEventListener('click', handelDialog);
    $('#wahl-knopf', el)?.addEventListener('click', () => wahlDialog(zustand.paket));
    $('#ende-knopf', el)?.addEventListener('click', () => endeZeigen(zustand.paket));
  }

  function wurf() {
    const w = zustand.paket.sicht.wuerfe?.at(-1);
    const schluessel = w ? `${zustand.paket.sicht.wuerfe.length}-${w.wert}-${w.zweck}-${zustand.paket.sicht.tag}` : null;
    const box = $('#wurf', el);
    if (!w || schluessel === zustand.letzterWurf) return;
    zustand.letzterWurf = schluessel;
    box.hidden = false;
    box.innerHTML = `<span class="wuerfel">${w.wert}</span><span>${esc(zustand.paket.sicht.spieler[w.spieler]?.name ?? '')}: ${esc(w.zweck)} (${esc(w.wuerfel)})</span>`;
    box.classList.remove('neu'); void box.offsetWidth; box.classList.add('neu');
    clearTimeout(wurf.t); wurf.t = setTimeout(() => { box.hidden = true; }, 4000);
  }

  // ---------- Tafel unten: ich, Mitspieler, Protokoll ----------
  function tafel() {
    $$('.reiter button', el).forEach((b) => b.classList.toggle('an', b.dataset.reiter === zustand.reiter));
    const p = zustand.paket;
    if (!p?.sicht) return;
    const box = $('#reiter-inhalt', el);
    if (zustand.reiter === 'ich') box.innerHTML = personKarte(p.sicht, p.sicht.ich, true);
    else if (zustand.reiter === 'alle') box.innerHTML = p.sicht.spieler.map((_, k) => (k === p.sicht.ich ? '' : personKarte(p.sicht, k, false))).join('') || '<p class="leise">Keine Mitspieler.</p>';
    else box.innerHTML = `<ol class="protokoll">${[...p.log].reverse().map((l) => `<li>${esc(l)}</li>`).join('')}</ol>`;
    $$('[data-karte]', box).forEach((b) => b.addEventListener('click', () => karteZeigen(b.dataset.karte)));
  }

  function personKarte(sv, k, ich) {
    const p = sv.spieler[k];
    const max = p.charakter === 'ueberlebenskuenstler' ? cfg.charaktere.ueberlebenskuenstler.herzen : cfg.figur.herzen;
    const status = p.geflohen ? 'geflohen 🎉' : p.vomBrett ? 'geplündert' : p.ausgeschieden ? 'ausgeschieden' : p.liegt ? 'K.O.' : '';
    const team = sv.teams ? ` · ${TEAM_NAMEN[p.team] ?? ''}` : '';
    const roh = p.hand ? ROHSTOFFE.filter((r) => p.hand[r] > 0).map((r) => `<span class="chip">${ROHSTOFF_SYMBOL[r]} ${p.hand[r]} ${ROHSTOFF[r]}</span>`).join('') || '<span class="leise">keine Rohstoffe</span>' : `<span class="leise">${p.anzahlRohstoffe} Rohstoffkarten (verdeckt)</span>`;
    const werkzeug = ['axt', 'hacke', 'holzspeer', 'steinmachete'].filter((a) => p.ausruestung?.[a]).map((a) => `<span class="chip">${esc(AUSRUESTUNG_NAME[a])}</span>`).join('');
    const karten = p.karten ? p.karten.map((id) => `<button class="chip karte" data-karte="${esc(id)}">🃏 ${esc(cfg.spezialkarten.karten[id]?.name ?? id)}</button>`).join('') : p.anzahlKarten ? `<span class="leise">${p.anzahlKarten} Spezialkarten (verdeckt)</span>` : '';
    const route = p.route ? `<span class="chip">🧭 Routenkarte ${p.route === 'verdeckt' ? '(verdeckt)' : esc(p.route)}</span>` : '';
    const leiste = (n, m, sym) => Array.from({ length: m }, (_, i) => `<span class="${i < n ? 'voll' : 'leer'}">${sym}</span>`).join('');
    return `<article class="person${ich ? ' ich' : ''}${k === sv.aktiv && !sv.ende ? ' dran' : ''}" style="--farbe:${spielerFarbe[k]}">
      <header><span class="punkt"></span><b>${esc(p.name)}</b>${p.ki ? ' <span class="leise">(KI)</span>' : ''}<span class="leise">${team}</span>${status ? ` <span class="status">${status}</span>` : ''}</header>
      ${p.charakter ? `<div class="charakter"><b>${esc(CHARAKTER_NAME[p.charakter] ?? p.charakter)}</b> <span class="leise">${esc(charakterText(cfg, p.charakter))}</span></div>` : ''}
      <div class="werte"><span class="herzen" title="Herzen">${leiste(p.herzen, max, '♥')}</span><span class="energie" title="Energie">${leiste(p.energie, cfg.figur.energie, '⚡')}</span></div>
      <div class="chips">${roh}</div>
      ${werkzeug || karten || route ? `<div class="chips">${werkzeug}${karten}${route}</div>` : ''}
    </article>`;
  }

  function karteZeigen(id) {
    const def = cfg.spezialkarten.karten[id];
    if (!def) return;
    const src = bild.spezial(def);
    dialog(`<h2>${esc(def.name)}</h2>${src ? `<img class="karte-bild" src="${src}" alt="">` : ''}<p>${esc(def.text)}</p><p class="leise">Ausspielen kannst du sie über die Knöpfe, sobald sie passt.</p><div class="knopfreihe"><button class="haupt" data-zu>OK</button></div>`);
  }

  // ---------- Dialoge ----------
  function bauMenue() {
    const p = zustand.paket, sv = p.sicht, ich = sv.spieler[sv.ich];
    const erlaubt = new Set(p.aktionen.filter((a) => a.typ === 'craften').map((a) => a.rezept));
    const kosten = (r) => (r === 'bandage' && ich.charakter === 'sanitaeter' ? cfg.charaktere.sanitaeter.bandageKosten : cfg.crafting.rezepte[r].kosten);
    const zeilen = Object.keys(cfg.crafting.rezepte).filter((r) => cfg.crafting.rezepte[r].aktiv).map((r) => `
      <li class="${erlaubt.has(r) ? '' : 'aus'}"><div><b>${rezeptSymbol(r)} ${esc(rezeptName(r))}</b> <span class="kosten">${esc(rohstoffText(kosten(r)))}</span><div class="leise">${esc(rezeptWirkung(cfg, r))}</div></div>
      <button ${erlaubt.has(r) ? '' : 'disabled'} data-rezept="${r}">Bauen</button></li>`).join('');
    const d = dialog(`<h2>🛠️ Bauen</h2><ul class="rezepte">${zeilen}</ul><div class="knopfreihe"><button data-zu>Schliessen</button></div>`);
    $$('[data-rezept]', d).forEach((b) => b.addEventListener('click', () => { dialogZu(); senden({ typ: 'craften', rezept: b.dataset.rezept }); }));
  }

  function handelDialog() {
    const p = zustand.paket, sv = p.sicht, ich = sv.spieler[sv.ich];
    const max = cfg.zug.handel.maxKarten;
    let mit = p.handelPartner[0];
    const gebe = {}, erhalte = {};
    const zeichnen = () => {
      const du = sv.spieler[mit];
      const summe = (o) => Object.values(o).reduce((a, n) => a + n, 0);
      const zeile = (r, wo) => {
        const o = wo === 'g' ? gebe : erhalte;
        const hat = wo === 'g' ? ich.hand[r] : du.hand ? du.hand[r] : max;
        return `<div class="stepper"><span>${ROHSTOFF_SYMBOL[r]} ${ROHSTOFF[r]}</span><button data-s="${wo}|${r}|-1" ${!(o[r] > 0) ? 'disabled' : ''}>−</button><b>${o[r] ?? 0}</b><button data-s="${wo}|${r}|1" ${(o[r] ?? 0) >= hat || summe(o) >= max ? 'disabled' : ''}>＋</button></div>`;
      };
      const d = dialog(`<h2>🤝 Handeln</h2>
        <label>Mit <select id="handel-mit">${p.handelPartner.map((k) => `<option value="${k}" ${k === mit ? 'selected' : ''}>${esc(sv.spieler[k].name)}</option>`).join('')}</select></label>
        <p class="leise">Höchstens ${max} Karten pro Seite, einmal pro Zug.${sv.modus === 'koop' ? ' Im Koop dürft ihr auch schenken.' : ''}</p>
        <div class="handel-spalten"><div><h3>Du gibst</h3>${ROHSTOFFE.map((r) => zeile(r, 'g')).join('')}</div><div><h3>Du bekommst</h3>${ROHSTOFFE.map((r) => zeile(r, 'e')).join('')}</div></div>
        <div class="knopfreihe"><button data-zu>Abbrechen</button><button class="haupt" id="handel-senden">Anbieten</button></div>`);
      $('#handel-mit', d).addEventListener('change', (e) => { mit = Number(e.target.value); for (const k in erhalte) delete erhalte[k]; zeichnen(); });
      $$('[data-s]', d).forEach((b) => b.addEventListener('click', () => {
        const [wo, r, n] = b.dataset.s.split('|'); const o = wo === 'g' ? gebe : erhalte;
        o[r] = Math.max(0, (o[r] ?? 0) + Number(n)); if (!o[r]) delete o[r]; zeichnen();
      }));
      $('#handel-senden', d).addEventListener('click', () => {
        if (!Object.keys(gebe).length && !Object.keys(erhalte).length) { meldung('Wähle zuerst Karten aus.'); return; }
        dialogZu(); senden({ typ: 'handeln', mit, gebe: { ...gebe }, erhalte: { ...erhalte } });
      });
    };
    zeichnen();
  }

  function angebotFrage(paket) {
    const a = paket.angebot;
    const von = paket.sitze[a.von]?.name ?? '';
    const d = dialog(`<h2>🤝 Angebot von ${esc(von)}</h2>
      <p><b>Du bekommst:</b> ${esc(rohstoffText(a.gebe ?? {}))}</p>
      <p><b>Du gibst:</b> ${esc(rohstoffText(a.erhalte ?? {}))}</p>
      <div class="knopfreihe"><button id="nein">Ablehnen</button><button class="haupt" id="ja">Annehmen</button></div>`, { klasse: 'auto' });
    $('#ja', d).addEventListener('click', () => { dialogZu(); senden({ typ: 'handelAntwort', ja: true }); });
    $('#nein', d).addEventListener('click', () => { dialogZu(); senden({ typ: 'handelAntwort', ja: false }); });
  }

  function wahlDialog(paket) {
    const sv = paket.sicht;
    const w = sv.zug.wahl;
    const optionen = paket.aktionen.filter((a) => a.typ === 'wahl');
    if (!w || !optionen.length) return;
    const d = dialog(`<h2>${esc(w.quelle ?? 'Wahl')}</h2><div class="knopfspalte">${optionen.map((a) => `<button class="gross" data-a='${esc(JSON.stringify(a))}'>${esc(aktionText(a, sv, cfg))}</button>`).join('')}</div>`, { klasse: 'auto' });
    $$('[data-a]', d).forEach((b) => b.addEventListener('click', () => { dialogZu(); senden(JSON.parse(b.dataset.a)); }));
  }

  function endeZeigen(paket) {
    const sv = paket.sicht, e = paket.ende;
    const ergebnis = (p) => (e.gewinner?.includes(p.id) ? '🏆 Gewonnen' : e.nichtVerloren?.includes(p.id) ? '🙂 Nicht verloren' : '💀 Verloren');
    dialog(`<h2>${esc(ENDE[e.grund] ?? 'Partie zu Ende')}</h2><p class="leise">Tag ${e.tag}</p>
      <ul class="ergebnis">${sv.spieler.map((p) => `<li style="--farbe:${spielerFarbe[p.index]}"><span class="punkt"></span>${esc(p.name)} · ${esc(CHARAKTER_NAME[p.charakter] ?? '')}<b>${ergebnis(p)}</b></li>`).join('')}</ul>
      <div class="knopfreihe"><button data-zu>Brett ansehen</button><button class="haupt" id="neu">Zum Start</button></div>`, { klasse: 'auto' });
    $('#neu').addEventListener('click', () => { dialogZu(); vb.verlassen(); });
  }

  function decke(paket) {
    zustand.decke = true;
    const name = paket.sitze[paket.platz]?.name ?? '';
    const d = dialog(`<h2>Gerät weitergeben</h2><p>Jetzt ist <b>${esc(name)}</b> dran. Die anderen schauen bitte weg.</p><div class="knopfreihe"><button class="haupt gross" id="bereit">Ich bin ${esc(name)}</button></div>`, { klasse: 'decke' });
    d.addEventListener('cancel', (e) => e.preventDefault());
    $('#bereit', d).addEventListener('click', () => { zustand.decke = false; dialogZu(); zeigen(zustand.paket); });
  }

  function startwahl(p) {
    const st = p.start;
    const ich = p.platz;
    const reihe = st.reihe.map((k, n) => `<li class="${st.wahl[k] !== undefined ? 'fertig' : k === p.wer ? 'dran' : ''}"><span class="punkt" style="background:${spielerFarbe[k]}"></span>${n + 1}. ${esc(p.sitze[k].name)} würfelt <b>${st.wurf[k]}</b>${st.wahl[k] !== undefined ? ` → Startfeld ${st.wahl[k]}` : ''}</li>`).join('');
    const ziel = (nr, w) => ((((nr - w - 1) % STRANDRING) + STRANDRING) % STRANDRING) + 1;
    const dran = p.wer === ich && !p.sitze[ich]?.ki;
    $('#kopf-tag', el).textContent = `Startaufstellung · ${vb.titel}`;
    $('#kopf-wer', el).textContent = dran ? 'Du wählst dein Startfeld' : `${p.sitze[p.wer]?.name ?? ''} wählt …`;
    $('#brett-inhalt', el).innerHTML = `<img class="brett-vorschau" src="${bild.brett}" alt="Spielbrett">`;
    $('#hinweis', el).textContent = 'Wer am höchsten würfelt, wählt zuerst ein Startfeld und läuft so viele Felder gegen den Uhrzeigersinn (Anleitung S. 11).';
    $('#aktionen', el).innerHTML = dran ? st.frei.map((nr) => `<button class="haupt" data-nr="${nr}">Startfeld ${nr} → du landest auf Feld ${ziel(nr, st.wurf[ich])}</button>`).join('') : '';
    $('#reiter-inhalt', el).innerHTML = `<ol class="startreihe">${reihe}</ol>`;
    $$('#aktionen [data-nr]', el).forEach((b) => b.addEventListener('click', () => senden({ typ: 'startfeld', nr: Number(b.dataset.nr) })));
  }

  // Warteraum (nur online): Code teilen, warten bis alle da sind, dann starten.
  function lobby(p) {
    const besetzt = p.sitze.filter((x) => x.ki || !x.frei).length;
    $('#kopf-tag', el).textContent = `Warteraum · ${vb.titel}`;
    $('#kopf-wer', el).textContent = `${besetzt} von ${p.sitze.length} Plätzen besetzt`;
    $('#tageskarte-knopf', el).innerHTML = '';
    $('#brett-inhalt', el).innerHTML = `<div class="lobby-code"><span class="leise">Raumcode</span><b>${esc(p.code)}</b><span class="leise">${esc({ koop: 'Kooperativ', team: 'Team 2 gegen 2', pvp: 'Jeder gegen jeden' }[p.modus] ?? '')}</span></div>`;
    $('#hinweis', el).textContent = p.ersteller ? 'Teile den Code oder Link. Freie Plätze kann beim Start die KI übernehmen.' : 'Warte, bis die Person, die den Raum erstellt hat, die Partie startet.';
    $('#aktionen', el).innerHTML = `<button id="l-teilen">🔗 Einladen</button>${p.ersteller ? '<button class="haupt" id="l-start">▶️ Partie starten</button>' : ''}`;
    $('#reiter-inhalt', el).innerHTML = `<ol class="startreihe">${p.sitze.map((x, k) => `<li><span class="punkt" style="background:${spielerFarbe[k]}"></span>${x.ki ? 'KI' : x.frei ? '<span class="leise">frei – wartet auf eine Person</span>' : esc(x.name)}${k === p.platz ? ' <b>(du)</b>' : ''}</li>`).join('')}</ol>`;
    $('#l-teilen', el).addEventListener('click', () => vb.teilen?.());
    $('#l-start', el)?.addEventListener('click', () => {
      const frei = p.sitze.filter((x) => x.frei).length;
      if (!frei) { senden({ typ: 'starten' }); return; }
      const d = dialog(`<h2>Partie starten?</h2><p>${frei === 1 ? 'Ein Platz ist' : `${frei} Plätze sind`} noch frei. Die KI übernimmt ${frei === 1 ? 'ihn' : 'sie'}.</p>
        <div class="knopfreihe"><button data-zu>Noch warten</button><button class="haupt" id="l-trotzdem">▶️ Trotzdem starten</button></div>`);
      $('#l-trotzdem', d).addEventListener('click', () => { d.close(); senden({ typ: 'starten' }); });
    });
  }

  function menue() {
    const d = dialog(`<h2>Menü</h2><div class="knopfspalte">
      ${vb.teilen ? '<button id="m-teilen">🔗 Einladungslink teilen</button>' : ''}
      ${vb.geraetWechsel ? '<button id="m-geraet">📱 Auf anderem Gerät weiterspielen</button>' : ''}
      <a class="knopf" href="./anleitung.html" target="_blank" rel="noopener">📖 Kurzregeln</a>
      <button id="m-verlassen">🚪 Zum Startbildschirm</button>
      <button data-zu>Zurück zum Spiel</button></div>`);
    $('#m-teilen', d)?.addEventListener('click', () => { dialogZu(); vb.teilen(); });
    $('#m-geraet', d)?.addEventListener('click', () => { dialogZu(); vb.geraetWechsel(); });
    $('#m-verlassen', d).addEventListener('click', () => { dialogZu(); vb.verlassen(); });
  }

  vb.abonnieren(zeigen);
}
