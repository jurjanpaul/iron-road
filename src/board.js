// The stockholders, as in the original: they are happy only while the share price is higher than last year and
// their return, averaged over the last five years, is good. Each year's end (from the third) they judge the president:
// the price up and a good five years calms them by a step; up but still recovering from worse leaves them as they are;
// the price down angers them by a step, and once angry, another year down and they throw him out. Not while the
// railroad itself holds half its own stock (the treasury's votes keep him in office).
// A year counts as down only when the price fell by a tenth or more: less is the market's ups and downs (the economic
// climate alone moves prices that much), and no reason to be rid of a president whose railroad makes money.
import { tell, endGame } from './company.js';
import { YOU } from './world.js';

export const ANGRY = 3; // moods: 0, pleased; 1, uneasy; 2, unhappy; 3, angry (their names: src/lang, moods)
export const JUDGED_FROM = 3; // the first judgement at the end of the third year: two years to get going
const YEARS = 5;
const BAD_YEAR = 0.1; // the share of the price lost in a year that makes it a bad one

export const newBoard = () => ({ mood: 0, prices: [] });
export const safeFromBoard = game => (game.stock.holders[YOU] ?? 0) * 2 >= game.stock.shares;

// The average yearly return on the stock over the last five years (from the year-end prices).
function averageReturn(prices) {
  const last = prices.slice(-(YEARS + 1));
  const returns = last.slice(1).map((price, i) => price / last[i] - 1);
  return returns.length ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
}

export function judgeStockholders(game) {
  const board = (game.board ??= newBoard());
  board.prices.push(game.stock.price);
  if (board.prices.length > YEARS + 1) board.prices.shift();
  if (board.prices.length < JUDGED_FROM || game.over) return;
  // a year with the price up and a good five years calms them; up, but still recovering from worse: no change
  // (a slip of less than a tenth: as a year up)
  if (board.prices.at(-1) > board.prices.at(-2) * (1 - BAD_YEAR)) { if (averageReturn(board.prices) > 0) board.mood = Math.max(0, board.mood - 1); return; }
  if (board.mood < ANGRY) {
    board.mood++;
    if (board.mood === ANGRY) tell(game, 'stockholdersAngry', { company: game.company }, 'board');
    return;
  }
  if (safeFromBoard(game)) return; // angry, but outvoted
  endGame(game, 'thrownOut', { company: game.company });
}
