// Einstieg: Startbildschirm, Einstellungen für eine neue Partie, Wechsel zur Spielansicht.
import './style.css';
import cfg from '../config/config.json';
import { $, $$, esc, speicher, meldung } from './dom.js';
import { spielAnzeigen } from './partie.js';
import { lokaleVerbindung, lokalGespeichert, lokalLoeschen } from './lokal.js';
import { onlineVerbindung, raumErstellen, raumBeitreten, onlineGespeichert, onlineVergessen } from './online.js';
import { MODUS_NAME } from '../engine/kern.js';
import { validieren } from '../engine/validator.js';

const app = $('#app');
const NAME = 'pyronesos-name';

function zufallsSeed() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
}

function start() {
  history.replaceState(null, '', location.pathname);
  const name = speicher.lesen(NAME, '');
  const online = onlineGespeichert();
  app.innerHTML = `
    <div class="start">
      <header class="titel"><img src="./icons/icon-192.png" alt="" width="72" height="72"><div><h1>Pyronesos</h1><p>Entkomme der Insel</p></div></header>
      <p class="einleitung">In 20 Tagen bricht der Vulkan aus. Erkundet die Insel, baut Werkzeuge und entkommt mit Floss, Signalfeuer oder Flugzeug.</p>
      <label class="feld">Dein Name <input id="name" maxlength="24" value="${esc(name)}" placeholder="z. B. Mika" autocomplete="nickname"></label>
      <section class="karte-box">
        <h2>Online mit mehreren Geräten</h2>
        ${online ? `<button class="haupt gross" id="online-weiter">Weiterspielen in Raum ${esc(online.code)}</button>` : ''}
        <button class="${online ? '' : 'haupt '}gross" id="online-neu">Raum erstellen</button>
        <div class="zeile"><input id="code" placeholder="Raumcode, z. B. PYR-4821" autocapitalize="characters" maxlength="8"><button id="beitreten">Beitreten</button></div>
      </section>
      <section class="karte-box">
        <h2>Auf diesem Gerät</h2>
        ${lokalGespeichert() ? '<button class="gross" id="lokal-weiter">Lokale Partie fortsetzen</button>' : ''}
        <button class="gross" id="lokal-neu">Neue Partie (gegen KI oder Gerät weitergeben)</button>
      </section>
      <p class="fuss leise">Regelstand Spielanleitung v6 · <a href="./anleitung.html" target="_blank" rel="noopener">Kurzregeln</a> · GBS St. Gallen 2026</p>
    </div>`;
  const nameLesen = () => { const n = $('#name').value.trim(); speicher.schreiben(NAME, n); return n; };
  $('#lokal-neu').addEventListener('click', () => einstellungen('lokal', nameLesen()));
  $('#lokal-weiter')?.addEventListener('click', () => lokalSpielen(null));
  $('#online-neu').addEventListener('click', () => { const n = nameLesen(); if (!n) return meldung('Bitte zuerst deinen Namen eingeben.'); einstellungen('online', n); });
  $('#online-weiter')?.addEventListener('click', () => onlineSpielen(online.code));
  const beitreten = async () => {
    const n = nameLesen();
    const code = $('#code').value.trim().toUpperCase();
    if (!n) return meldung('Bitte zuerst deinen Namen eingeben.');
    if (!/^PYR-\d{4}$/.test(code)) return meldung('Der Code sieht so aus: PYR-1234');
    await beitretenUndSpielen(code, n);
  };
  $('#beitreten').addEventListener('click', beitreten);
  $('#code').addEventListener('keydown', (e) => { if (e.key === 'Enter') beitreten(); });
}

