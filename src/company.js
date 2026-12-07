// A company's basics: who is who (your railroad is owner 0, rivals 1…), money spent and booked in its ledger, and
// the news.
import { MONTHS } from './rules.js';
import { YOU } from './world.js';

export function newLedger() {
  return { revenue: 0, other: 0, track: 0, stations: 0, trains: 0, trainMaint: 0, trackMaint: 0, stationMaint: 0, interest: 0 }; // (other: priority shipments)
}

export const fmtDate = g => `${MONTHS[g.date.month]} ${g.date.year}`;
// News. `extra`: { urgent: true } for news that asks something of you now (shown at once, over any dialog, the game
// waiting), with `show` where to look: { station } or { stocks: true }; { loco } for a new engine's advertisement.
export function announce(g, headline, body = '', kind = 'news', extra = {}) {
  g.news.push({ id: ++g.newsSeq, date: fmtDate(g), headline, body, kind, ...extra });
}

// Companies are numbered: YOU (0) is your railroad, rivals are 1… (g.rivals[owner - 1]).
export { YOU };
// The stations still standing: a dissolved railroad's are gone, but keep their place in g.stations (a station's id is
// its place there). Code going through all stations uses this (test/tidy.test.js checks).
export const openStations = g => g.stations.filter(s => !s.gone);
// a company's stations
export const stationsOf = (g, owner) => openStations(g).filter(s => s.owner === owner);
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
