// The stock market, as in the original: railroads buy and sell stock with their own cash.
// A railroad may hold its own stock (treasury stock) and other railroads' stock.
// Holders are railroad ids as keys: '0' is yours, '1', '2'... are the rivals.
import { rivalOf, stationsOf, announce, openStations } from './company.js';
import { annualCosts, bookValue } from './finance.js';
import { nextRandom } from './rng.js';
import { climate } from './climate.js';
import { YOU } from './world.js';

export const BLOCK = 10000; // stock is traded in blocks
// As in the original, the broker buys 10% above the quoted price and sells 10% below it.
export const BROKER_FEE = 0.1;
export const buyCost = s => Math.round(BLOCK * s.price * (1 + BROKER_FEE));
export const sellProceeds = s => Math.round(BLOCK * s.price * (1 - BROKER_FEE));
export const newStock = () => ({ shares: 100000, price: 5, holders: {}, months: [] });

export const stockOf = (g, owner) => (owner === YOU ? g.stock : rivalOf(g, owner)?.stock);
export const floatOf = s => s.shares - Object.values(s.holders).reduce((a, b) => a + b, 0);
// whether you control that railroad by a majority of its stock
export const controlledBy = (g, owner) => owner !== YOU && !!rivalOf(g, owner)?.active && controller(rivalOf(g, owner).stock) === String(YOU);
export const controller = s => Object.entries(s.holders).find(([, n]) => n > s.shares / 2)?.[0] ?? null;
export const companyName = (g, owner) => (+owner === YOU ? g.company : rivalOf(g, +owner)?.name);

// All railroads still trading: [{ owner, name, stock }]
export function companies(g) {
  return [{ owner: 0, name: g.company, stock: g.stock }, ...g.rivals.filter(r => r.active).map(r => ({ owner: r.id, name: r.name, stock: r.stock }))];
}

export const cashOf = (g, owner) => (owner === YOU ? g.cash : rivalOf(g, owner).cash);
function addCash(g, owner, amount) {
  if (owner === YOU) g.cash += amount; else rivalOf(g, owner).cash += amount;
}

// `buyer` railroad buys a block of `target` railroad's stock (its own: treasury stock).
export function buyShares(g, buyer, target) {
  const s = stockOf(g, target);
  const cost = buyCost(s);
  if (floatOf(s) < BLOCK) return { ok: false, error: 'There are no shares for sale' };
  if (cashOf(g, buyer) < cost) return { ok: false, error: 'Not enough cash' };
  addCash(g, buyer, -cost);
  s.holders[buyer] = (s.holders[buyer] ?? 0) + BLOCK;
  s.price *= 1.04;
  return { ok: true, cost };
}

