// GET /api/schluessel?raum=PYR-1234: geheimer Link-Schlüssel für den eigenen Platz (Gerätewechsel).
import { funktion } from '../server/http.js';
import { platzSchluessel } from '../server/logik.js';

export default funktion('GET', async ({ speicher, geraet, daten }) => platzSchluessel(speicher, geraet, String(daten.raum ?? '').toUpperCase()));
