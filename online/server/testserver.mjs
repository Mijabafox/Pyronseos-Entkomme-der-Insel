// Lokaler Testserver: Online-Modus ohne Vercel und ohne Supabase, z. B. für Testspiele im selben WLAN.
// Start:  npm run build  und dann  npm run testserver   →  http://<IP-dieses-Computers>:8080
// Die Räume liegen nur im Arbeitsspeicher und sind nach einem Neustart weg. Geräte werden nicht geprüft,
// deshalb nur in einem vertrauenswürdigen Netz verwenden.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { raumErstellen, beitreten, zustand, zug, platzSchluessel } from './logik.js';
import { testSpeicher } from './speicher-test.js';

const wurzel = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(wurzel, 'dist');
const cfg = JSON.parse(fs.readFileSync(path.join(wurzel, 'config', 'config.json'), 'utf8'));
const speicher = testSpeicher();
const PORT = Number(process.env.PORT ?? 8080);
const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };

const senden = (res, status, daten) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(daten)); };

async function api(req, res, url) {
  const name = url.pathname.replace(/^.*\/api\//, '');
  if (name === 'konfig') return senden(res, 200, { modus: 'testserver' });
  const geraet = (req.headers.authorization ?? '').replace(/^Bearer /, '');
  if (!geraet) return senden(res, 401, { fehler: 'Nicht angemeldet.' });
  let daten = Object.fromEntries(url.searchParams);
  if (req.method === 'POST') { let t = ''; for await (const s of req) t += s; daten = t ? JSON.parse(t) : {}; }
  const raum = String(daten.raum ?? '').toUpperCase();
  try {
    switch (name) {
      case 'raum': return senden(res, 200, { code: (await raumErstellen(speicher, cfg, geraet, daten)).code });
      case 'beitreten': return senden(res, 200, { platz: (await beitreten(speicher, cfg, geraet, { ...daten, raum })).platz });
      case 'zustand': return senden(res, 200, { paket: await zustand(speicher, cfg, geraet, raum) });
      case 'zug': return senden(res, 200, await zug(speicher, cfg, geraet, { raum, aktion: daten.aktion }));
      case 'schluessel': return senden(res, 200, await platzSchluessel(speicher, geraet, raum));
      default: return senden(res, 404, { fehler: 'Unbekannt.' });
    }
  } catch (e) { senden(res, e.status ?? 500, { fehler: e.message }); }
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.includes('/api/')) return api(req, res, url);
  let datei = path.normalize(path.join(dist, decodeURIComponent(url.pathname)));
  if (!datei.startsWith(dist)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(datei) || fs.statSync(datei).isDirectory()) datei = path.join(dist, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPEN[path.extname(datei)] ?? 'application/octet-stream' });
  fs.createReadStream(datei).pipe(res);
}).listen(PORT, () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter((x) => x && x.family === 'IPv4' && !x.internal).map((x) => x.address);
  console.log(`Pyronesos-Testserver läuft: http://localhost:${PORT}${ips.length ? ` · im WLAN: ${ips.map((ip) => `http://${ip}:${PORT}`).join(', ')}` : ''}`);
});
