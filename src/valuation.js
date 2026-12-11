// What a railroad is worth: its book value (what it owns at cost, less what it owes, with the stock it holds in other
// railroads at what selling it would fetch), and what its shares are worth (book value plus four years' profit, in
// the market's mood), which the share price heads for.
import { BLOCK, BROKER_FEE } from './rules.js';
import { rivalOf, openStations, companies, stockOf } from './company.js';
import { annualCosts } from './finance.js';
import { trackBookValue } from './track.js';
import { trainBookValue } from './trains.js';
import { climate } from './climate.js';
import { YOU } from './world.js';

export function bookValue(game, owner = YOU) {
  const rival = owner === YOU ? null : rivalOf(game, owner);
  const money = rival ? rival.cash - rival.bonds : game.cash - game.bonds;
  const stations = openStations(game).reduce((sum, station) => sum + (station.owner === owner ? station.cost ?? 0 : 0), 0);
  const trains = owner === YOU ? game.trains.reduce((sum, train) => sum + trainBookValue(train), 0) : 0; // rivals' trains are not modelled
  return money + stations + trains + trackBookValue(game.world, owner) + holdingsValue(game, owner);
}

// What `shares` of a stock would fetch if sold now, block by block: each sale pays 10% below
// the quote and pushes the price down, so it is less than shares × price (as in the original's books).
export function liquidationValue(stock, shares) {
  let price = stock.price, total = 0;
  for (let n = shares; n >= BLOCK; n -= BLOCK) { total += Math.round(BLOCK * price * (1 - BROKER_FEE)); price = Math.max(0.5, price * 0.96); }
  return total;
}

// What a railroad's holdings of other railroads' stock would fetch (its own treasury stock is no asset).
export const holdingsValue = (game, owner) =>
  companies(game).reduce((sum, company) => sum + (company.owner !== owner ? liquidationValue(company.stock, company.stock.holders[owner] ?? 0) : 0), 0);

// What a share is worth: the railroad's book value plus four years of profit.
export function fundamentalValue(game, owner) {
  const stock = stockOf(game, owner);
  const months = stock.months.reduce((a, b) => a + b, 0);
  let profit = months;
  if (owner === YOU) {
    const { upkeep, interest } = annualCosts(game);
    profit -= (upkeep + interest) * Math.min(1, stock.months.length / 12);
  }
  // and the market's mood: it pays more in good times, less in bad
  return (Math.max(0, bookValue(game, owner) + 4 * profit) * climate(game).shares) / stock.shares;
}