export function sellShares(g, seller, target) {
  const s = stockOf(g, target);
  if ((s.holders[seller] ?? 0) < BLOCK) return { ok: false, error: 'You do not hold enough shares' };
  const proceeds = sellProceeds(s);
  addCash(g, seller, proceeds);
  s.holders[seller] -= BLOCK;
  if (!s.holders[seller]) delete s.holders[seller];
  s.price = Math.max(0.5, s.price * 0.96);
  return { ok: true, proceeds };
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

// A tender offer, as in the original: once the public holds none of a railroad's stock, the rest
// can only be bought by tendering for all of one holder's shares at twice the market price.
export const tenderCost = (s, holder) => Math.round((s.holders[holder] ?? 0) * s.price * 2);

export function tender(g, buyer, target, holder) {
  const s = stockOf(g, target);
  if (!s) return { ok: false, error: 'No such railroad' };
  if (+holder === +buyer || !(s.holders[holder] > 0)) return { ok: false, error: 'Nothing to tender for' };
  if (floatOf(s) >= BLOCK) return { ok: false, error: 'There are still shares for sale to the public' };
  const cost = tenderCost(s, holder);
  if (cashOf(g, buyer) < cost) return { ok: false, error: 'Not enough cash' };
  addCash(g, buyer, -cost);
  addCash(g, +holder, cost);
  s.holders[buyer] = (s.holders[buyer] ?? 0) + s.holders[holder];
  delete s.holders[holder];
  return { ok: true, cost };
}

// Prices drift a fifth of the way to what the railroad is worth each month, with a little market noise.
export const nextPrice = (price, fundamental, noise) =>
  Math.max(0.5, price + (fundamental - price) * 0.2) * (1 + (noise - 0.5) * 0.06);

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

export function monthlyMarket(g) {
  const s = g.stock;
  s.months.push(g.revenueTotal - (s.lastRevenue ?? 0));
  s.lastRevenue = g.revenueTotal;
  if (s.months.length > 12) s.months.shift();
  const month = g.date.year * 12 + g.date.month;
  for (const c of companies(g)) {
    c.stock.prev = c.stock.price; // last month's price, to show the trend
    c.stock.price = nextPrice(c.stock.price, fundamentalValue(g, c.owner), nextRandom(g));
    // the price history for the share-value chart, kept compact for saves: each month's change in
    // half-percent steps of the log price (small, repetitive numbers that compress very well)
    const h = (c.stock.hist ??= { from: month, steps: [], at: 0 });
    const q = Math.round(Math.log(c.stock.price) * 200);
    h.steps.push(q - h.at);
    h.at = q;
  }
  warnOfRaiders(g);
  const boss = controller(g.stock);
  if (boss && boss !== '0' && !g.over) {
    g.over = { reason: `${companyName(g, boss)} has bought a majority of ${g.company}'s stock and taken it over.`, short: `Taken over by ${companyName(g, boss)}` };
    announce(g, `${g.company} taken over!`, g.over.reason, 'over');
  }
}

// A rival buying into your railroad is news: at a quarter of your shares, and more urgently at 40%. Sold down below a
// quarter, it will be news again next time. (g.stock.warned: holder -> 1 or 2, the warnings given.)
export const WARN_AT = [0.25, 0.4];
function warnOfRaiders(g) {
  const s = g.stock, warned = (s.warned ??= {});
  for (const [who, n] of Object.entries(s.holders)) {
    if (who === String(YOU)) continue;
    const level = WARN_AT.filter(f => n >= s.shares * f).length;
    if (level > (warned[who] ?? 0)) {
      const name = companyName(g, who), pct = Math.round((n / s.shares) * 100);
      if (level === 1) announce(g, `${name} buys into ${g.company}`, `It now holds ${pct}% of your shares. With more than half it would take your railroad over, and you would no longer be its president: the game would be over. Buying back your own stock keeps it out of their hands.`, 'threat', { urgent: true, show: { stocks: true } });
      else announce(g, 'Takeover threat!', `${name} holds ${pct}% of ${g.company}'s shares. A little more and it takes your railroad over, and with it your presidency. Buy back your own stock now.`, 'threat', { urgent: true, show: { stocks: true } });
    }
    warned[who] = level ? Math.max(level, warned[who] ?? 0) : 0;
  }
  for (const who of Object.keys(warned)) if (!s.holders[who]) warned[who] = 0;
}
// a rival holding a quarter or more of your shares (the Finances button is marked), unless you hold half yourself: then
// no one else can get more than half
export const threatened = g => (g.stock.holders[YOU] ?? 0) < g.stock.shares / 2
  && Object.entries(g.stock.holders).some(([who, n]) => who !== String(YOU) && n >= g.stock.shares * WARN_AT[0]);

// What taking over a railroad brings: shown before the player confirms.
export function takeoverSummary(g, owner) {
  const r = rivalOf(g, owner);
  const holdings = companies(g).filter(c => c.owner !== owner && (c.stock.holders[owner] ?? 0) > 0)
    .map(c => ({ owner: c.owner, name: c.name, shares: c.stock.holders[owner] }));
  return {
    name: r.name,
    cash: r.cash,
    bonds: r.bonds,
    stations: stationsOf(g, owner).length,
    track: g.world.trackOwner.reduce((n, o) => n + (o === owner), 0),
    holdings,
    // your own stock it holds would become treasury stock: no asset
    holdingsValue: companies(g).reduce((n, c) => n + (c.owner !== owner && c.owner !== YOU ? liquidationValue(c.stock, c.stock.holders[owner] ?? 0) : 0), 0),
  };
}

// With a majority of a rival you take it over: its track, stations, cash and debts become yours.
export function takeOver(g, owner) {
  const r = rivalOf(g, owner);
  if (!r?.active) return { ok: false, error: 'No such railroad' };
  if (controller(r.stock) !== String(YOU)) return { ok: false, error: `You need a majority of ${r.name}'s stock` };
  const { world } = g;
  for (let i = 0; i < world.trackOwner.length; i++) if (world.trackOwner[i] === owner) world.trackOwner[i] = 0;
  for (const st of openStations(g)) if (st.owner === owner) { st.owner = YOU; st.visited = true; } // no first-train news for these
  g.cash += r.cash;
  if (r.bonds > 0) g.bondList.push({ amount: r.bonds, rate: 0.06, issued: g.date.year });
  // the stock it held in other railroads passes to you
  for (const c of companies(g)) {
    const n = c.stock.holders[owner];
    if (!n || c.owner === owner) continue;
    delete c.stock.holders[owner];
    c.stock.holders[0] = (c.stock.holders[0] ?? 0) + n;
  }
  r.cash = 0; r.bonds = 0; r.active = false;
  g.rivalGone = g.day; // (a new rival may be chartered in time)
  // its rate wars with you end (each with the news); those with other railroads are now yours to win or lose
  const ended = g.rateWars.filter(w => w.owners.includes(0) && w.owners.includes(owner));
  g.rateWars = g.rateWars.filter(w => !ended.includes(w));
  for (const w of g.rateWars) w.owners = w.owners.map(o => (o === owner ? YOU : o));
  g.trackVersion++;
  announce(g, `${g.company} takes over ${r.name}!`, `${r.president.name} hands over the keys to the railroad.`, 'takeover');
  for (const w of ended) announce(g, `The rate war in ${g.world.cities[w.city].name} is over`, `${g.stations[w.stations[1]].name} is ${g.company}’s, with all of ${r.name}.`, 'ratewar');
  return { ok: true };
}

// Each railroad's total share value (price × shares) month by month, for the chart:
// [{ owner, name, from (year × 12 + month of the first value), values: [$...] }]
export function marketHistory(g) {
  const all = [{ owner: 0, name: g.company, stock: g.stock }, ...g.rivals.map(r => ({ owner: r.id, name: r.name, stock: r.stock }))];
  return all.filter(c => c.stock.hist?.steps.length).map(c => {
    let q = 0;
    return { owner: c.owner, name: c.name, from: c.stock.hist.from, values: c.stock.hist.steps.map(d => Math.exp((q += d) / 200) * c.stock.shares) };
  });
}
