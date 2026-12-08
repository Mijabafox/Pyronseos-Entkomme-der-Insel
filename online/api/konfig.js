// GET /api/konfig: öffentliche Supabase-Adresse und öffentlicher Schlüssel für die Geräte.
// Der geheime Service-Schlüssel wird hier nie herausgegeben.
import { umgebung } from '../server/speicher-supabase.js';
import { antworten } from '../server/http.js';

export default function handler(req, res) {
  const u = umgebung();
  antworten(res, u.url && u.oeffentlich ? 200 : 503, { url: u.url, schluessel: u.oeffentlich });
}
