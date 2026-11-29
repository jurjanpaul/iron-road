// The books: yearly costs, book value (with write-offs), and bonds.
import { climate } from './climate.js';
import { holdingsValue } from './stocks.js';
import { segmentCost, trackBookValue } from './track.js';
import { rivalOf, stationsOf } from './company.js';
import { trackSegments } from './construction.js';
import { STATION_TYPES, TRACK_UPKEEP, BOND_SIZE, MAX_BONDS, IMPROVEMENTS } from './rules.js';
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

// For games saved before the books were kept per asset: stations at the price of their type and
// improvements (a railroad's first station's engine shop free), track at normal building prices.
export function estimateBooks(g) {
  const first = new Set();
  for (const s of g.stations) {
    if (s.cost != null) continue;
    const free = !first.has(s.owner) && s.improvements.includes('engineshop');
    first.add(s.owner);
    s.cost = STATION_TYPES[s.type].cost + s.improvements.reduce((n, id) => n + (IMPROVEMENTS[id]?.cost ?? 0), 0) - (free ? IMPROVEMENTS.engineshop.cost : 0);
  }
  const { world } = g;
  for (let i = 0; i < world.track.length; i++) for (let d = 0; d < 4; d++)
    if (world.track[i] & (1 << d) && !world.trackValue[i * 4 + d]) world.trackValue[i * 4 + d] = segmentCost(world, i % world.w, Math.floor(i / world.w), d);
}

export function bookValue(g, owner = YOU) {
  const r = owner === YOU ? null : rivalOf(g, owner);
  const money = r ? r.cash - r.bonds : g.cash - g.bonds;
  const stations = g.stations.reduce((n, s) => n + (s.owner === owner ? s.cost ?? 0 : 0), 0);
  const trains = owner === YOU ? g.trains.reduce((n, t) => n + trainBookValue(t), 0) : 0; // rivals' trains are not modelled
  return money + stations + trains + trackBookValue(g.world, owner) + holdingsValue(g, owner);
}

// Each extra bond worsens your credit: 5% for the first, +1 point per bond outstanding.
// as in the original: the climate's rate (2% in a boom to 6% in a panic), plus 1% for each bond outstanding
export const nextBondRate = g => Math.round((climate(g).bond + 0.01 * g.bondList.length) * 1000) / 1000;

export function issueBond(g) {
  if (g.bondList.length >= MAX_BONDS) return { ok: false, error: 'The bankers will lend no more' };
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
