// Trains: buying, refitting and retiring them; their speed; loading, unloading and running from stop to stop; their
// upkeep and book value. (Their routes as plans: plans.js; where they go: ways.js.)
import { cash } from './format.js';
import { announce, spend, openStations } from './company.js';
import { CAR_PRICE, CAR_UPKEEP, SERVICED_SHARE, IMPROVEMENTS, gradeFactor } from './rules.js';
import { hasImp, capFor, loadDays, deliveryRevenue, credit, convertDelivery } from './stations.js';
import { YOU } from './world.js';
import { priorityAt, priorityRefit } from './priority.js';
import { simplifyPlan, planProblem, planOf, routeOf, stopStation, carsNeeded } from './plans.js';
import { trainRoute, setPath, wayFrom, goOn, headOn, nearestByRail, relocate, nearestStop } from './ways.js';
import { tileIndex } from './grid.js';
import { pathTime } from './track.js';

export const availableLocos = game => game.scenario.locos.filter(loco => loco.year <= game.date.year);

// Squares a day. In proportion to the engine's mph; except in Europe (scenario.mphFrom), where engines from
// 1900 to the TGV would race across the screen: there the speed rises with the square root of mph, counted
// from the first engine's (the TGV about 1.7 times as fast as the S 3 instead of 3), and all trains run at
// scenario.trainPace (half) of that: patience. Fewer trips a year, so less income than elsewhere.
export function trainSpeed(train, terrain, scenario) {
  const loaded = train.wagons.length; // (any list of wagons: what matters is how many)
  const pull = Math.min(1, (train.loco.power + 1) / (loaded + 1));
  const base = scenario?.mphFrom, mph = base ? base * Math.sqrt(train.loco.mph / base) : train.loco.mph;
  return (mph * pull * gradeFactor(terrain) * (scenario?.trainPace ?? 1)) / 25;
}

// The engine shop a new train is built at: yours quickest to reach its first stop along the track (one there: that)
export function engineShopFor(game, first) {
  let best = null, bestTime = Infinity;
  for (const station of openStations(game)) {
    if (station.owner !== YOU || !hasImp(station, 'engineshop')) continue;
    if (station === first) return station;
    const path = trainRoute(game, station, first);
    if (!path) continue;
    const time = pathTime(game.world, path);
    if (time < bestTime) { best = station; bestTime = time; }
  }
  return best;
}

// A train is bought with its plan: `stops` as stops ({ station, wagons }), or as station ids with `cars` the wagons
// it leaves the first with (planOf). It owns the wagons its sets need (carsNeeded), all paid for now.
export function buyTrain(game, locoId, cars, stops) {
  const loco = availableLocos(game).find(loco => loco.id === locoId);
  if (!loco) return { ok: false, error: 'That locomotive is not yet available' };
  const plan = simplifyPlan(planOf(cars, stops)), bad = planProblem(game, plan);
  if (bad) return { ok: false, error: bad };
  const shop = engineShopFor(game, game.stations[plan[0].station]);
  if (!shop) return { ok: false, error: `No engine shop is connected to ${game.stations[plan[0].station].name}: build one on its line` };
  if (!spend(game, loco.price + carsNeeded(plan) * CAR_PRICE, 'trains')) return { ok: false, error: 'Not enough cash' };
  // numbers are never reused, even after a train is retired
  const id = Math.max(game.trainSeq ?? 0, ...game.trains.map(train => train.id + 1));
  game.trainSeq = id + 1;
  const train = {
    id, name: `No. ${id + 1} ${loco.name}`, loco,
    wagons: wagonsOf(plan[0].wagons), route: plan, stopIdx: 0,
    builtAt: shop.id,
    // built at the shop: there it leaves (after a day) for its first stop, unless that is the shop itself
    ...(shop.id === plan[0].station ? { state: 'loading', timer: loadDays(game, shop) } : { state: 'shop', timer: 1 }),
    path: null, pos: 0, lengths: [],
    revenueYear: 0, revenueTotal: 0, lastTrip: 0, warned: false, delivered: 0,
    built: game.date.year, wear: 0, serviced: false,
  };
  game.trains.push(train);
  return { ok: true, train };
}

