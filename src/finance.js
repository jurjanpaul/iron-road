// The books: yearly costs, bonds and bankruptcy. (What a railroad is worth: valuation.js.)
import { climate } from './climate.js';
import { stationsOf, announce } from './company.js';
import { trackSegments } from './construction.js';
import { TRACK_UPKEEP, BOND_SIZE } from './rules.js';
import { stationUpkeep } from './stations.js';
import { trainMaintenance } from './trains.js';
import { YOU } from './world.js';

// What the railway costs to run for a year: trains, track and stations, and bond interest.
export function annualCosts(game) {
  const trainMaint = game.trains.reduce((sum, train) => sum + trainMaintenance(game, train), 0);
  const trackMaint = trackSegments(game.world) * TRACK_UPKEEP;
  const stationMaint = stationsOf(game, YOU).reduce((sum, station) => sum + stationUpkeep(station), 0);
  const interest = Math.round(game.bondList.reduce((sum, bond) => sum + bond.amount * bond.rate, 0));
  return { trainMaint, trackMaint, stationMaint, interest, upkeep: trainMaint + trackMaint + stationMaint };
}

// As in the original: the climate's rate (2% in a boom to 6% in a panic), plus 1% for each bond outstanding,
// plus 1% for each bankruptcy declared. Once the next bond would cost 9%, none can be sold.
export const BOND_RATE_LIMIT = 0.09;
export const nextBondRate = game => Math.round((climate(game).bond + 0.01 * game.bondList.length + 0.01 * (game.bankruptcies ?? 0)) * 1000) / 1000;
export const canIssueBond = game => nextBondRate(game) < BOND_RATE_LIMIT - 1e-9;

export function issueBond(game) {
  if (!canIssueBond(game)) return { ok: false, error: `The bankers will lend no more: a new bond would cost ${Math.round(nextBondRate(game) * 100)}%` };
  const bond = { amount: BOND_SIZE, rate: nextBondRate(game), issued: game.date.year };
  game.bondList.push(bond);
  game.cash += BOND_SIZE;
  return { ok: true, bond };
}

export function repayBond(game) {
  if (!game.bondList.length) return { ok: false, error: 'No bonds outstanding' };
  if (game.cash < BOND_SIZE) return { ok: false, error: 'Not enough cash to repay a bond' };
  const dearest = game.bondList.reduce((dearest, bond) => (bond.rate > dearest.rate ? bond : dearest));
  game.bondList.splice(game.bondList.indexOf(dearest), 1);
  game.cash -= dearest.amount;
  return { ok: true, bond: dearest };
}

// Declaring bankruptcy, as in the original: the cash repays what bonds it can (the dearest first), half of the rest
// are cancelled (rounded down; the dearest), the railroad's own stock and that held by other railroads is cancelled,
// leaving the public 100,000 shares. Until the cash is positive and every bond repaid, no new track.
export const RESTARTED_SHARES = 100000;
// What a bankruptcy would do to the bonds, shown before it is declared: { repaid, cancelled, left }.
export function bankruptcyPlan(game) {
  const dearestFirst = [...game.bondList].sort((a, b) => b.rate - a.rate);
  let cash = game.cash, k = 0;
  while (k < dearestFirst.length && cash >= dearestFirst[k].amount) cash -= dearestFirst[k++].amount;
  const rest = dearestFirst.slice(k), cut = Math.floor(rest.length / 2);
  return { repaid: dearestFirst.slice(0, k), cancelled: rest.slice(0, cut), left: game.bondList.filter(bond => rest.slice(cut).includes(bond)) };
}

export function declareBankruptcy(game) {
  const { repaid, cancelled, left } = bankruptcyPlan(game);
  game.cash -= repaid.reduce((sum, bond) => sum + bond.amount, 0);
  game.bondList = left;
  game.stock.holders = {};
  game.stock.shares = RESTARTED_SHARES;
  game.bankruptcies = (game.bankruptcies ?? 0) + 1;
  announce(game, `${game.company} declares bankruptcy`, `The court cancels ${cancelled.length ? `half its bonds` : 'none of its bonds'} and its stock starts afresh. Until its debts are paid it may lay no new track, and new bonds will cost it more.`, 'bankruptcy');
  return { ok: true, cancelled: cancelled.length };
}
export const trackBanned = game => (game.bankruptcies ?? 0) > 0 && (game.cash <= 0 || game.bondList.length > 0);
