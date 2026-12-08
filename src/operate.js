// Operate Railroad: a railroad you control by majority, run at arm's length: money in and out of its treasury, its
// bonds, and lines built on your orders.
import { trackCost, layTrack } from './construction.js';
import { placeStation } from './stations.js';
import { announce, rivalOf, stationsOf, openStations } from './company.js';
import { controlledBy } from './stocks.js';
import { servesTown, siteIn, network } from './rivals.js';
import { isLive, warAt, warBan } from './ratewars.js';
import { findBuildPath } from './track.js';
import { YOU } from './world.js';
import { cash } from './format.js';
import { distance, nearest } from './grid.js';
import { GB } from './maps/gb.js';
import { US } from './maps/us.js';
import { EU } from './maps/eu.js';
import { NL } from './maps/nl.js';

// ---------- Operate Railroad: a railroad you control by majority, run at arm's length ----------
// Distances in miles, by each map's scale (the generated map: about 10 miles a square).
const KM_A_SQUARE = { gb: GB.km, us: US.km, eu: EU.km, nl: NL.km };
export const milesBetween = (world, a, b) => Math.round((distance(a, b) * (KM_A_SQUARE[world.region] ?? 16)) / 1.609);

// Where a railroad you control can be ordered to build from one of its towns (not into yours): the fourteen
// nearest towns (`near`), and further off, the towns and cities (not villages) within about 600 km (`far`).
const NEAR = 14, FAR_MILES = 373;
export function operateTargets(g, owner, fromId) {
  const from = g.world.cities[fromId];
  const own = stationsOf(g, owner);
  const yours = c => openStations(g).some(s => s.owner === YOU && servesTown(g, s, c.id)); // never built into
  const all = g.world.cities.filter(c => c !== from && !yours(c))
    .map(city => ({ city, d: distance(city, from), miles: milesBetween(g.world, city, from), own: own.some(s => servesTown(g, s, city.id)) }))
    .sort((a, b) => a.d - b.d);
  return { near: all.slice(0, NEAR), far: all.slice(NEAR).filter(t => t.city.size >= 2 && t.miles <= FAR_MILES) };
}

const TRANSFER = 100000, BIG_TRANSFER = 250000, RICH = 1000000;
// the amounts you may take from its treasury or give to it: $250,000 too when the giver is rich
export function operateLimits(g, owner) {
  const r = rivalOf(g, owner);
  return { take: r.cash >= RICH ? [TRANSFER, BIG_TRANSFER] : [TRANSFER], give: g.cash >= RICH ? [TRANSFER, BIG_TRANSFER] : [TRANSFER] };
}

export function operate(g, owner, order) {
  const r = rivalOf(g, owner);
  if (!controlledBy(g, owner)) return { ok: false, error: `You do not control ${r?.name ?? 'that railroad'}` };
  const lim = operateLimits(g, owner);
  if (order.take) {
    if (!lim.take.includes(order.take) || r.cash < order.take) return { ok: false, error: `${r.name} cannot spare that much` };
    r.cash -= order.take; g.cash += order.take;
    return { ok: true };
  }
  if (order.give) {
    if (!lim.give.includes(order.give) || g.cash < order.give) return { ok: false, error: 'Not enough cash' };
    g.cash -= order.give; r.cash += order.give;
    return { ok: true };
  }
  if (order.buyBack) {
    if (r.bonds < 500000) return { ok: false, error: `${r.name} has no bonds to buy back` };
    if (r.cash < 500000) return { ok: false, error: `${r.name} has too little cash` };
    r.cash -= 500000; r.bonds -= 500000;
    return { ok: true };
  }
  if (order.build) return buildTo(g, r, order.build);
  return { ok: false, error: 'Unknown order' };
}

const tooLittle = (g, r, what, cost) => ({ ok: false, error: `${r.name} has too little cash to build ${what}: it needs ${cash(g, cost)} and has ${cash(g, r.cash)}` });

// Ordered to build from one of its towns to another: a new station there, or (where a competitor
// other than you serves it) a line into that station, which starts a rate war.
function buildTo(g, r, { from, to }) {
  // (every station it has, as the From list offers them: also one it won in a rate war, which its own planning
  // leaves out but which its track reaches)
  const own = stationsOf(g, r.id);
  const city = g.world.cities[to], origin = g.world.cities[from];
  const start = nearest(own.filter(s => servesTown(g, s, from)), city);
  if (!start) return { ok: false, error: `${r.name} does not serve ${origin.name}` };
  const there = own.find(s => servesTown(g, s, to));
  if (there) { // a link between two of its own towns
    const dist = network(g, r), straight = distance(there, start);
    if (dist(start, there) <= straight * 1.4 + 2) return { ok: false, error: `${origin.name} and ${city.name} are linked well already` };
    const path = findBuildPath(g.world, start, there, r.id, { reuse: true });
    if (!path) return { ok: false, error: `${r.name} attempts to link ${origin.name} and ${city.name}, but cannot find a way` };
    if (trackCost(g, path) > r.cash) return tooLittle(g, r, 'that link', trackCost(g, path));
    return layTrack(g, path, r.id);
  }
  if (openStations(g).some(s => s.owner === YOU && servesTown(g, s, to))) return { ok: false, error: `${city.name} is yours already` };
  const theirs = openStations(g).filter(s => s.owner !== r.id && s.owner !== YOU && isLive(g, s) && servesTown(g, s, to) && !warAt(g, s) && !warBan(g, s, r.id))[0];
  const target = theirs ?? siteIn(g, city, r.id);
  if (!target) return { ok: false, error: `No room for a station in ${city.name}` };
  const path = findBuildPath(g.world, start, target, r.id, { reuse: true });
  if (!path) return { ok: false, error: `${r.name} attempts to build to ${city.name}, but cannot find a way` };
  if (trackCost(g, path) + (theirs ? 0 : 25000) > r.cash) return tooLittle(g, r, `to ${city.name}`, trackCost(g, path) + (theirs ? 0 : 25000));
  const laid = layTrack(g, path, r.id);
  if (!laid.ok) return laid;
  if (!theirs) {
    const st = placeStation(g, target.x, target.y, r.id);
    if (!st.ok) return st;
    announce(g, `${r.name} reaches ${city.name}`, '', 'news');
  }
  return { ok: true, rateWar: !!theirs };
}
