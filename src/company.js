// A company's basics: who is who (your railroad is owner 0, rivals 1…), money spent and booked in its ledger, and
// the news.
import { MONTHS } from './rules.js';

export function newLedger() {
  return { revenue: 0, track: 0, stations: 0, trains: 0, trainMaint: 0, trackMaint: 0, stationMaint: 0, interest: 0 };
}

export const fmtDate = g => `${MONTHS[g.date.month]} ${g.date.year}`;
export function announce(g, headline, body = '', kind = 'news') {
  g.news.push({ id: ++g.newsSeq, date: fmtDate(g), headline, body, kind });
}

// Company 0 is the player's; rivals are g.rivals[owner - 1].
// a company's stations (owner 0: yours)
export const stationsOf = (g, owner) => g.stations.filter(s => s.owner === owner);
export const rivalOf = (g, owner) => g.rivals?.[owner - 1];

export function spend(g, amount, category, owner = 0) {
  if (owner !== 0) {
    const r = rivalOf(g, owner);
    if (!r || amount > r.cash) return false;
    r.cash -= amount;
    return true;
  }
  if (amount > g.cash) return false;
  g.cash -= amount;
  g.ledger[category] += amount;
  return true;
}
