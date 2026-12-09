// Gemeinsame Hilfen für die Serverfunktionen in api/ (Vercel, Node).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { geraetVon, supabaseSpeicher } from './speicher-supabase.js';

let cfgCache = null;
// Konfiguration aus config/config.json (in vercel.json per includeFiles mitgeliefert)
export function konfig() {
  if (!cfgCache) {
    // Auf Vercel liegt config/ je nach Einstellung neben dem Arbeitsverzeichnis oder neben diesem Ordner.
    const orte = [path.join(process.cwd(), 'config', 'config.json'), fileURLToPath(new URL('../config/config.json', import.meta.url)), path.join(process.cwd(), 'online', 'config', 'config.json')];
    const ort = orte.find((o) => fs.existsSync(o));
    if (!ort) throw Object.assign(new Error('Spielkonfiguration (config.json) nicht gefunden.'), { status: 500 });
    cfgCache = JSON.parse(fs.readFileSync(ort, 'utf8'));
  }
  return cfgCache;
}

export async function koerper(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const teile = [];
  for await (const t of req) teile.push(t);
  const text = Buffer.concat(teile).toString('utf8');
  return text ? JSON.parse(text) : {};
}

export function antworten(res, status, daten) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(daten));
}

// Rahmen für eine Funktion: Methode prüfen, Gerät anmelden, Fehler in Klartext zurückgeben.
export function funktion(methode, arbeit) {
  return async (req, res) => {
    try {
      if (req.method !== methode) return antworten(res, 405, { fehler: 'Methode nicht erlaubt.' });
      const geraet = await geraetVon(req);
      const daten = methode === 'POST' ? await koerper(req) : Object.fromEntries(new URL(req.url, 'http://x').searchParams);
      const erg = await arbeit({ speicher: supabaseSpeicher(), cfg: konfig(), geraet, daten });
      antworten(res, 200, erg);
    } catch (e) {
      const status = e.status ?? 500;
      if (status >= 500) console.error(e);
      // Datenbank-Fehler im Klartext zeigen (enthalten keine Schlüssel), alles andere bleibt allgemein.
      const text = e.status || String(e.message).startsWith('Datenbank:') ? e.message : 'Unerwarteter Serverfehler.';
      antworten(res, status, { fehler: text });
    }
  };
}
