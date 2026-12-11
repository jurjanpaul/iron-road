// The stock market, as in the original: railroads buy and sell stock with their own cash.
// A railroad may hold its own stock (treasury stock) and other railroads' stock.
// Holders are railroad ids as keys: '0' is yours, '1', '2'... are the rivals.
import { rivalOf, announce, stockOf, companyName, companies, cashOf, addCash, endGame } from './company.js';
import { BLOCK, BROKER_FEE } from './rules.js';
import { fundamentalValue } from './valuation.js';
import { nextRandom } from './rng.js';
import { YOU } from './world.js';

export { BLOCK, BROKER_FEE }; // (the market's rules: rules.js)
export const buyCost = stock => Math.round(BLOCK * stock.price * (1 + BROKER_FEE));
export const sellProceeds = stock => Math.round(BLOCK * stock.price * (1 - BROKER_FEE));
export const newStock = () => ({ shares: 100000, price: 5, holders: {}, months: [] });

export const floatOf = stock => stock.shares - Object.values(stock.holders).reduce((a, b) => a + b, 0);
// whether you control that railroad by a majority of its stock
export const controlledBy = (game, owner) => owner !== YOU && !!rivalOf(game, owner)?.active && controller(rivalOf(game, owner).stock) === String(YOU);
export const controller = stock => Object.entries(stock.holders).find(([, shares]) => shares > stock.shares / 2)?.[0] ?? null;


// At least a tenth of a railroad's shares stays outside its treasury: a railroad cannot own (nearly) all of itself.
export const TREASURY_MAX = 0.9;
export const treasurySpace = (stock, owner) => Math.max(0, stock.shares * TREASURY_MAX - (stock.holders[owner] ?? 0)); // shares it may still take in
export const treasuryRoom = (stock, owner, more) => more <= treasurySpace(stock, owner);
const TREASURY_FULL = 'At least 10% of a railroad’s shares must stay outside its treasury';

// `buyer` railroad buys a block of `target` railroad's stock (its own: treasury stock).
export function buyShares(game, buyer, target) {
  const stock = stockOf(game, target);
  const cost = buyCost(stock);
  if (floatOf(stock) < BLOCK) return { ok: false, error: 'There are no shares for sale' };
  if (+buyer === +target && !treasuryRoom(stock, buyer, BLOCK)) return { ok: false, error: TREASURY_FULL };
  if (cashOf(game, buyer) < cost) return { ok: false, error: 'Not enough cash' };
  addCash(game, buyer, -cost);
  stock.holders[buyer] = (stock.holders[buyer] ?? 0) + BLOCK;
  stock.price *= 1.04;
  return { ok: true, cost };
}

export function sellShares(game, seller, target) {
  const stock = stockOf(game, target);
  if ((stock.holders[seller] ?? 0) < BLOCK) return { ok: false, error: 'You do not hold enough shares' };
  const proceeds = sellProceeds(stock);
  addCash(game, seller, proceeds);
  stock.holders[seller] -= BLOCK;
  if (!stock.holders[seller]) delete stock.holders[seller];
  stock.price = Math.max(0.5, stock.price * 0.96);
  return { ok: true, proceeds };
}

// A tender offer, as in the original: once the public holds none of a railroad's stock, the rest
// can only be bought by tendering for all of one holder's shares at twice the market price.
export const tenderCost = (stock, holder) => Math.round((stock.holders[holder] ?? 0) * stock.price * 2);

export function tender(game, buyer, target, holder) {
  const stock = stockOf(game, target);
  if (!stock) return { ok: false, error: 'No such railroad' };
  if (+holder === +buyer || !(stock.holders[holder] > 0)) return { ok: false, error: 'Nothing to tender for' };
  if (floatOf(stock) >= BLOCK) return { ok: false, error: 'There are still shares for sale to the public' };
  if (+buyer === +target && !treasuryRoom(stock, buyer, stock.holders[holder])) return { ok: false, error: TREASURY_FULL };
  const cost = tenderCost(stock, holder);
  if (cashOf(game, buyer) < cost) return { ok: false, error: 'Not enough cash' };
  addCash(game, buyer, -cost);
  addCash(game, +holder, cost);
  stock.holders[buyer] = (stock.holders[buyer] ?? 0) + stock.holders[holder];
  delete stock.holders[holder];
  return { ok: true, cost };
}

// Prices drift a fifth of the way to what the railroad is worth each month, with a little market noise.
export const nextPrice = (price, fundamental, noise) =>
  Math.max(0.5, price + (fundamental - price) * 0.2) * (1 + (noise - 0.5) * 0.06);


