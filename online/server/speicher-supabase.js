// Speicher in Supabase (Postgres). Wird nur auf dem Server benutzt, mit dem geheimen Service-Schlüssel.
// Tabellen siehe supabase/schema.sql.
import { createClient } from '@supabase/supabase-js';

export function umgebung() {
  const e = process.env;
  return {
    url: e.SUPABASE_URL ?? e.NEXT_PUBLIC_SUPABASE_URL ?? null,
    // öffentlicher Schlüssel für die Geräte (anon oder publishable)
    oeffentlich: e.SUPABASE_ANON_KEY ?? e.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? e.SUPABASE_PUBLISHABLE_KEY ?? e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? null,
    // geheimer Schlüssel nur für den Server (service_role oder secret)
    geheim: e.SUPABASE_SERVICE_ROLE_KEY ?? e.SUPABASE_SECRET_KEY ?? null,
  };
}

let client = null;
export function adminClient() {
  if (client) return client;
  const u = umgebung();
  if (!u.url || !u.geheim) throw Object.assign(new Error('Supabase ist auf dem Server nicht eingerichtet (Umgebungsvariablen fehlen).'), { status: 503 });
  client = createClient(u.url, u.geheim, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

// Prüft das Anmelde-Token des Geräts und gibt die anonyme Kennung zurück.
export async function geraetVon(req) {
  const h = req.headers.authorization ?? req.headers.Authorization ?? '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) throw Object.assign(new Error('Nicht angemeldet.'), { status: 401 });
  const { data, error } = await adminClient().auth.getUser(token);
  if (error || !data?.user) throw Object.assign(new Error('Anmeldung abgelaufen, bitte Seite neu laden.'), { status: 401 });
  return data.user.id;
}

export function supabaseSpeicher() {
  const db = adminClient();
  const pruefen = (r) => {
    if (!r.error) return r;
    // 42501 = keine Rechte: rechte.sql wurde noch nicht ausgeführt.
    if (r.error.code === '42501') throw new Error('Datenbank: keine Zugriffsrechte. Bitte supabase/rechte.sql im SQL Editor von Supabase ausführen.');
    throw new Error(`Datenbank: ${r.error.message}`);
  };
  const sitzeAbgleichen = async (raum) => {
    pruefen(await db.from('sitze').upsert(raum.sitze.map((x, k) => ({ raum: raum.code, platz: k, name: x.name || '', geraet: x.geraet, ki: x.ki }))));
  };
  return {
    async anlegen(raum) {
      const r = await db.from('raeume').insert({ code: raum.code, modus: raum.modus, plaetze: raum.sitze.length, status: raum.status, ersteller: raum.ersteller, version: raum.version });
      if (r.error) { if (r.error.code === '23505') return false; pruefen(r); }
      pruefen(await db.from('partien').insert({ raum: raum.code, seed: 0, zustand: raum, version: raum.version }));
      await sitzeAbgleichen(raum);
      return true;
    },
    async laden(code) {
      const r = pruefen(await db.from('partien').select('zustand, version').eq('raum', code).maybeSingle());
      return r.data ? { ...r.data.zustand, version: r.data.version } : null;
    },
    async speichern(raum, alteVersion) {
      const r = pruefen(await db.from('partien')
        .update({ zustand: raum, version: raum.version, seed: raum.tisch?.seed ?? 0 })
        .eq('raum', raum.code).eq('version', alteVersion).select('raum'));
      if (!r.data?.length) return false;
      pruefen(await db.from('raeume').update({ status: raum.status, version: raum.version, geaendert_am: new Date().toISOString() }).eq('code', raum.code));
      await sitzeAbgleichen(raum);
      return true;
    },
    async sichten(code, zeilen) {
      if (!zeilen.length) return;
      // Alte Zeilen von Plätzen, die jetzt einem anderen Gerät gehören, werden einfach überschrieben.
      pruefen(await db.from('sichten').upsert(zeilen.map((z) => ({ raum: code, platz: z.platz, geraet: z.geraet, version: z.version, sicht: z.sicht }))));
    },
  };
}
