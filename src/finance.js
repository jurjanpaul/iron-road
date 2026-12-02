// The books: yearly costs, book value (with write-offs), and bonds.
import { climate } from './climate.js';
import { holdingsValue } from './stocks.js';
import { trackBookValue } from './track.js';
import { rivalOf, stationsOf, announce, openStations } from './company.js';
import { trackSegments } from './construction.js';
import { TRACK_UPKEEP, BOND_SIZE } from './rules.js';
import { stationUpkeep } from './stations.js';
import { trainMaintenance, trainBookValue } from './trains.js';
import { YOU } from './world.js';

// What the railway costs to run for a year: trains, track and stations, and bond interest.
export function annualCosts(g) {
  const trainMaint = g.trains.reduce((n, t) => n + trainMaintenance(g, t), 0);
  const trackMaint = trackSegments(g.world) * TRACK_UPKEEP;
  const stationMaint = stationsOf(g, YOU).reduce((n, s) => n + stationUpkeep(s), 0);
  const interest = Math.round(g.bondList.reduce((t, b) => t + b.amount * b.rate, 0));
  return { trainMaint, trackMaint, stationMaint, interest, upkeep: trainMaint + trackMaint + stationMaint };
}

export function bookValue(g, owner = YOU) {
  const r = owner === YOU ? null : rivalOf(g, owner);
  const money = r ? r.cash - r.bonds : g.cash - g.bonds;
  const stations = openStations(g).reduce((n, s) => n + (s.owner === owner ? s.cost ?? 0 : 0), 0);
  const trains = owner === YOU ? g.trains.reduce((n, t) => n + trainBookValue(t), 0) : 0; // rivals' trains are not modelled
  return money + stations + trains + trackBookValue(g.world, owner) + holdingsValue(g, owner);
}

// As in the original: the climate's rate (2% in a boom to 6% in a panic), plus 1% for each bond outstanding,
// plus 1% for each bankruptcy declared. Once the next bond would cost 9%, none can be sold.
export const BOND_RATE_LIMIT = 0.09;
export const nextBondRate = g => Math.round((climate(g).bond + 0.01 * g.bondList.length + 0.01 * (g.bankruptcies ?? 0)) * 1000) / 1000;
export const canIssueBond = g => nextBondRate(g) < BOND_RATE_LIMIT - 1e-9;

export function issueBond(g) {
  if (!canIssueBond(g)) return { ok: false, error: `The bankers will lend no more: a new bond would cost ${Math.round(nextBondRate(g) * 100)}%` };
  const bond = { amount: BOND_SIZE, rate: nextBondRate(g), issued: g.date.year };
  g.bondList.push(bond);
  g.cash += BOND_SIZE;
  return { ok: true, bond };
}

export function repayBond(g) {
  if (!g.bondList.length) return { ok: false, error: 'No bonds outstanding' };
  if (g.cash < BOND_SIZE) return { ok: false, error: 'Not enough cash to repay a bond' };
  const dearest = g.bondList.reduce((a, b) => (b.rate > a.rate ? b : a));
  g.bondList.splice(g.bondList.indexOf(dearest), 1);
  g.cash -= dearest.amount;
  return { ok: true, bond: dearest };
}

// Declaring bankruptcy, as in the original: the cash repays what bonds it can (the dearest first), half of the rest
// are cancelled (rounded down; the dearest), the railroad's own stock and that held by other railroads is cancelled,
// leaving the public 100,000 shares. Until the cash is positive and every bond repaid, no new track.
export const RESTARTED_SHARES = 100000;
// What a bankruptcy would do to the bonds, shown before it is declared: { repaid, cancelled, left }.
export function bankruptcyPlan(g) {
  const dearestFirst = [...g.bondList].sort((a, b) => b.rate - a.rate);
  let cash = g.cash, k = 0;
  while (k < dearestFirst.length && cash >= dearestFirst[k].amount) cash -= dearestFirst[k++].amount;
  const rest = dearestFirst.slice(k), cut = Math.floor(rest.length / 2);
  return { repaid: dearestFirst.slice(0, k), cancelled: rest.slice(0, cut), left: g.bondList.filter(b => rest.slice(cut).includes(b)) };
}

export function declareBankruptcy(g) {
  const { repaid, cancelled, left } = bankruptcyPlan(g);
  g.cash -= repaid.reduce((n, b) => n + b.amount, 0);
  g.bondList = left;
  g.stock.holders = {};
  g.stock.shares = RESTARTED_SHARES;
  g.bankruptcies = (g.bankruptcies ?? 0) + 1;
  announce(g, `${g.company} declares bankruptcy`, `The court cancels ${cancelled.length ? `half its bonds` : 'none of its bonds'} and its stock starts afresh. Until its debts are paid it may lay no new track, and new bonds will cost it more.`, 'bankruptcy');
  return { ok: true, cancelled: cancelled.length };
}
export const trackBanned = g => (g.bankruptcies ?? 0) > 0 && (g.cash <= 0 || g.bondList.length > 0);
