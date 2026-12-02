// The stockholders, as in the original: they are happy only while the share price is higher than last year and
// their return, averaged over the last five years, is good. Each year's end (from the third) they judge the president:
// the price up and a good five years calms them by a step; up but still recovering from worse leaves them as they are;
// the price down angers them by a step, and once angry, another year down and they throw him out. Not while the
// railroad itself holds half its own stock (the treasury's votes keep him in office).
import { announce } from './company.js';
import { YOU } from './world.js';

export const MOODS = ['Pleased', 'Uneasy', 'Unhappy', 'Angry'];
export const JUDGED_FROM = 3; // the first judgement at the end of the third year: two years to get going
const YEARS = 5;

export const newBoard = () => ({ mood: 0, prices: [] });
export const safeFromBoard = g => (g.stock.holders[YOU] ?? 0) * 2 >= g.stock.shares;

// The average yearly return on the stock over the last five years (from the year-end prices).
export function averageReturn(prices) {
  const last = prices.slice(-(YEARS + 1));
  const returns = last.slice(1).map((p, i) => p / last[i] - 1);
  return returns.length ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
}

export function judgeStockholders(g) {
  const b = (g.board ??= newBoard());
  b.prices.push(g.stock.price);
  if (b.prices.length > YEARS + 1) b.prices.shift();
  if (b.prices.length < JUDGED_FROM || g.over) return;
  // a year with the price up and a good five years calms them; up, but still recovering from worse: no change
  if (b.prices.at(-1) > b.prices.at(-2)) { if (averageReturn(b.prices) > 0) b.mood = Math.max(0, b.mood - 1); return; }
  if (b.mood < MOODS.length - 1) {
    b.mood++;
    if (b.mood === MOODS.length - 1) announce(g, 'Stockholders angry', `Another bad year and they will throw the president of ${g.company} out of office.`, 'board');
    return;
  }
  if (safeFromBoard(g)) return; // angry, but outvoted
  g.over = { reason: `The stockholders of ${g.company}, tired of a falling share price, have thrown you out of office.`, short: 'Thrown out by the stockholders' };
  announce(g, 'President thrown out!', g.over.reason, 'over');
}
