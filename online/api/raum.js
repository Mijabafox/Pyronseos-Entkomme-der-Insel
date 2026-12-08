// POST /api/raum: neuen Raum erstellen. Antwort: { code }
import { funktion } from '../server/http.js';
import { raumErstellen } from '../server/logik.js';

export default funktion('POST', async ({ speicher, cfg, geraet, daten }) => {
  const raum = await raumErstellen(speicher, cfg, geraet, daten);
  return { code: raum.code };
});
