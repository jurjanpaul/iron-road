// A rival railroad's network, as the game models it: the towns its stations serve and where a new one could go, the
// distances over its own track, the traffic its unseen trains carry and what that earns it each month, and which new
// link between two of its stations would pay. (Its life as a company, building and trading: rivals.js.)
import { trackCost, trackSegments } from './construction.js';
import { stationUpkeep, canPlaceStation } from './stations.js';
import { TRACK_UPKEEP } from './rules.js';
import { stationsOf, openStations } from './company.js';
import { findBuildPath, trainPathTime } from './track.js';
import { revenueFor } from './economy.js';
import { climate } from './climate.js';
import { distance } from './grid.js';

// ---------- the towns its stations serve, and sites for new ones ----------
// A station serves a town when its catchment covers any of the town's blocks.
export const servesTown = (g, s, cityId) =>
  g.world.cities[cityId].tiles.some(([x, y]) => Math.max(Math.abs(s.x - x), Math.abs(s.y - y)) <= s.radius);
export const servedBy = (g, cityId, pred) => openStations(g).some(s => pred(s) && servesTown(g, s, cityId));
export const ownStations = (g, r) => stationsOf(g, r.id).filter(s => s.linked !== false);

// A spot for a depot in a town: as near its centre as possible, as long as the depot serves it.
export function siteIn(g, city, owner) {
  const spots = [];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) spots.push({ x: city.x + dx, y: city.y + dy, d: Math.hypot(dx, dy) });
  const serves = p => city.tiles.some(([x, y]) => Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= 2);
  return spots.sort((a, b) => a.d - b.d).find(p => serves(p) && canPlaceStation(g, p.x, p.y, owner)) ?? null;
}

// ---------- its traffic and earnings ----------
// Unseen trains: each station's goods earn their fare to the nearest station on the same network that takes them.
// A rival's unseen trains are modelled, not run: each month it carries a share of what its towns
// supply to the nearest of its stations that accepts it, and pays for trains, stations, track and bonds.
// Calibrated so a rival earns about what you would with one ordinary train per station on its network.
export const RIVAL_CARRY = 0.25;   // share of supply its trains carry
export const RIVAL_RUN = 3;        // running cost per load per square carried
export const RIVAL_TRAIN = 3000;   // yearly maintenance of the trains serving one station
// How long its trains take between a rival's stations over its own track, in squares on the flat (the fastest ways:
// hills and mountains slow them, as yours; Infinity where its track does not connect them), cached until the track or
// its stations change. Not part of the game state.
const NETS = new WeakMap();
const STOP_DELAY = 2; // squares' worth of time lost calling at a station on the way
export function network(g, r) {
  const own = ownStations(g, r);
  const key = `${g.trackVersion}:${own.map(s => s.id).join(',')}`;
  let n = NETS.get(r);
  if (!n || n.key !== key) {
    // direct runs between each pair, then routes that call at stations on the way (a train may stop and
    // reverse there, as yours do), with a short delay for each stop
    const k = own.length, D = own.map(() => new Array(k).fill(Infinity));
    for (let i = 0; i < k; i++) { D[i][i] = 0; for (let j = i + 1; j < k; j++) D[i][j] = D[j][i] = trainPathTime(g.world, own[i], own[j], r.id) ?? Infinity; }
    for (let m = 0; m < k; m++) for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
      const via = D[i][m] + D[m][j] + STOP_DELAY;
      if (via < D[i][j]) D[i][j] = via;
    }
    n = { key, d: new Map() };
    for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) n.d.set(`${Math.min(own[i].id, own[j].id)},${Math.max(own[i].id, own[j].id)}`, D[i][j]);
    NETS.set(r, n);
  }
  return (a, b) => (a === b ? 0 : n.d.get(a.id < b.id ? `${a.id},${b.id}` : `${b.id},${a.id}`) ?? Infinity);
}

