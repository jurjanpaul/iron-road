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
export const servesTown = (game, station, cityId) =>
  game.world.cities[cityId].tiles.some(([x, y]) => Math.max(Math.abs(station.x - x), Math.abs(station.y - y)) <= station.radius);
export const servedBy = (game, cityId, pred) => openStations(game).some(station => pred(station) && servesTown(game, station, cityId));
export const ownStations = (game, rival) => stationsOf(game, rival.id).filter(station => station.linked !== false);

// A spot for a depot in a town: as near its centre as possible, as long as the depot serves it.
export function siteIn(game, city, owner) {
  const spots = [];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) spots.push({ x: city.x + dx, y: city.y + dy, d: Math.hypot(dx, dy) });
  const serves = spot => city.tiles.some(([x, y]) => Math.max(Math.abs(spot.x - x), Math.abs(spot.y - y)) <= 2);
  return spots.sort((a, b) => a.d - b.d).find(spot => serves(spot) && canPlaceStation(game, spot.x, spot.y, owner)) ?? null;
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
export function network(game, rival) {
  const own = ownStations(game, rival);
  const key = `${game.trackVersion}:${own.map(station => station.id).join(',')}`;
  let net = NETS.get(rival);
  if (!net || net.key !== key) {
    // direct runs between each pair, then routes that call at stations on the way (a train may stop and
    // reverse there, as yours do), with a short delay for each stop
    const count = own.length, D = own.map(() => new Array(count).fill(Infinity));
    for (let i = 0; i < count; i++) { D[i][i] = 0; for (let j = i + 1; j < count; j++) D[i][j] = D[j][i] = trainPathTime(game.world, own[i], own[j], rival.id) ?? Infinity; }
    for (let m = 0; m < count; m++) for (let i = 0; i < count; i++) for (let j = 0; j < count; j++) {
      const via = D[i][m] + D[m][j] + STOP_DELAY;
      if (via < D[i][j]) D[i][j] = via;
    }
    net = { key, d: new Map() };
    for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) net.d.set(`${Math.min(own[i].id, own[j].id)},${Math.max(own[i].id, own[j].id)}`, D[i][j]);
    NETS.set(rival, net);
  }
  return (from, to) => (from === to ? 0 : net.d.get(from.id < to.id ? `${from.id},${to.id}` : `${to.id},${from.id}`) ?? Infinity);
}

// One month of a rival's modelled traffic: each station's supply goes over its track to whichever of its
// stations accepting it pays best: paid by the distance between them as the crow flies, less the longer the way takes.
function modelMonth(game, rival, dist) {
  const own = ownStations(game, rival);
  let revenue = 0, loads = 0;
  const service = new Map(), earned = new Map();
  for (const station of own) {
    for (const [type, rate] of Object.entries(station.supply)) {
      // the destination that pays best per load, after running costs, as a player would choose
      let best = null, route = 0, pay = 0, net = 0;
      for (const dest of own) {
        if (dest === station || !dest.demand.has(type)) continue;
        const time = dist(station, dest), straight = distance(dest, station);
        if (time === Infinity || straight < 3) continue;
        const fare = revenueFor(type, straight, time * 3, game.date.year + game.date.month / 12, game.startYear);
        if (fare - time * RIVAL_RUN > net) { best = dest; route = time; pay = fare; net = fare - time * RIVAL_RUN; }
      }
      if (!best) continue;
      const carried = rate * RIVAL_CARRY * climate(game).supply; // good times bring more cargo, for them too
      revenue += carried * pay;
      loads += carried * route;
      // earned half where picked up, half where delivered, as your stations count it
      earned.set(station, (earned.get(station) ?? 0) + (carried * pay) / 2);
      earned.set(best, (earned.get(best) ?? 0) + (carried * pay) / 2);
      // loads handled at both ends, as your stations' traffic counts them
      service.set(station, (service.get(station) ?? 0) + carried);
      service.set(best, (service.get(best) ?? 0) + carried);
    }
  }
  return { revenue, loads, service, earned };
}
const modelProfit = model => model.revenue - model.loads * RIVAL_RUN;

export function earnings(game, rival, controlled = false) {
  const own = ownStations(game, rival);
  const { revenue, loads, service, earned } = modelMonth(game, rival, network(game, rival));
  for (const station of own) { station.service = service.get(station) ?? 0; station.earned = (station.earned ?? 0) + (earned.get(station) ?? 0); }
  const costs = own.reduce((sum, station) => sum + (stationUpkeep(station) + RIVAL_TRAIN) / 12, 0) + loads * RIVAL_RUN + (trackSegments(game.world, rival.id) * TRACK_UPKEEP) / 12 + (rival.bonds * 0.06) / 12;
  const profit = Math.round(revenue - costs);
  rival.cash += profit;
  rival.revenueYear += revenue; rival.costYear += costs;
  rival.stock.months.push(profit);
  if (rival.stock.months.length > 12) rival.stock.months.shift();
  // borrows when short; a railroad you control may not issue bonds (as in the original)
  if (!controlled && rival.cash < 0 && rival.bonds < 2000000) { rival.cash += 250000; rival.bonds += 250000; }
}

// ---------- new links ----------
// A link between two of its stations, where the route between them is a long detour (or there is
// none): built when the model says it pays for itself within twelve years. (Track is dear next to what
// trains earn, as in the original: a railroad builds for the long haul.)
const PAYBACK_YEARS = 12;
export function planLink(game, rival, onlyBetween = null) {
  const own = ownStations(game, rival), dist = network(game, rival);
  const base = modelProfit(modelMonth(game, rival, dist));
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
    const path = findBuildPath(game.world, a, b, rival.id, { reuse: true });
    if (!path) continue;
    const len = path.tiles.length - 1;
    const linkedDist = (from, to) => Math.min(dist(from, to), dist(from, a) + len + dist(b, to), dist(from, b) + len + dist(a, to));
    const gain = modelProfit(modelMonth(game, rival, linkedDist)) - base - (len * TRACK_UPKEEP) / 12;
    const worth = gain * 12 * PAYBACK_YEARS - trackCost(game, path);
    if (worth > 0 && (!best || worth > best.worth)) best = { path, worth, a, b };
  }
  return best;
}
