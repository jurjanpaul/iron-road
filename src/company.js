// A company's basics: who is who (your railroad is owner 0, rivals 1…), money spent and booked in its ledger, and
// the news.
import { YOU } from './world.js';
import { sayDate } from './lang/index.js';
import { newsItem, gameOver } from './titles.js';

export function newLedger() {
  return { revenue: 0, other: 0, track: 0, stations: 0, trains: 0, trainMaint: 0, trackMaint: 0, stationMaint: 0, interest: 0 }; // (other: priority shipments)
}

export const fmtDate = game => sayDate(game.date);
// the month it is, to keep (sayDate says it)
export const thisMonth = game => ({ month: game.date.month, year: game.date.year });
// News: the name of its text (src/lang, news) and its facts (titles, amounts, as src/titles.js has them), so that it reads
// in any language. `extra`: { urgent: true } for news that asks something of you now (shown at once, over any dialog, the game
// waiting), with `show` where to look: { station } or { stocks: true }; { loco } for a new engine's advertisement;
// { front: true } for news of a kind that is otherwise brief (a town growing, a shipment's end) on the front page;
// { year } for an annual report.
export function tell(game, text, facts = {}, kind = 'news', extra = {}) {
  game.news.push(newsItem({ id: ++game.newsSeq, date: thisMonth(game), text, facts, kind, ...extra }));
}
// (news in finished words, for the tests)
export function announce(game, headline, body = '', kind = 'news', extra = {}) {
  game.news.push({ id: ++game.newsSeq, date: thisMonth(game), headline, body, kind, ...extra });
}

// The game over for you (once: a game already over stays over as it ended): why (src/lang, news.over), and the news on
// the front page.
export function endGame(game, why, facts = {}) {
  if (game.over) return;
  game.over = gameOver({ text: `over.${why}`, facts });
  tell(game, `over.${why}`, facts, 'over');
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
// an amount in this game's currency, as a fact
export const inMoney = (game, amount) => ({ money: Math.round(amount), currency: game.scenario?.currency ?? '$' });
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