// One month of a rival's modelled traffic: each station's supply goes over its track to whichever of its
// stations accepting it pays best: paid by the distance between them as the crow flies, less the longer the way takes.
function modelMonth(g, r, dist) {
  const own = ownStations(g, r);
  let revenue = 0, loads = 0;
  const service = new Map(), earned = new Map();
  for (const s of own) {
    for (const [type, rate] of Object.entries(s.supply)) {
      // the destination that pays best per load, after running costs, as a player would choose
      let best = null, route = 0, pay = 0, net = 0;
      for (const t of own) {
        if (t === s || !t.demand.has(type)) continue;
        const d = dist(s, t), straight = distance(t, s);
        if (d === Infinity || straight < 3) continue;
        const p = revenueFor(type, straight, d * 3, g.date.year + g.date.month / 12, g.startYear);
        if (p - d * RIVAL_RUN > net) { best = t; route = d; pay = p; net = p - d * RIVAL_RUN; }
      }
      if (!best) continue;
      const carried = rate * RIVAL_CARRY * climate(g).supply; // good times bring more cargo, for them too
      revenue += carried * pay;
      loads += carried * route;
      // earned half where picked up, half where delivered, as your stations count it
      earned.set(s, (earned.get(s) ?? 0) + (carried * pay) / 2);
      earned.set(best, (earned.get(best) ?? 0) + (carried * pay) / 2);
      // loads handled at both ends, as your stations' traffic counts them
      service.set(s, (service.get(s) ?? 0) + carried);
      service.set(best, (service.get(best) ?? 0) + carried);
    }
  }
  return { revenue, loads, service, earned };
}
const modelProfit = m => m.revenue - m.loads * RIVAL_RUN;

export function earnings(g, r, controlled = false) {
  const own = ownStations(g, r);
  const { revenue, loads, service, earned } = modelMonth(g, r, network(g, r));
  for (const s of own) { s.service = service.get(s) ?? 0; s.earned = (s.earned ?? 0) + (earned.get(s) ?? 0); }
  const costs = own.reduce((n, s) => n + (stationUpkeep(s) + RIVAL_TRAIN) / 12, 0) + loads * RIVAL_RUN + (trackSegments(g.world, r.id) * TRACK_UPKEEP) / 12 + (r.bonds * 0.06) / 12;
  const profit = Math.round(revenue - costs);
  r.cash += profit;
  r.revenueYear += revenue; r.costYear += costs;
  r.stock.months.push(profit);
  if (r.stock.months.length > 12) r.stock.months.shift();
  // borrows when short; a railroad you control may not issue bonds (as in the original)
  if (!controlled && r.cash < 0 && r.bonds < 2000000) { r.cash += 250000; r.bonds += 250000; }
}

// ---------- new links ----------
// A link between two of its stations, where the route between them is a long detour (or there is
// none): built when the model says it pays for itself within twelve years. (Track is dear next to what
// trains earn, as in the original: a railroad builds for the long haul.)
const PAYBACK_YEARS = 12;
export function planLink(g, r, onlyBetween = null) {
  const own = ownStations(g, r), dist = network(g, r);
  const base = modelProfit(modelMonth(g, r, dist));
  const pairs = [];
  for (const a of own) for (const b of own) {
    if (a.id >= b.id) continue;
    if (onlyBetween && !(onlyBetween.includes(a) && onlyBetween.includes(b))) continue;
    const straight = distance(a, b), route = dist(a, b);
    if (straight > 30 || route <= straight * 1.4 + 2) continue;
    pairs.push({ a, b, straight, detour: route - straight });
  }
  // unconnected pairs first (nearest first: cheapest to join), then the worst detours
  pairs.sort((p, q) => (p.detour === Infinity) !== (q.detour === Infinity) ? (p.detour === Infinity ? -1 : 1)
    : p.detour === Infinity ? p.straight - q.straight : q.detour - p.detour);
  let best = null;
  for (const { a, b } of pairs.slice(0, 6)) {
    const path = findBuildPath(g.world, a, b, r.id, { reuse: true });
    if (!path) continue;
    const len = path.tiles.length - 1;
    const linkedDist = (x, y) => Math.min(dist(x, y), dist(x, a) + len + dist(b, y), dist(x, b) + len + dist(a, y));
    const gain = modelProfit(modelMonth(g, r, linkedDist)) - base - (len * TRACK_UPKEEP) / 12;
    const worth = gain * 12 * PAYBACK_YEARS - trackCost(g, path);
    if (worth > 0 && (!best || worth > best.worth)) best = { path, worth, a, b };
  }
  return best;
}
