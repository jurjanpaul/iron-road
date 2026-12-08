// The stock market, as in the original: railroads buy and sell stock with their own cash.
// A railroad may hold its own stock (treasury stock) and other railroads' stock.
// Holders are railroad ids as keys: '0' is yours, '1', '2'... are the rivals.
import { rivalOf, stationsOf, announce, openStations, stockOf, companyName, companies, cashOf, addCash } from './company.js';
import { BLOCK, BROKER_FEE } from './rules.js';
import { fundamentalValue, liquidationValue } from './valuation.js';
import { nextRandom } from './rng.js';
import { climate } from './climate.js';
import { YOU } from './world.js';

export { BLOCK, BROKER_FEE }; // (the market's rules: rules.js)
export const buyCost = s => Math.round(BLOCK * s.price * (1 + BROKER_FEE));
export const sellProceeds = s => Math.round(BLOCK * s.price * (1 - BROKER_FEE));
export const newStock = () => ({ shares: 100000, price: 5, holders: {}, months: [] });

export const floatOf = s => s.shares - Object.values(s.holders).reduce((a, b) => a + b, 0);
// whether you control that railroad by a majority of its stock
export const controlledBy = (g, owner) => owner !== YOU && !!rivalOf(g, owner)?.active && controller(rivalOf(g, owner).stock) === String(YOU);
export const controller = s => Object.entries(s.holders).find(([, n]) => n > s.shares / 2)?.[0] ?? null;


// At least a tenth of a railroad's shares stays outside its treasury: a railroad cannot own (nearly) all of itself.
export const TREASURY_MAX = 0.9;
export const treasuryRoom = (s, owner, more) => (s.holders[owner] ?? 0) + more <= s.shares * TREASURY_MAX;
const TREASURY_FULL = 'At least 10% of a railroad’s shares must stay outside its treasury';

// `buyer` railroad buys a block of `target` railroad's stock (its own: treasury stock).
export function buyShares(g, buyer, target) {
  const s = stockOf(g, target);
  const cost = buyCost(s);
  if (floatOf(s) < BLOCK) return { ok: false, error: 'There are no shares for sale' };
  if (+buyer === +target && !treasuryRoom(s, buyer, BLOCK)) return { ok: false, error: TREASURY_FULL };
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

// A tender offer, as in the original: once the public holds none of a railroad's stock, the rest
// can only be bought by tendering for all of one holder's shares at twice the market price.
export const tenderCost = (s, holder) => Math.round((s.holders[holder] ?? 0) * s.price * 2);

export function tender(g, buyer, target, holder) {
  const s = stockOf(g, target);
  if (!s) return { ok: false, error: 'No such railroad' };
  if (+holder === +buyer || !(s.holders[holder] > 0)) return { ok: false, error: 'Nothing to tender for' };
  if (floatOf(s) >= BLOCK) return { ok: false, error: 'There are still shares for sale to the public' };
  if (+buyer === +target && !treasuryRoom(s, buyer, s.holders[holder])) return { ok: false, error: TREASURY_FULL };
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


export function monthlyMarket(g) {
  const s = g.stock;
  s.months.push(g.revenueTotal - (s.lastRevenue ?? 0));
  s.lastRevenue = g.revenueTotal;
  if (s.months.length > 12) s.months.shift();
  const month = g.date.year * 12 + g.date.month;
  for (const c of companies(g)) {
    c.stock.prev = c.stock.price; // last month's price, to show the trend
    c.stock.price = nextPrice(c.stock.price, fundamentalValue(g, c.owner), nextRandom(g));
    c.stock.peak = Math.max(c.stock.peak ?? 0, c.stock.price); // the year's highest, for a split at its end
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

// Stock splits, as in the original: a railroad whose share price reached SPLIT_AT in the year splits its stock two for
// one at the year's end: twice the shares, every holder's too, each at half the price. What the railroad is worth is
// unchanged; the chart's history and the stockholders' year-end prices are halved with it, so the split is no fall.
export const SPLIT_AT = 100;
const HALF = Math.round(Math.log(2) * 200); // (a halving, in the chart history's half-percent steps of the log price)
export function splitStocks(g) {
  for (const c of companies(g)) {
    const s = c.stock, split = (s.peak ?? 0) >= SPLIT_AT;
    s.peak = 0;
    if (!split) continue;
    s.shares *= 2;
    for (const k of Object.keys(s.holders)) s.holders[k] *= 2;
    s.price /= 2;
    if (s.prev != null) s.prev /= 2;
    if (s.hist) { if (s.hist.steps.length) s.hist.steps[0] -= HALF; s.hist.at -= HALF; }
    if (c.owner === YOU && g.board) g.board.prices = g.board.prices.map(p => p / 2);
    announce(g, `${c.name} stock splits two for one`,
      `Its share price having passed ${SPLIT_AT} this year, each share is now two: ${s.shares.toLocaleString('en-US')} shares at half the price. Every holding is doubled; nothing is lost or gained.`, c.owner === YOU ? 'split' : 'stock'); // (yours on the front page)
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
    // (your own stock, into your treasury: no further than its limit; the rest goes back to the public)
    const room = c.owner === YOU ? Math.max(0, c.stock.shares * TREASURY_MAX - (c.stock.holders[0] ?? 0)) : n;
    c.stock.holders[0] = (c.stock.holders[0] ?? 0) + Math.min(n, room);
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