// A train's wagons: one list, each wagon its type and its load (null, or { type, from, loadedDay }).
export const wagonsOf = types => types.map(type => ({ type, load: null }));
export const carTypes = train => train.wagons.map(wagon => wagon.type);
// The wagons a train owns: those its sets need, or more while it still runs with more (until it calls where it
// leaves some). As in the original, you pay only when that number goes up.
export const ownedCars = train => Math.max(train.wagons.length, carsNeeded(train.route));
// Where a train is in its route, asked only through these (its fields: state, stopIdx, nextIdx, at; goTo: the stop it
// was sent to next while it stood; vanished: put at a station out of sight, after the track under it was torn up):
// the station it stands at, when not on its way: its shop, a stop, or a station its new route left out;
export const standsAt = (game, train) => game.stations[train.state === 'shop' ? train.builtAt : train.at ?? stopStation(train, train.stopIdx)];
// the number of the stop it is at or last left (the route shows it), or -1 at a station its route left out;
export const stopNow = train => (train.at != null && train.state !== 'moving' ? -1 : train.stopIdx);
// the number of the stop it heads for, or will leave for next (null: off its route, for whichever stop is nearest).
export function stopNext(train) {
  if (train.state === 'moving') return train.nextIdx;
  if (train.goTo != null) return train.goTo;
  if (train.state === 'shop') return 0;
  return train.at != null ? null : (train.stopIdx + 1) % train.route.length;
}
// A refit: a new plan (`route` as stops, or `stops` as station ids with `cars` for the first). Wagons added to the
// wagons the train owns are paid for now. The train is never moved: a new route takes over from where it is (see
// reroute), and it changes wagons where a stop says so, after delivering there: at once if it stands at that stop.
export function refitTrain(game, train, { route, cars, stops, next = null }) {
  const plan = simplifyPlan(planOf(cars, route ?? stops)), bad = planProblem(game, plan);
  if (bad) return { ok: false, error: bad };
  const added = Math.max(0, carsNeeded(plan) - ownedCars(train));
  if (added && !spend(game, added * CAR_PRICE, 'trains')) return { ok: false, error: 'Not enough cash for the new cars' };
  if (!same(plan.map(stop => stop.station), routeOf(train))) changeRoute(game, train, plan);
  else train.route = plan;
  changeHere(game, train);
  if (next != null && next >= 0 && next < plan.length) headFor(game, train, next);
  return { ok: true };
}
// Sent to stop k next: standing, it leaves for it; on its way, it goes there by the fastest way that reverses only at
// a station (no way there: it keeps to where it was heading).
function headFor(game, train, k) {
  if (train.state !== 'moving') { train.goTo = k; return; }
  if (k === train.nextIdx) return;
  const way = wayFrom(game, train, train.route[k].station);
  if (way) goOn(game, train, way.path, k);
}
// A train standing at a stop of its route (or new in its shop, for its first) takes the wagons that stop names now.
function changeHere(game, train) {
  if (train.state === 'moving' || (train.at != null && train.state !== 'shop')) return;
  const wanted = wagonsAt(train, train.state === 'shop' ? 0 : train.stopIdx);
  if (wanted && !same(wanted, carTypes(train))) changeCars(game, train, wanted, standsAt(game, train));
}

// The wagons a train is to leave stop k with (null only for a stop beyond its route).
const wagonsAt = (train, k) => train.route[k]?.wagons ?? null;
const same = (a, b) => a.length === b.length && a.every((x, k) => x === b[k]);

// New cars on a train at a station: loads in cars of a kind it keeps stay aboard, the rest go back on the platform.
function changeCars(game, train, cars, station) {
  const aboard = train.wagons.map(wagon => wagon.load).filter(Boolean);
  train.wagons = cars.map(type => { const k = aboard.findIndex(load => load.type === type); return { type, load: k < 0 ? null : aboard.splice(k, 1)[0] }; });
  for (const load of aboard) if (station) station.waiting[load.type] = Math.min(capFor(station, load.type), (station.waiting[load.type] ?? 0) + 1);
  priorityRefit(train, game);
}

// A new route for a train in service, taking over from where it is. Heading for (or standing at) a stop the new route
// also has: it carries on there, and along the new route from it. Otherwise: on its way, it turns for the stop of the
// new route nearest by rail from where it is; at a station, it leaves from there for that stop. A new train in its
// shop leaves for the new first stop.
function reroute(game, train, plan) {
  const old = routeOf(train), stops = plan.map(stop => stop.station);
  train.route = plan;
  if (train.state === 'shop') { train.stopIdx = 0; return; }
  const moving = train.state === 'moving';
  const cur = moving ? old[train.nextIdx] : train.at ?? old[train.stopIdx];
  const k = stops.indexOf(cur);
  if (k >= 0) { if (moving) { train.nextIdx = k; train.stopIdx = (k - 1 + stops.length) % stops.length; } else { train.stopIdx = k; delete train.at; } return; }
  if (!moving) { train.at = cur; train.stopIdx = 0; delete train.goTo; return; } // (departFrom leaves from there)
  if (!headOn(game, train, stops)) relocate(game, train, nearestByRail(game, train)[0]);
}