function einstellungen(art, eigenerName) {
  const lokal = art === 'lokal';
  app.innerHTML = `
    <div class="start">
      <header class="titel klein"><button class="knopf-icon" id="zurueck" aria-label="Zurück">←</button><h1>${lokal ? 'Neue Partie auf diesem Gerät' : 'Raum erstellen'}</h1></header>
      <section class="karte-box">
        <h2>Modus</h2>
        <div class="wahl-liste">
          ${['koop', 'team', 'pvp'].map((m) => `<label><input type="radio" name="modus" value="${m}" ${m === 'koop' ? 'checked' : ''}><b>${esc(MODUS_NAME[m])}</b><span class="leise">${{ koop: 'Alle gegen die Insel, gemeinsam fliehen. Für die erste Partie empfohlen.', team: 'Zwei gegen zwei, genau 4 Personen.', pvp: 'Jede Person für sich, wer zuerst flieht, gewinnt.' }[m]}</span></label>`).join('')}
        </div>
        <h2>Plätze</h2>
        <div class="zeile"><label>Anzahl <select id="anzahl">${[2, 3, 4].map((n) => `<option ${n === 3 ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
        <div id="plaetze"></div>
      </section>
      <button class="haupt gross" id="los">${lokal ? 'Partie starten' : 'Raum erstellen'}</button>
    </div>`;
  const zeichnen = () => {
    const modus = $('input[name=modus]:checked').value;
    if (modus === 'team') $('#anzahl').value = '4';
    $('#anzahl').disabled = modus === 'team';
    const n = Number($('#anzahl').value);
    const alt = $$('#plaetze .platz').map((p) => ({ name: $('input[type=text]', p)?.value, ki: $('select', p)?.value === 'ki' }));
    $('#plaetze').innerHTML = Array.from({ length: n }, (_, k) => {
      const vorher = alt[k];
      const ki = vorher ? vorher.ki : k > 0 && lokal;
      const name = vorher?.name ?? (k === 0 ? eigenerName || 'Ich' : lokal ? `KI ${k}` : '');
      if (!lokal && k === 0) return `<div class="platz"><span class="nr">1</span><b>${esc(eigenerName)}</b><span class="leise">(du)</span></div>`;
      if (!lokal) return `<div class="platz"><span class="nr">${k + 1}</span><select><option value="mensch" ${ki ? '' : 'selected'}>Person (tritt mit Code bei)</option><option value="ki" ${ki ? 'selected' : ''}>KI</option></select></div>`;
      return `<div class="platz"><span class="nr">${k + 1}</span><input type="text" maxlength="24" value="${esc(name)}"><select><option value="mensch" ${ki ? '' : 'selected'}>Mensch</option><option value="ki" ${ki ? 'selected' : ''}>KI</option></select></div>`;
    }).join('');
    $$('#plaetze select').forEach((s) => s.addEventListener('change', () => {
      const inp = $('input[type=text]', s.parentElement);
      if (inp && s.value === 'ki' && !inp.value) inp.value = `KI ${[...$$('#plaetze .platz')].indexOf(s.parentElement)}`;
    }));
  };
  $$('input[name=modus]').forEach((r) => r.addEventListener('change', zeichnen));
  $('#anzahl').addEventListener('change', zeichnen);
  $('#zurueck').addEventListener('click', start);
  zeichnen();
  $('#los').addEventListener('click', async () => {
    const modus = $('input[name=modus]:checked').value;
    const plaetze = $$('#plaetze .platz').map((p, k) => ({
      name: (lokal ? $('input[type=text]', p).value.trim() : k === 0 ? eigenerName : '') || `Person ${k + 1}`,
      ki: k === 0 && !lokal ? false : $('select', p)?.value === 'ki',
    }));
    const v = validieren(cfg, { modus, spieler: plaetze.length });
    if (!v.ok) return meldung(v.fehler.join(' '), 'fehler');
    if (lokal) {
      if (plaetze.every((p) => p.ki)) return meldung('Mindestens ein Platz muss ein Mensch sein.');
      lokalLoeschen();
      lokalSpielen({ seed: zufallsSeed(), modus, sitze: plaetze });
    } else {
      $('#los').disabled = true;
      try {
        const code = await raumErstellen({ modus, sitze: plaetze });
        onlineSpielen(code);
      } catch (e) { meldung(e.message, 'fehler'); $('#los').disabled = false; }
    }
  });
}

function lokalSpielen(neu) {
  const vb = lokaleVerbindung(cfg, { neu, verlassen: start });
  if (!vb) return start();
  spielAnzeigen(app, cfg, vb);
}

async function beitretenUndSpielen(code, name) {
  try {
    await raumBeitreten(code, name);
    onlineSpielen(code);
  } catch (e) { meldung(e.message, 'fehler'); }
}

async function onlineSpielen(code) {
  app.innerHTML = '<div class="laden">Verbinde …</div>';
  try {
    const vb = await onlineVerbindung(code, { verlassen: () => { start(); } , vergessen: () => onlineVergessen() });
    spielAnzeigen(app, cfg, vb);
  } catch (e) {
    meldung(e.message, 'fehler');
    start();
  }
}

// Einladungslink: ?raum=PYR-1234 (beitreten) oder ?raum=…&platz=…&schluessel=… (Platz auf dieses Gerät holen)
async function einstieg() {
  const q = new URLSearchParams(location.search);
  const code = q.get('raum')?.toUpperCase();
  if (code && /^PYR-\d{4}$/.test(code)) {
    if (q.get('schluessel')) {
      try { await raumBeitreten(code, null, { platz: Number(q.get('platz')), schluessel: q.get('schluessel') }); return onlineSpielen(code); }
      catch (e) { meldung(e.message, 'fehler'); return start(); }
    }
    const gespeichert = onlineGespeichert();
    if (gespeichert?.code === code) return onlineSpielen(code);
    start();
    $('#code').value = code;
    meldung(`Einladung in Raum ${code}: Namen eingeben und «Beitreten» tippen.`);
    return;
  }
  start();
}

einstieg();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
