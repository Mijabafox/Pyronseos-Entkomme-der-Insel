// GET /api/zustand?raum=PYR-1234: aktueller Stand für das eigene Gerät. Antwort: { paket }
import { funktion } from '../server/http.js';
import { zustand } from '../server/logik.js';

export default funktion('GET', async ({ speicher, cfg, geraet, daten }) => ({ paket: await zustand(speicher, cfg, geraet, String(daten.raum ?? '').toUpperCase()) }));