// Whether another railroad's station already serves a town this station serves.
function servedByOthers(game, station) {
  const near = (atStation, [x, y]) => Math.max(Math.abs(atStation.x - x), Math.abs(atStation.y - y)) <= atStation.radius;
  const towns = game.world.cities.filter(city => city.tiles.some(tile => near(station, tile)));
  return openStations(game).some(other => other.owner !== station.owner && towns.some(city => city.tiles.some(tile => near(other, tile))));
}

// A train's number is its id; trains are found by it, as retiring one leaves a gap.
export const trainById = (game, id) => game.trains.find(train => train.id === id) ?? null;

// Retire a train for good: it leaves service with its cargo, and costs nothing more.
export function retireTrain(game, train) {
  const k = game.trains.indexOf(train);
  if (k < 0) return { ok: false, error: 'No such train' };
  game.trains.splice(k, 1);
  return { ok: true };
}

// A new engine for a train: paid for in full, and the old one's wear goes with it.
export function replaceEngine(game, train, locoId) {
  const loco = availableLocos(game).find(loco => loco.id === locoId);
  if (!loco) return { ok: false, error: 'That locomotive is not yet available' };
  if (!spend(game, loco.price, 'trains')) return { ok: false, error: 'Not enough cash for a new engine' };
  train.loco = loco; train.wear = 0; train.built = game.date.year;
  if (!train.named) train.name = train.name.replace(/^(No\. \d+) .*$/, `$1 ${loco.name}`); // (a name of its own stays)
  return { ok: true };
}

// A name of the player's own for a train: spaces tidied, at most 32 characters, never empty.
export const TRAIN_NAME_MAX = 32;
export function renameTrain(game, train, name) {
  const tidy = String(name).replace(/\s+/g, ' ').trim().slice(0, TRAIN_NAME_MAX).trim();
  if (!tidy) return { ok: false, error: 'A train needs a name' };
  if (tidy !== train.name) { train.name = tidy; train.named = true; }
  return { ok: true };
}

// The one way a train's route changes (a refit, a station lost in a rate war): the new route (stops) takes over from
// where the train is (see reroute). A route of fewer than two stops leaves the train without one: it waits, empty,
// for a new route.
export function changeRoute(game, train, route) {
  const plan = planOf(null, route);
  if (plan.length >= 2) return reroute(game, train, plan);
  // no route left (fewer than two stops): it waits for a new one; on its way, put at the station nearest by rail, out
  // of sight (relocate)
  const nearest = train.state === 'moving' && train.path ? nearestByRail(game, train)[0] : null;
  train.route = plan; train.stopIdx = 0; train.state = 'stuck'; train.timer = 5; train.path = null;
  delete train.at; delete train.goTo;
  for (const wagon of train.wagons) wagon.load = null;
  if (nearest != null) relocate(game, train, nearest);
}

// Can a load of `type` picked up at station `from` be delivered somewhere on this train's route?
const deliverable = (game, train, type, from) => routeOf(train).some(id => id !== from && game.stations[id].demand.has(type));

function loadCars(game, train, station) {
  // cargo that can't be delivered anywhere on the route goes back on the platform
  for (const wagon of train.wagons) {
    const load = wagon.load;
    if (!load || deliverable(game, train, load.type, load.from)) continue;
    station.waiting[load.type] = Math.min(capFor(station, load.type), (station.waiting[load.type] ?? 0) + 1);
    wagon.load = null;
  }
  train.wagons.forEach(wagon => {
    const { type } = wagon;
    if (wagon.load) return;
    if ((station.waiting[type] ?? 0) >= 1 && deliverable(game, train, type, station.id)) {
      station.waiting[type] -= 1;
      wagon.load = { type, from: station.id, loadedDay: game.day };
      credit(game, station, type);
      station.traffic++;
    }
  });
}

function unloadCars(game, train, station) {
  let earned = 0;
  train.wagons.forEach(wagon => {
    const load = wagon.load;
    if (!load || load.from === station.id || !station.demand.has(load.type)) return;
    const fare = deliveryRevenue(game, station, load);
    earned += fare;
    // what each of your stations has earned you: half a fare where a load is picked up, half where delivered
    for (const endStation of [station, game.stations[load.from]]) if (endStation?.owner === YOU) endStation.earned = (endStation.earned ?? 0) + fare / 2;
    wagon.load = null;
    train.delivered++;
    station.traffic++;
    if (load.type === 'passengers' || load.type === 'mail') credit(game, station, load.type);
    convertDelivery(game, station, load.type);
  });
  return earned;
}

