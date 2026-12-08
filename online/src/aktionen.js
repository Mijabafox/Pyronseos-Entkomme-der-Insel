// Beschriftung der erlaubten Aktionen für Knöpfe. Die Engine liefert nur Daten wie { typ: 'essen' },
// hier wird daraus ein verständlicher Text mit Symbol.
import { rezeptName, rezeptSymbol } from './texte.js';
import { rohstoffText } from '../engine/config.js';
import { tierName } from '../engine/namen.js';

// Aktionen, die man durch Tippen auf ein Feld auslöst (statt über einen Knopf).
export const FELD_AKTIONEN = new Set(['bewegen', 'aufdecken', 'fliehen', 'rauch']);

export function aktionText(a, sv, cfg) {
  const p = sv.spieler[sv.ich];
  const name = (k) => sv.spieler[k]?.name ?? `Person ${k + 1}`;
  switch (a.typ) {
    case 'wuerfeln': return `🎲 Weitsicht würfeln (W${cfg.zug.weitsicht.wuerfel})`;
    case 'abbauen': return '⛏️ Abbauen (danach endet der Zug)';
    case 'kompassBergen': return '🧭 Kompass bergen (danach endet der Zug)';
    case 'bandage': return '🩹 Bandage einsetzen (+2 Herzen)';
    case 'craften': return `${rezeptSymbol(a.rezept)} ${rezeptName(a.rezept)} bauen`;
    case 'essen': return `🍖 Essen (+${cfg.zug.nahrungEnergie} Energie)`;
    case 'trinken': return '💧 Trinken (Energie auf 6, Zug endet)';
    case 'shelterErholen': return `⛺ Im Shelter erholen (+${cfg.zug.rastenShelter} Energie, Zug endet)`;
    case 'reanimieren': return `🩹 ${name(a.ziel)} wiederbeleben`;
    case 'sammelfeld': return `📍 Sammelfeld: Strandfeld ${sv.felder[a.feld]?.kuestenNr ?? ''}`;
    case 'flossBauen': return a.art === 'solide' ? '🛶 Solides Floss bauen und fliehen' : '🛶 Not-Floss bauen (W6)';
    case 'wrackReparieren': return '✈️ Flugzeug reparieren und fliehen';
    case 'angreifen': return `⚔️ Duell gegen ${name(a.ziel)}`;
    case 'duell': return `⚔️ Fern-Duell gegen ${name(a.ziel)} (1 Energie)`;
    case 'joker': {
      const def = cfg.spezialkarten.karten[a.karte];
      const o = def?.ausspielen?.find((x) => x.wahl === a.wahl);
      return `🃏 ${def?.name ?? a.karte}${o?.name ? `: ${o.name}` : ''}`;
    }
    case 'kaempfen': {
      const k = sv.zug.kampf;
      return `⚔️ Kämpfen${k ? ` gegen ${tierName(k.tier)}` : ''}`;
    }
    case 'fliehen': return '🏃 Ausweichen';
    case 'wahl': return sv.zug.wahl?.optionen?.find((o) => o.index === a.index)?.name ?? `Möglichkeit ${a.index + 1}`;
    case 'beute': return a.wahl === 'route' ? '🧭 Routenkarte nehmen' : '🃏 1 Handkarte blind ziehen';
    case 'rauch': return a.feld === null ? 'Nicht ausweichen' : '💨 Hierhin ausweichen';
    case 'zugBeenden': {
      const rast = sv.zug.schritte === 0 && !sv.zug.abgebaut && p && p.energie < cfg.figur.energie;
      return rast ? `😴 Rasten (+${cfg.zug.rasten} Energie) und Zug beenden` : '⏭️ Zug beenden';
    }
    default: return a.typ;
  }
}

// Kurzer Hinweis, was gerade zu tun ist.
export function phaseHinweis(paket, cfg) {
  const sv = paket.sicht;
  if (!sv) return '';
  if (sv.ende) return 'Die Partie ist zu Ende.';
  const dran = paket.wer === paket.platz;
  const name = paket.sitze[paket.wer]?.name ?? '';
  if (paket.angebot && paket.angebot.mit === paket.platz) return `${paket.sitze[paket.angebot.von].name} bietet dir einen Handel an.`;
  if (paket.angebot) return `Warte auf die Antwort von ${paket.sitze[paket.angebot.mit].name} …`;
  if (!dran) return `${name} ist am Zug …`;
  const z = sv.zug, p = sv.spieler[sv.ich];
  switch (z.phase) {
    case 'weitsicht_wuerfeln': return 'Dein Zug beginnt mit der Weitsicht.';
    case 'weitsicht_waehlen': return `Tippe ${z.weitsichtOffen} verdeckte${z.weitsichtOffen === 1 ? 's Feld' : ' Felder'} (Umkreis ${z.weitsichtRadius}) zum Aufdecken.`;
    case 'bewegung': return `Tippe ein Nachbarfeld zum Laufen. Du hast ${p.energie} Energie.`;
    case 'aktion': return 'Du kannst noch bauen oder den Zug beenden.';
    case 'kampf': {
      const k = z.kampf;
      const gross = k && k.tier in cfg.tiere.gross;
      return k ? `Kampf gegen ${tierName(k.tier)}: du brauchst ${gross ? cfg.tiere.zielGross : cfg.tiere.zielKlein} oder mehr.` : 'Kampf!';
    }
    case 'wahl': return 'Triff eine Wahl.';
    case 'beute': return 'Du hast das Duell gewonnen: wähle deine Beute.';
    case 'rauch': return 'Rauchbombe: tippe ein Feld zum Ausweichen oder verzichte.';
    default: return '';
  }
}

export { rohstoffText };
