// Zoomen und Verschieben des Spielbretts mit Maus und Fingern.
// Ein Finger (oder Maus) verschiebt, zwei Finger zoomen, das Mausrad zoomt.
// Ein kurzer Tipp ohne Bewegung ruft `beiTipp(element)` auf.

export function zoombar(rahmen, inhalt, { beiTipp, min = 0.6, max = 5 } = {}) {
  const z = { x: 0, y: 0, f: 1 };
  const finger = new Map();
  let start = null, bewegt = false, pinch = null;

  // Hält das Brett im Bild: es kann nicht ganz aus dem Rahmen geschoben werden.
  const begrenzen = () => {
    const kind = inhalt.firstElementChild;
    if (!kind) return;
    const r = rahmen.getBoundingClientRect();
    // Lage des Bretts im Inhalt bei Zoom 1 (das Brett ist im Inhalt zentriert).
    const ri = inhalt.getBoundingClientRect(), rk = kind.getBoundingClientRect();
    const alt = Number(inhalt.dataset.f || 1);
    // Versatz und Grösse bei Zoom 1 aus der aktuellen Lage zurückrechnen.
    const ox = ((rk.left - ri.left) / alt) * z.f, oy = ((rk.top - ri.top) / alt) * z.f;
    const w = (rk.width / alt) * z.f, h = (rk.height / alt) * z.f;
    if (!w || !h) return;
    const rand = 40;
    const achse = (pos, o, gross, platz) => (gross + rand * 2 <= platz
      ? (platz - gross) / 2 - o
      : Math.min(rand - o, Math.max(platz - gross - rand - o, pos)));
    z.x = achse(z.x, ox, w, r.width);
    z.y = achse(z.y, oy, h, r.height);
  };
  const setzen = () => { begrenzen(); inhalt.style.transform = `translate(${z.x}px, ${z.y}px) scale(${z.f})`; inhalt.dataset.f = z.f; };
  const zoomUm = (px, py, neu) => {
    neu = Math.min(max, Math.max(min, neu));
    const r = rahmen.getBoundingClientRect();
    const x = px - r.left, y = py - r.top;
    z.x = x - ((x - z.x) * neu) / z.f;
    z.y = y - ((y - z.y) * neu) / z.f;
    z.f = neu;
    setzen();
  };

  rahmen.addEventListener('pointerdown', (e) => {
    rahmen.setPointerCapture(e.pointerId);
    finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (finger.size === 1) { start = { x: e.clientX, y: e.clientY, zx: z.x, zy: z.y }; bewegt = false; }
    if (finger.size === 2) {
      const [a, b] = [...finger.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), f: z.f };
      bewegt = true;
    }
  });
  rahmen.addEventListener('pointermove', (e) => {
    if (!finger.has(e.pointerId)) return;
    finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (finger.size === 2 && pinch) {
      const [a, b] = [...finger.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomUm((a.x + b.x) / 2, (a.y + b.y) / 2, (pinch.f * d) / pinch.d);
      return;
    }
    if (finger.size === 1 && start) {
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.hypot(dx, dy) > 8) bewegt = true;
      if (bewegt) { z.x = start.zx + dx; z.y = start.zy + dy; setzen(); }
    }
  });
  const loslassen = (e) => {
    if (!finger.has(e.pointerId)) return;
    finger.delete(e.pointerId);
    if (finger.size < 2) pinch = null;
    if (finger.size === 0) {
      if (!bewegt && beiTipp) {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        if (el) beiTipp(el);
      }
      start = null;
    } else if (finger.size === 1) {
      const [a] = [...finger.values()];
      start = { x: a.x, y: a.y, zx: z.x, zy: z.y };
    }
  };
  rahmen.addEventListener('pointerup', loslassen);
  rahmen.addEventListener('pointercancel', loslassen);
  rahmen.addEventListener('wheel', (e) => { e.preventDefault(); zoomUm(e.clientX, e.clientY, z.f * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });

  return {
    zuruecksetzen() { z.x = 0; z.y = 0; z.f = 1; setzen(); },
    zoom(faktor) { const r = rahmen.getBoundingClientRect(); zoomUm(r.left + r.width / 2, r.top + r.height / 2, z.f * faktor); },
    // Bringt einen Punkt (in Pixeln innerhalb des Inhalts bei Zoom 1) in die Mitte.
    zentrieren(px, py, f = z.f) {
      const r = rahmen.getBoundingClientRect();
      z.f = Math.min(max, Math.max(min, f));
      z.x = r.width / 2 - px * z.f; z.y = r.height / 2 - py * z.f; setzen();
    },
    get faktor() { return z.f; },
  };
}