function departFrom(game, train) {
  // a new train leaves its engine shop for its first stop
  const fromShop = train.state === 'shop';
  if (train.at != null && !fromShop) { // (at a station its new route left out: for the nearest stop of it)
    const best = nearestStop(game, game.stations[train.at], routeOf(train));
    if (best) { delete train.at; setPath(train, best.path, best.k); train.warned = false; return; }
    train.state = 'stuck'; train.timer = 5;
    return;
  }
  const here = standsAt(game, train), nextIdx = stopNext(train);
  delete train.goTo;
  const next = game.stations[stopStation(train, nextIdx)];
  const path = trainRoute(game, here, next);
  if (!path) {
    train.state = fromShop ? 'shop' : 'stuck'; train.timer = 5; // (a new train keeps trying from its shop)
    if (!train.warned) announce(game, `${train.name} cannot reach ${next.name}`, 'The line is not connected.', 'warning');
    train.warned = true;
    return;
  }
  train.warned = false;
  setPath(train, path, nextIdx);
}

function arrive(game, train) {
  train.stopIdx = train.nextIdx;
  const station = game.stations[stopStation(train, train.stopIdx)];
  if (station.improvements.some(id => IMPROVEMENTS[id].maintains)) train.serviced = true;
  const earned = unloadCars(game, train, station);
  // a priority shipment it carries is delivered (or left here) before it changes wagons; then picked up with the
  // wagons it leaves with
  priorityAt(game, train, station);
  const wanted = wagonsAt(train, train.stopIdx);
  if (wanted && !same(wanted, carTypes(train))) changeCars(game, train, wanted, station); // (after delivering)
  priorityAt(game, train, station);
  train.revenueYear += earned; train.revenueTotal += earned; train.lastTrip = earned;
  game.cash += earned; game.revenueTotal += earned; game.ledger.revenue += earned;
  if (!station.visited) {
    station.visited = true;
    // news only when it is the town's first railway: not at a competitor's station (yours call there only
    // in a rate war), nor where a competitor's trains already call
    if (station.owner === YOU && !servedByOthers(game, station)) announce(game, `First train arrives in ${station.name}!`,
      `Crowds cheer as the ${train.loco.name} steams into town. Revenue: ${cash(game, earned)}.`, 'first');
  }
  if (earned) train.lastEarned = { amount: earned, day: game.day };
  train.state = 'loading'; train.timer = loadDays(game, station); train.path = null;
}

export function stepTrain(game, train, dt) {
  if (train.route.length < 2) { train.state = 'stuck'; return; } // no route: waits for a new one
  if (train.state === 'loading' || train.state === 'stuck' || train.state === 'shop') {
    train.timer -= dt;
    if (train.timer > 0) return;
    // loaded as it leaves; a priority shipment too (also one it did not find on arriving: a new train built where it
    // waits, a shipment offered while it stood there, a car fitted there)
    if (train.state === 'loading') { const here = standsAt(game, train); loadCars(game, train, here); priorityAt(game, train, here); }
    departFrom(game, train);
    return;
  }
  let budget = dt;
  while (budget > 0 && train.state === 'moving') {
    const [x, y] = train.path[train.seg + 1];
    const speed = trainSpeed(train, game.world.terrain[tileIndex(game.world, x, y)], game.scenario);
    const left = train.lengths[train.seg] - train.segPos;
    const can = speed * budget;
    if (can < left) { train.segPos += can; budget = 0; }
    else {
      budget -= left / speed;
      train.seg++; train.segPos = 0;
      if (train.seg >= train.lengths.length) arrive(game, train);
    }
  }
  if (train.state === 'moving') train.pos = train.seg + train.segPos / train.lengths[train.seg];
}

// A train's maintenance this year (a quarter if it has called at a shop).
export function trainMaintenance(game, train) {
  const full = train.loco.upkeep + ownedCars(train) * CAR_UPKEEP + train.wear;
  return Math.round(train.serviced ? full * SERVICED_SHARE : full);
}
// A train's book value: what its engine and the wagons it owns cost (finance.js bookValue counts it while the
// railroad has the train).
export const trainBookValue = train => train.loco.price + ownedCars(train) * CAR_PRICE;
// How full a train's wagons are, per wagon type (in consist order) and in total.
export function loadByType(train) {
  const pct = (full, cars) => (cars ? Math.round((100 * full) / cars) : 0);
  const byType = new Map();
  train.wagons.forEach(({ type, load }) => {
    const tally = byType.get(type) ?? { type, cars: 0, full: 0 };
    tally.cars++;
    if (load) tally.full++;
    byType.set(type, tally);
  });
  const types = [...byType.values()].map(tally => ({ ...tally, percent: pct(tally.full, tally.cars) }));
  const full = types.reduce((sum, tally) => sum + tally.full, 0);
  return { types, cars: train.wagons.length, full, percent: pct(full, train.wagons.length) };
}
