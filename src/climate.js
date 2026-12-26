// The economic climate, as in the original. Five states, worst to best; the economy drifts towards
// better times step by step, but a boom always ends in a panic. It changes how much cargo there is,
// what track costs to build, what bonds cost, and how the market values railroads.
import { nextRandom } from './rng.js';

export const CLIMATES = {
  panic: { name: 'Panic', supply: 0.6, build: 0.67, bond: 0.06, shares: 0.7, months: 18, },
  recession: { name: 'Recession', supply: 0.8, build: 0.83, bond: 0.05, shares: 0.85, months: 30, },
  normal: { name: 'Normal', supply: 1, build: 1, bond: 0.04, shares: 1, months: 36, },
  prosperity: { name: 'Prosperity', supply: 1.15, build: 1.17, bond: 0.03, shares: 1.1, months: 30, },
  boom: { name: 'Boom', supply: 1.3, build: 1.33, bond: 0.02, shares: 1.25, months: 18, },
};

// The original's paths between climates; when a change comes, the odds of each way.
export const NEXT_CLIMATE = {
  panic: ['recession'], recession: ['panic', 'normal'], normal: ['recession', 'prosperity'],
  prosperity: ['boom', 'recession'], boom: ['panic'],
};
const ODDS = { recession: [0.3, 0.7], normal: [0.4, 0.6], prosperity: [0.55, 0.45] };

const MIN_MONTHS = 6; // no climate lasts less than half a year
export const newEconomy = () => ({ state: 'normal', months: 0 });
export const climate = game => CLIMATES[game.economy.state];

// Once a month: after its first six months, a climate of average length m changes with odds 1/(m − 5),
// which keeps m its average length.
export function climateMonthly(game) {
  const now = game.economy.state;
  game.economy.months += 1;
  if (game.economy.months <= MIN_MONTHS) return;
  if (nextRandom(game) >= 1 / (CLIMATES[now].months - MIN_MONTHS + 1)) return;
  const ways = NEXT_CLIMATE[now], odds = ODDS[now] ?? [1];
  const roll = nextRandom(game);
  let k = 0, acc = odds[0];
  while (roll >= acc && k < ways.length - 1) acc += odds[++k];
  game.economy.state = ways[k];
  game.economy.months = 0;
  return true;
}
