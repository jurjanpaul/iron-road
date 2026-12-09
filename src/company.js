// A company's basics: who is who (your railroad is owner 0, rivals 1…), money spent and booked in its ledger, and
// the news.
import { MONTHS } from './rules.js';
import { YOU } from './world.js';

export function newLedger() {
  return { revenue: 0, other: 0, track: 0, stations: 0, trains: 0, trainMaint: 0, trackMaint: 0, stationMaint: 0, interest: 0 }; // (other: priority shipments)
}

export const fmtDate = g => `${MONTHS[g.date.month]} ${g.date.year}`;
// News. `extra`: { urgent: true } for news that asks something of you now (shown at once, over any dialog, the game
// waiting), with `show` where to look: { station } or { stocks: true }; { loco } for a new engine's advertisement;
// { front: true } for news of a kind that is otherwise brief (a town growing, a shipment's end) on the front page;
// { year } for an annual report.
export function announce(g, headline, body = '', kind = 'news', extra = {}) {
  g.news.push({ id: ++g.newsSeq, date: fmtDate(g), headline, body, kind, ...extra });
}

// The game over for you (once: a game already over stays over as it ended): why, at length and in short, and the news
// on the front page.
export function endGame(g, headline, reason, short) {
  if (g.over) return;
  g.over = { reason, short };
  announce(g, headline, reason, 'over');
}

// Companies are numbered: YOU (0) is your railroad, rivals are 1… (g.rivals[owner - 1]).
export { YOU };
// The stations still standing: a dissolved railroad's are gone, but keep their place in g.stations (a station's id is
// its place there). Code going through all stations uses this (test/tidy.test.js checks).
export const openStations = g => g.stations.filter(s => !s.gone);
// a company's stations
export const stationsOf = (g, owner) => openStations(g).filter(s => s.owner === owner);
export const rivalOf = (g, owner) => g.rivals?.[owner - 1];
// Your railroad's own things are the game's (g.company, g.cash, g.stock); a rival's are its own: these go by owner.
export const companyName = (g, owner) => (+owner === YOU ? g.company : rivalOf(g, +owner)?.name);
export const stockOf = (g, owner) => (owner === YOU ? g.stock : rivalOf(g, owner)?.stock);
export const cashOf = (g, owner) => (owner === YOU ? g.cash : rivalOf(g, owner).cash);
export function addCash(g, owner, amount) {
  if (owner === YOU) g.cash += amount; else rivalOf(g, owner).cash += amount;
}
// A rival no longer trading (taken over or dissolved): no cash or debts left, and room for a new one in time.
export function closeCompany(g, r) {
  r.cash = 0; r.bonds = 0; r.active = false;
  g.rivalGone = g.day;
  g.trackVersion++;
}
// All railroads still trading: [{ owner, name, stock }]
export function companies(g) {
  return [{ owner: YOU, name: g.company, stock: g.stock }, ...g.rivals.filter(r => r.active).map(r => ({ owner: r.id, name: r.name, stock: r.stock }))];
}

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
