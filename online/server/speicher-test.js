// Speicher im Arbeitsspeicher, nur für Tests. Gleiche Schnittstelle wie speicher-supabase.js.
export function testSpeicher() {
  const raeume = new Map(), sichtZeilen = new Map();
  const kopie = (x) => JSON.parse(JSON.stringify(x));
  return {
    raeume, sichtZeilen,
    async anlegen(raum) { if (raeume.has(raum.code)) return false; raeume.set(raum.code, kopie(raum)); return true; },
    async laden(code) { const r = raeume.get(code); return r ? kopie(r) : null; },
    async speichern(raum, alteVersion) {
      const r = raeume.get(raum.code);
      if (!r || r.version !== alteVersion) return false;
      raeume.set(raum.code, kopie(raum)); return true;
    },
    async sichten(code, zeilen) { for (const z of zeilen) sichtZeilen.set(`${code}/${z.platz}`, kopie(z)); },
  };
}
