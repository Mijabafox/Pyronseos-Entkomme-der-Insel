// Gemeinsame Hilfen für die Serverfunktionen in api/ (Vercel, Node).
import fs from 'node:fs';
import path from 'node:path';
import { geraetVon, supabaseSpeicher } from './speicher-supabase.js';

let cfgCache = null;
// Konfiguration aus config/config.json (in vercel.json per includeFiles mitgeliefert)
export function konfig() {
  if (!cfgCache) cfgCache = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'config', 'config.json'), 'utf8'));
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
      antworten(res, status, { fehler: status >= 500 && !e.status ? 'Unerwarteter Serverfehler.' : e.message });
    }
  };
}
