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

export function bookValue(g, owner = YOU) {
  const r = owner === YOU ? null : rivalOf(g, owner);
  const money = r ? r.cash - r.bonds : g.cash - g.bonds;
  const stations = openStations(g).reduce((n, s) => n + (s.owner === owner ? s.cost ?? 0 : 0), 0);
  const trains = owner === YOU ? g.trains.reduce((n, t) => n + trainBookValue(t), 0) : 0; // rivals' trains are not modelled
  return money + stations + trains + trackBookValue(g.world, owner) + holdingsValue(g, owner);
}

// What `shares` of a stock would fetch if sold now, block by block: each sale pays 10% below
// the quote and pushes the price down, so it is less than shares × price (as in the original's books).
export function liquidationValue(s, shares) {
  let p = s.price, total = 0;
  for (let n = shares; n >= BLOCK; n -= BLOCK) { total += Math.round(BLOCK * p * (1 - BROKER_FEE)); p = Math.max(0.5, p * 0.96); }
  return total;
}

// What a railroad's holdings of other railroads' stock would fetch (its own treasury stock is no asset).
export const holdingsValue = (g, owner) =>
  companies(g).reduce((n, c) => n + (c.owner !== owner ? liquidationValue(c.stock, c.stock.holders[owner] ?? 0) : 0), 0);

// What a share is worth: the railroad's book value plus four years of profit.
export function fundamentalValue(g, owner) {
  const s = stockOf(g, owner);
  const months = s.months.reduce((a, b) => a + b, 0);
  let profit = months;
  if (owner === YOU) {
    const { upkeep, interest } = annualCosts(g);
    profit -= (upkeep + interest) * Math.min(1, s.months.length / 12);
  }
  // and the market's mood: it pays more in good times, less in bad
  return (Math.max(0, bookValue(g, owner) + 4 * profit) * climate(g).shares) / s.shares;
}
