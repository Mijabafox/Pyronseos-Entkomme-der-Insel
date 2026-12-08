// POST /api/beitreten: Platz in einem Raum übernehmen. Antwort: { platz }
import { funktion } from '../server/http.js';
import { beitreten } from '../server/logik.js';

export default funktion('POST', async ({ speicher, cfg, geraet, daten }) => {
  const r = await beitreten(speicher, cfg, geraet, { raum: String(daten.raum ?? '').toUpperCase(), name: daten.name, platz: daten.platz, schluessel: daten.schluessel });
  return { platz: r.platz };
});
