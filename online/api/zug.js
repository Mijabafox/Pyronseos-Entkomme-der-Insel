// POST /api/zug: Partie starten oder einen Zug ausführen. Antwort: { fehler, paket }
import { funktion } from '../server/http.js';
import { zug } from '../server/logik.js';

export default funktion('POST', async ({ speicher, cfg, geraet, daten }) => zug(speicher, cfg, geraet, { raum: String(daten.raum ?? '').toUpperCase(), aktion: daten.aktion }));