export function monthlyMarket(game) {
  const stock = game.stock;
  stock.months.push(game.revenueTotal - (stock.lastRevenue ?? 0));
  stock.lastRevenue = game.revenueTotal;
  if (stock.months.length > 12) stock.months.shift();
  const month = game.date.year * 12 + game.date.month;
  for (const company of companies(game)) {
    company.stock.prev = company.stock.price; // last month's price, to show the trend
    company.stock.price = nextPrice(company.stock.price, fundamentalValue(game, company.owner), nextRandom(game));
    company.stock.peak = Math.max(company.stock.peak ?? 0, company.stock.price); // the year's highest, for a split at its end
    // the price history for the share-value chart, kept compact for saves: each month's change in
    // half-percent steps of the log price (small, repetitive numbers that compress very well)
    const hist = (company.stock.hist ??= { from: month, steps: [], at: 0 });
    const logPrice = Math.round(Math.log(company.stock.price) * 200);
    hist.steps.push(logPrice - hist.at);
    hist.at = logPrice;
  }
  warnOfRaiders(game);
  const boss = controller(game.stock);
  if (boss && boss !== String(YOU)) endGame(game, `${game.company} taken over!`, `${companyName(game, boss)} has bought a majority of ${game.company}'s stock and taken it over.`, `Taken over by ${companyName(game, boss)}`);
}

// Stock splits, as in the original: a railroad whose share price reached SPLIT_AT in the year splits its stock two for
// one at the year's end: twice the shares, every holder's too, each at half the price. What the railroad is worth is
// unchanged; the chart's history and the stockholders' year-end prices are halved with it, so the split is no fall.
export const SPLIT_AT = 100;
const HALF = Math.round(Math.log(2) * 200); // (a halving, in the chart history's half-percent steps of the log price)
export function splitStocks(game) {
  for (const company of companies(game)) {
    const stock = company.stock, split = (stock.peak ?? 0) >= SPLIT_AT;
    stock.peak = 0;
    if (!split) continue;
    stock.shares *= 2;
    for (const holder of Object.keys(stock.holders)) stock.holders[holder] *= 2;
    stock.price /= 2;
    if (stock.prev != null) stock.prev /= 2;
    if (stock.hist) { if (stock.hist.steps.length) stock.hist.steps[0] -= HALF; stock.hist.at -= HALF; }
    if (company.owner === YOU && game.board) game.board.prices = game.board.prices.map(price => price / 2);
    announce(game, `${company.name} stock splits two for one`,
      `Its share price having passed ${SPLIT_AT} this year, each share is now two: ${stock.shares.toLocaleString('en-US')} shares at half the price. Every holding is doubled; nothing is lost or gained.`, company.owner === YOU ? 'split' : 'stock'); // (yours on the front page)
  }
}

// A rival buying into your railroad is news: at a quarter of your shares, and more urgently at 40%. Sold down below a
// quarter, it will be news again next time. (game.stock.warned: holder -> 1 or 2, the warnings given.)
export const WARN_AT = [0.25, 0.4];
function warnOfRaiders(game) {
  const stock = game.stock, warned = (stock.warned ??= {});
  for (const [who, shares] of Object.entries(stock.holders)) {
    if (who === String(YOU)) continue;
    const level = WARN_AT.filter(frac => shares >= stock.shares * frac).length;
    if (level > (warned[who] ?? 0)) {
      const name = companyName(game, who), pct = Math.round((shares / stock.shares) * 100);
      if (level === 1) announce(game, `${name} buys into ${game.company}`, `It now holds ${pct}% of your shares. With more than half it would take your railroad over, and you would no longer be its president: the game would be over. Buying back your own stock keeps it out of their hands.`, 'threat', { urgent: true, show: { stocks: true } });
      else announce(game, 'Takeover threat!', `${name} holds ${pct}% of ${game.company}'s shares. A little more and it takes your railroad over, and with it your presidency. Buy back your own stock now.`, 'threat', { urgent: true, show: { stocks: true } });
    }
    warned[who] = level ? Math.max(level, warned[who] ?? 0) : 0;
  }
  for (const who of Object.keys(warned)) if (!stock.holders[who]) warned[who] = 0;
}
// a rival holding a quarter or more of your shares (the Finances button is marked), unless you hold half yourself: then
// no one else can get more than half
export const threatened = game => (game.stock.holders[YOU] ?? 0) < game.stock.shares / 2
  && Object.entries(game.stock.holders).some(([who, shares]) => who !== String(YOU) && shares >= game.stock.shares * WARN_AT[0]);

// Each railroad's total share value (price × shares) month by month, for the chart:
// [{ owner, name, from (year × 12 + month of the first value), values: [$...] }]
export function marketHistory(game) {
  const all = [{ owner: 0, name: game.company, stock: game.stock }, ...game.rivals.map(rival => ({ owner: rival.id, name: rival.name, stock: rival.stock }))];
  return all.filter(company => company.stock.hist?.steps.length).map(company => {
    let logPrice = 0;
    return { owner: company.owner, name: company.name, from: company.stock.hist.from, values: company.stock.hist.steps.map(step => Math.exp((logPrice += step) / 200) * company.stock.shares) };
  });
}
