// Online-Verbindung: Die Partie liegt auf dem Server. Das Gerät schickt Züge an /api/zug und bekommt
// neue Stände sofort über Supabase Realtime (Tabelle «sichten», jede Person sieht nur ihre eigene Zeile).
// Anmeldung: anonym, ohne Konto. Die Kennung bleibt im Browser gespeichert, damit man nach einem Neuladen
// automatisch wieder auf seinem Platz sitzt.
import { createClient } from '@supabase/supabase-js';
import { speicher, dialog, meldung, $, esc } from './dom.js';

const SCHLUESSEL = 'pyronesos-online';
let supabase = null;
let testServer = null; // Kennung dieses Geräts, wenn der lokale Testserver (npm run testserver) läuft

async function verbinden() {
  if (supabase || testServer) return supabase;
  const r = await fetch('./api/konfig');
  const k = r.ok || r.status === 503 ? await r.json().catch(() => ({})) : {};
  if (k.modus === 'testserver') {
    testServer = speicher.lesen('pyronesos-geraet') ?? crypto.randomUUID();
    speicher.schreiben('pyronesos-geraet', testServer);
    return null;
  }
  if (!k.url || !k.schluessel) throw new Error('Der Online-Modus ist noch nicht eingerichtet (Supabase fehlt).');
  supabase = createClient(k.url, k.schluessel, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'pyronesos-auth' } });
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    const { error } = await supabase.auth.signInAnonymously();
    if (error) throw new Error(`Anmeldung fehlgeschlagen: ${error.message}. Ist «Anonymous sign-ins» in Supabase eingeschaltet?`);
  }
  return supabase;
}

async function api(pfad, inhalt) {
  const sb = await verbinden();
  const token = sb ? (await sb.auth.getSession()).data.session?.access_token ?? '' : testServer;
  const r = await fetch(`./api/${pfad}`, {
    method: inhalt ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: inhalt ? JSON.stringify(inhalt) : undefined,
  });
  let antwort = {};
  try { antwort = await r.json(); } catch { /* keine JSON-Antwort */ }
  if (!r.ok) throw new Error(antwort.fehler ?? `Server-Fehler ${r.status}`);
  return antwort;
}

export const onlineGespeichert = () => speicher.lesen(SCHLUESSEL);
export const onlineVergessen = () => speicher.loeschen(SCHLUESSEL);

export async function raumErstellen({ modus, sitze }) {
  const r = await api('raum', { modus, sitze });
  speicher.schreiben(SCHLUESSEL, { code: r.code });
  return r.code;
}

export async function raumBeitreten(code, name, uebernahme = null) {
  const r = await api('beitreten', { raum: code, name, ...(uebernahme ?? {}) });
  speicher.schreiben(SCHLUESSEL, { code });
  return r;
}

export async function onlineVerbindung(code, { verlassen }) {
  const sb = await verbinden();
  let hoerer = null, letzte = -1, kanal = null, zeit = null;

  const anwenden = (paket) => {
    if (!paket || paket.nummer < letzte) return; // nie auf einen älteren Stand zurückspringen
    letzte = paket.nummer;
    hoerer?.(paket);
  };
  const laden = async () => { try { anwenden((await api(`zustand?raum=${encodeURIComponent(code)}`)).paket); } catch (e) { meldung(e.message, 'fehler'); } };

  const erstes = (await api(`zustand?raum=${encodeURIComponent(code)}`)).paket;

  // Live-Updates: Änderungen an der eigenen Sicht (Row Level Security liefert nur die eigene Zeile).
  if (sb) {
    kanal = sb.channel(`raum-${code}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sichten', filter: `raum=eq.${code}` }, (e) => (e.new?.sicht ? anwenden(e.new.sicht) : laden())) // ohne Inhalt (z. B. zu gross): nachladen
      .subscribe();
  }
  // Sicherheitsnetz, falls Realtime kurz weg ist: regelmässig und beim Zurückkehren in die App nachladen.
  // Mit dem lokalen Testserver (ohne Realtime) wird häufiger nachgefragt.
  zeit = setInterval(laden, sb ? 15000 : 1500);
  const sichtbar = () => { if (document.visibilityState === 'visible') laden(); };
  document.addEventListener('visibilitychange', sichtbar);
  window.addEventListener('online', laden);

  const link = `${location.origin}${location.pathname}?raum=${encodeURIComponent(code)}`;

  return {
    titel: `Raum ${code}`,
    mehrereMenschen: false,
    abonnieren(fn) { hoerer = fn; anwenden(erstes); },
    async senden(a) {
      const r = await api('zug', { raum: code, aktion: a });
      anwenden(r.paket);
      return r.fehler ?? null;
    },
    async teilen() {
      const text = `Spiel mit mir Pyronesos! Raumcode ${code}`;
      if (navigator.share) { try { await navigator.share({ title: 'Pyronesos', text, url: link }); return; } catch { /* abgebrochen */ } }
      try { await navigator.clipboard.writeText(link); meldung('Einladungslink kopiert.'); } catch { dialog(`<h2>Einladen</h2><p>Code: <b>${esc(code)}</b></p><p><input readonly value="${esc(link)}" style="width:100%"></p><div class="dialog-knoepfe"><button class="haupt" data-zu>OK</button></div>`); }
    },
    async geraetWechsel() {
      const r = await api(`schluessel?raum=${encodeURIComponent(code)}`);
      const url = `${location.origin}${location.pathname}?raum=${encodeURIComponent(code)}&platz=${r.platz}&schluessel=${encodeURIComponent(r.schluessel)}`;
      const d = dialog(`<h2>Auf anderem Gerät weiterspielen</h2><p>Öffne diesen Link auf dem neuen Gerät. Er gilt nur für deinen Platz. Teile ihn mit niemandem sonst.</p><p><input readonly id="g-link" value="${esc(url)}" style="width:100%"></p><div class="dialog-knoepfe"><button id="g-kopieren">Kopieren</button><button class="haupt" data-zu>OK</button></div>`);
      $('#g-kopieren', d).addEventListener('click', async () => { try { await navigator.clipboard.writeText(url); meldung('Link kopiert.'); } catch { $('#g-link', d).select(); } });
    },
    verlassen() {
      clearInterval(zeit);
      document.removeEventListener('visibilitychange', sichtbar);
      window.removeEventListener('online', laden);
      if (kanal) sb?.removeChannel(kanal);
      hoerer = null;
      verlassen();
    },
  };
}
