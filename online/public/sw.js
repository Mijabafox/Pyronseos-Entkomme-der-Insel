// Service Worker: macht Pyronesos installierbar und offline spielbar (lokale Partien).
// Seiten: zuerst Netz, sonst Zwischenspeicher. Bilder und Skripte: Zwischenspeicher, im Hintergrund auffrischen.
// Die Serverfunktionen (/api) und Supabase werden nie zwischengespeichert.
const CACHE = 'pyronesos-v1';
const START = ['./', './index.html', './anleitung.html', './manifest.webmanifest', './icons/icon-192.png', './brett/brett-web.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(START)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((alle) => Promise.all(alle.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => { const k = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, k)); return r; }).catch(() => caches.match(e.request).then((r) => r ?? caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.match(e.request).then((alt) => {
    const neu = fetch(e.request).then((r) => { if (r.ok) { const k = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, k)); } return r; }).catch(() => alt);
    return alt ?? neu;
  }));
});
