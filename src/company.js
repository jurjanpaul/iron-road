// A company's basics: who is who (your railroad is owner 0, rivals 1…), money spent and booked in its ledger, and
// the news.
import { MONTHS } from './rules.js';
import { YOU } from './world.js';

export function newLedger() {
  return { revenue: 0, other: 0, track: 0, stations: 0, trains: 0, trainMaint: 0, trackMaint: 0, stationMaint: 0, interest: 0 }; // (other: priority shipments)
}

export const fmtDate = game => `${MONTHS[game.date.month]} ${game.date.year}`;
// News. `extra`: { urgent: true } for news that asks something of you now (shown at once, over any dialog, the game
// waiting), with `show` where to look: { station } or { stocks: true }; { loco } for a new engine's advertisement;
// { front: true } for news of a kind that is otherwise brief (a town growing, a shipment's end) on the front page;
// { year } for an annual report.
export function announce(game, headline, body = '', kind = 'news', extra = {}) {
  game.news.push({ id: ++game.newsSeq, date: fmtDate(game), headline, body, kind, ...extra });
}

// The game over for you (once: a game already over stays over as it ended): why, at length and in short, and the news
// on the front page.
export function endGame(game, headline, reason, short) {
  if (game.over) return;
  game.over = { reason, short };
  announce(game, headline, reason, 'over');
}

// Companies are numbered: YOU (0) is your railroad, rivals are 1… (game.rivals[owner - 1]).
export { YOU };
// The stations still standing: a dissolved railroad's are gone, but keep their place in game.stations (a station's id
// is its place there). Code going through all stations uses this (test/tidy.test.js checks).
export const openStations = game => game.stations.filter(station => !station.gone);
// a company's stations
export const stationsOf = (game, owner) => openStations(game).filter(station => station.owner === owner);
export const rivalOf = (game, owner) => game.rivals?.[owner - 1];
// Your railroad's own things are the game's (game.company, game.cash, game.stock); a rival's are its own: these go by owner.
export const companyName = (game, owner) => (+owner === YOU ? game.company : rivalOf(game, +owner)?.name);
export const stockOf = (game, owner) => (owner === YOU ? game.stock : rivalOf(game, owner)?.stock);
export const cashOf = (game, owner) => (owner === YOU ? game.cash : rivalOf(game, owner).cash);
export function addCash(game, owner, amount) {
  if (owner === YOU) game.cash += amount; else rivalOf(game, owner).cash += amount;
}
// A rival no longer trading (taken over or dissolved): no cash or debts left, and room for a new one in time.
export function closeCompany(game, rival) {
  rival.cash = 0; rival.bonds = 0; rival.active = false;
  game.rivalGone = game.day;
  game.trackVersion++;
}
// All railroads still trading: [{ owner, name, stock }]
export function companies(game) {
  return [{ owner: YOU, name: game.company, stock: game.stock }, ...game.rivals.filter(rival => rival.active).map(rival => ({ owner: rival.id, name: rival.name, stock: rival.stock }))];
}

export function spend(game, amount, category, owner = YOU) {
  if (owner !== YOU) {
    const rival = rivalOf(game, owner);
    if (!rival || amount > rival.cash) return false;
    rival.cash -= amount;
    return true;
  }
  if (amount > game.cash) return false;
  game.cash -= amount;
  game.ledger[category] += amount;
  return true;
}
