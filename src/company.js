// A company's basics: who is who (your railroad is owner 0, rivals 1…), money spent and booked in its ledger, and
// the news.
import { MONTHS } from './rules.js';
import { YOU } from './world.js';

export function newLedger() {
  return { revenue: 0, track: 0, stations: 0, trains: 0, trainMaint: 0, trackMaint: 0, stationMaint: 0, interest: 0 };
}

export const fmtDate = g => `${MONTHS[g.date.month]} ${g.date.year}`;
export function announce(g, headline, body = '', kind = 'news') {
  g.news.push({ id: ++g.newsSeq, date: fmtDate(g), headline, body, kind });
}

// Companies are numbered: YOU (0) is your railroad, rivals are 1… (g.rivals[owner - 1]).
export { YOU };
// a company's stations
export const stationsOf = (g, owner) => g.stations.filter(s => s.owner === owner && !s.gone); // (not a dissolved railroad's)
export const rivalOf = (g, owner) => g.rivals?.[owner - 1];

export function spend(g, amount, category, owner = YOU) {
  if (owner !== YOU) {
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
