// Operate Railroad: a railroad you control by majority, run at arm's length: money in and out of its treasury, its
// bonds, and lines built on your orders.
import { trackCost, layTrack } from './construction.js';
import { placeStation } from './stations.js';
import { tell, rivalOf, stationsOf, openStations } from './company.js';
import { titleOf } from './titles.js';
import { controlledBy } from './stocks.js';
import { servesTown, siteIn, network } from './rival-network.js';
import { isLive, warAt, warBan } from './ratewars.js';
import { findBuildPath } from './track.js';
import { YOU } from './world.js';
import { cash } from './format.js';
import { distance, nearest } from './grid.js';
import { milesBetween } from './miles.js';
import { refuse } from './lang/index.js';

// ---------- Operate Railroad: a railroad you control by majority, run at arm's length ----------

// Where a railroad you control can be ordered to build from one of its towns (not into yours): the fourteen
// nearest towns (`near`), and further off, the towns and cities (not villages) within about 600 km (`far`).
const NEAR = 14, FAR_MILES = 373;
export function operateTargets(game, owner, fromId) {
  const from = game.world.cities[fromId];
  const own = stationsOf(game, owner);
  const yours = city => openStations(game).some(station => station.owner === YOU && servesTown(game, station, city.id)); // never built into
  const all = game.world.cities.filter(city => city !== from && !yours(city))
    .map(city => ({ city, d: distance(city, from), miles: milesBetween(game.world, city, from), own: own.some(station => servesTown(game, station, city.id)) }))
    .sort((a, b) => a.d - b.d);
  return { near: all.slice(0, NEAR), far: all.slice(NEAR).filter(target => target.city.size >= 2 && target.miles <= FAR_MILES) };
}

const TRANSFER = 100000, BIG_TRANSFER = 250000, RICH = 1000000;
// the amounts you may take from its treasury or give to it: $250,000 too when the giver is rich
export function operateLimits(game, owner) {
  const rival = rivalOf(game, owner);
  return { take: rival.cash >= RICH ? [TRANSFER, BIG_TRANSFER] : [TRANSFER], give: game.cash >= RICH ? [TRANSFER, BIG_TRANSFER] : [TRANSFER] };
}

export function operate(game, owner, order) {
  const rival = rivalOf(game, owner);
  if (!controlledBy(game, owner)) return refuse('notControlled', { railroad: rival?.name });
  const lim = operateLimits(game, owner);
  if (order.take) {
    if (!lim.take.includes(order.take) || rival.cash < order.take) return refuse('cannotSpare', { railroad: rival.name });
    rival.cash -= order.take; game.cash += order.take;
    return { ok: true };
  }
  if (order.give) {
    if (!lim.give.includes(order.give) || game.cash < order.give) return refuse('noCash');
    game.cash -= order.give; rival.cash += order.give;
    return { ok: true };
  }
  if (order.buyBack) {
    if (rival.bonds < 500000) return refuse('noBondsToBuy', { railroad: rival.name });
    if (rival.cash < 500000) return refuse('littleCash', { railroad: rival.name });
    rival.cash -= 500000; rival.bonds -= 500000;
    return { ok: true };
  }
  if (order.build) return buildTo(game, rival, order.build);
  return refuse('unknownOrder');
}

// (to: the town it cannot pay the way to; none for a link)
const tooLittle = (game, rival, cost, to = null) => refuse(to ? 'littleCashTo' : 'littleCashLink', { railroad: rival.name, ...(to && { town: to.name }), cost: cash(game, cost), cash: cash(game, rival.cash) });

// Ordered to build from one of its towns to another: a new station there, or (where a competitor
// other than you serves it) a line into that station, which starts a rate war.
function buildTo(game, rival, { from, to }) {
  // (every station it has, as the From list offers them: also one it won in a rate war, which its own planning
  // leaves out but which its track reaches)
  const own = stationsOf(game, rival.id);
  const city = game.world.cities[to], origin = game.world.cities[from];
  const start = nearest(own.filter(station => servesTown(game, station, from)), city);
  if (!start) return refuse('doesNotServe', { railroad: rival.name, town: origin.name });
  const there = own.find(station => servesTown(game, station, to));
  if (there) { // a link between two of its own towns
    const dist = network(game, rival), straight = distance(there, start);
    if (dist(start, there) <= straight * 1.4 + 2) return refuse('linkedWell', { from: origin.name, to: city.name });
    const path = findBuildPath(game.world, start, there, rival.id, { reuse: true });
    if (!path) return refuse('noWayToLink', { railroad: rival.name, from: origin.name, to: city.name });
    if (trackCost(game, path) > rival.cash) return tooLittle(game, rival, trackCost(game, path));
    return layTrack(game, path, rival.id);
  }
  if (openStations(game).some(station => station.owner === YOU && servesTown(game, station, to))) return refuse('townIsYours', { town: city.name });
  const theirs = openStations(game).filter(station => station.owner !== rival.id && station.owner !== YOU && isLive(game, station) && servesTown(game, station, to) && !warAt(game, station) && !warBan(game, station, rival.id))[0];
  const target = theirs ?? siteIn(game, city, rival.id);
  if (!target) return refuse('noRoomIn', { town: city.name });
  const path = findBuildPath(game.world, start, target, rival.id, { reuse: true });
  if (!path) return refuse('noWayTo', { railroad: rival.name, town: city.name });
  if (trackCost(game, path) + (theirs ? 0 : 25000) > rival.cash) return tooLittle(game, rival, trackCost(game, path) + (theirs ? 0 : 25000), city);
  const laid = layTrack(game, path, rival.id);
  if (!laid.ok) return laid;
  if (!theirs) {
    const placed = placeStation(game, target.x, target.y, rival.id);
    if (!placed.ok) return placed;
    tell(game, 'rival.reaches', { railroad: rival.name, town: titleOf(city) });
  }
  return { ok: true, rateWar: !!theirs };
}
