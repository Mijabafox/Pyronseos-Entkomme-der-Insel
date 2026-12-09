// Kleine DOM-Hilfen für die Oberfläche.
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const speicher = {
  lesen(k, ersatz = null) { try { const v = localStorage.getItem(k); return v === null ? ersatz : JSON.parse(v); } catch { return ersatz; } },
  schreiben(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* privat oder voll */ } },
  loeschen(k) { try { localStorage.removeItem(k); } catch { /* egal */ } },
};

// Modaler Dialog. `html` ist der Inhalt, Knöpfe mit data-zu schliessen ihn.
export function dialog(html, { klasse = '' } = {}) {
  let d = $('#dialog');
  if (!d) { d = document.createElement('dialog'); d.id = 'dialog'; document.body.appendChild(d); }
  d.className = klasse;
  d.innerHTML = `<div class="dialog-rahmen">${html}</div>`;
  d.querySelectorAll('[data-zu]').forEach((b) => b.addEventListener('click', () => d.close()));
  if (!d.open) d.showModal();
  return d;
}
export function dialogZu() { const d = $('#dialog'); if (d?.open) d.close(); }

// Kurze Meldung unten am Bildschirm.
export function meldung(text, art = '') {
  let m = $('#meldung');
  if (!m) { m = document.createElement('div'); m.id = 'meldung'; document.body.appendChild(m); }
  m.textContent = text;
  m.className = `sichtbar ${art}`;
  clearTimeout(meldung.t);
  meldung.t = setTimeout(() => { m.className = ''; }, 3500);
}
