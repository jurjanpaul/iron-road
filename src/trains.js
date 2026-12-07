// Trains: buying, refitting, routing and retiring them; their speed; loading, unloading and running from stop to
// stop; their upkeep and book value.
import { cash } from './format.js';
import { findTrainPath, trainPathLength } from './track.js';
import { DIRS } from './dirs.js';
import { announce, spend, openStations } from './company.js';
import { CAR_PRICE, CAR_UPKEEP, SERVICED_SHARE, MAX_CARS, MAX_STOPS, IMPROVEMENTS, GRADE_FACTOR } from './rules.js';
import { hasImp, capFor, loadDays, deliveryRevenue, credit, callable, convertDelivery } from './stations.js';
import { YOU } from './world.js';
import { INDUSTRY } from './economy.js';
import { priorityAt, priorityRefit } from './priority.js';

export const availableLocos = g => g.scenario.locos.filter(l => l.year <= g.date.year);

// Squares a day. In proportion to the engine's mph; except in Europe (scenario.mphFrom), where engines from
// 1900 to the TGV would race across the screen: there the speed rises with the square root of mph, counted
// from the first engine's (the TGV about 1.7 times as fast as the S 3 instead of 3), and all trains run at
// scenario.trainPace (half) of that: patience. Fewer trips a year, so less income than elsewhere.
export function trainSpeed(train, terrain, scenario) {
  const loaded = train.wagons.length; // (any list of wagons: what matters is how many)
  const pull = Math.min(1, (train.loco.power + 1) / (loaded + 1));
  const base = scenario?.mphFrom, mph = base ? base * Math.sqrt(train.loco.mph / base) : train.loco.mph;
  return (mph * pull * (GRADE_FACTOR[terrain] ?? 1) * (scenario?.trainPace ?? 1)) / 25;
}

export function engineShopFor(g, first) {
  let best = null, bestLen = Infinity;
  for (const s of openStations(g)) {
    if (s.owner !== YOU || !hasImp(s, 'engineshop')) continue;
    if (s === first) return s;
    const path = trainRoute(g, s, first);
    if (!path) continue;
    const len = path.slice(1).reduce((n, [x, y], k) => n + Math.hypot(x - path[k][0], y - path[k][1]), 0);
    if (len < bestLen) { best = s; bestLen = len; }
  }
  return best;
}

// What is wrong with a route, if anything: 2–9 stops at your stations; a station may come more than once, but never
// twice in a row, nor last when it is first (after the last stop a train goes back to the first by itself).
export function routeProblem(g, stops) {
  if (stops.length < 2 || stops.length > MAX_STOPS) return `Choose 2–${MAX_STOPS} stops`;
  if (!stops.every(id => callable(g, g.stations[id]))) return 'Your trains can only call at your own stations';
  if (stops.some((id, k) => k > 0 && id === stops[k - 1])) return 'A train cannot call at the same station twice in a row';
  if (stops.at(-1) === stops[0]) return `No need to end at ${g.stations[stops[0]].name}: after the last stop the train goes back to the first by itself`;
  return null;
}

// A plan as it is saved: each run of one station in a row becomes one stop, with the wagons of the last of the run in
// the order the train calls; from the last stop back to the first too (there, the first's: it comes after). While a
// route is built, a station may follow itself; the train never calls twice in a row.
export function simplifyPlan(plan) {
  const out = [];
  for (const s of plan) {
    if (out.length && out.at(-1).station === s.station) out[out.length - 1] = s;
    else out.push(s);
  }
  while (out.length > 1 && out.at(-1).station === out[0].station) out.pop();
  return out;
}

// What is wrong with a plan (a route whose stops name the wagons the train leaves them with), if anything: its
// stations as for any route (routeProblem); the first stop names its wagons; no set longer than a train pulls.
export function planProblem(g, plan) {
  const bad = routeProblem(g, plan.map(s => s.station));
  if (bad) return bad;
  if (!plan[0].wagons) return 'The first stop must say which wagons the train has';
  if (plan.some(s => s.wagons?.length > MAX_CARS)) return `A train pulls at most ${MAX_CARS} cars`; // (or none: an engine alone)
  return null;
}

// A train is bought with its plan: `stops` as stops ({ station, wagons }), or as station ids with `cars` the wagons
// it leaves the first with (planOf). It owns the wagons its sets need (carsNeeded), all paid for now.
export function buyTrain(g, locoId, cars, stops) {
  const loco = availableLocos(g).find(l => l.id === locoId);
  if (!loco) return { ok: false, error: 'That locomotive is not yet available' };
  const plan = simplifyPlan(planOf(cars, stops)), bad = planProblem(g, plan);
  if (bad) return { ok: false, error: bad };
  const shop = engineShopFor(g, g.stations[plan[0].station]);
  if (!shop) return { ok: false, error: `No engine shop is connected to ${g.stations[plan[0].station].name}: build one on its line` };
  if (!spend(g, loco.price + carsNeeded(plan) * CAR_PRICE, 'trains')) return { ok: false, error: 'Not enough cash' };
  // numbers are never reused, even after a train is retired
  const id = Math.max(g.trainSeq ?? 0, ...g.trains.map(t => t.id + 1));
  g.trainSeq = id + 1;
  const train = {
    id, name: `No. ${id + 1} ${loco.name}`, loco,
    wagons: wagonsOf(plan[0].wagons), route: plan, stopIdx: 0,
    builtAt: shop.id,
    // built at the shop: there it leaves (after a day) for its first stop, unless that is the shop itself
    ...(shop.id === plan[0].station ? { state: 'loading', timer: loadDays(g, shop) } : { state: 'shop', timer: 1 }),
    path: null, pos: 0, lengths: [],
    revenueYear: 0, revenueTotal: 0, lastTrip: 0, warned: false, delivered: 0,
    built: g.date.year, wear: 0, serviced: false,
  };
  g.trains.push(train);
  return { ok: true, train };
}

// A train's route: its stops in order, each { station, wagons }: a station's id, and the wagon types the train leaves
// that stop with (in order, the engine's end last); every stop names them (planOf). Read through these: the stations
// of the route, in order; the station of stop k; the wagons it leaves stop k with (also for a route still being put
// together: the last stop at or before k that names any).
export const routeFrom = (ids, cars = null) => ids.map((station, k) => ({ station, wagons: k === 0 && cars ? [...cars] : null }));
export const routeOf = train => train.route.map(s => s.station);
export const stopStation = (train, k) => train.route[k]?.station;
export function leavesWith(route, k) {
  for (let j = k; j >= 0; j--) if (route[j]?.wagons) return route[j].wagons;
  return route[0]?.wagons ?? [];
}
// A plan from station ids and the wagons for the first stop, or a copy of one already made of stops. Every stop names
// its wagons: one given without them gets (a copy of) those of the stop before it. (Only a first stop without any is
// left without: planProblem says so.)
export function planOf(cars, stops) {
  let before = cars;
  return stops.map(s => {
    const station = typeof s === 'object' ? s.station : s, own = typeof s === 'object' ? s.wagons : null;
    before = own ?? before;
    return { station, wagons: before ? [...before] : null };
  });
}
// The wagons a route's sets need: of each kind, as many as the most any one set has; added up. (A train leaving
// two mail at one stop and two coal at another needs four.) wagonsNeeded: by kind.
export function wagonsNeeded(route) {
  const most = {};
  for (const s of route) {
    const here = {};
    for (const c of s.wagons ?? []) here[c] = (here[c] ?? 0) + 1;
    for (const [c, n] of Object.entries(here)) most[c] = Math.max(most[c] ?? 0, n);
  }
  return most;
}
export const carsNeeded = route => Object.values(wagonsNeeded(route)).reduce((a, b) => a + b, 0);
// A train's wagons: one list, each wagon its type and its load (null, or { type, from, loadedDay }).
export const wagonsOf = types => types.map(type => ({ type, load: null }));
export const carTypes = train => train.wagons.map(w => w.type);
// The wagons a train owns: those its sets need, or more while it still runs with more (until it calls where it
// leaves some). As in the original, you pay only when that number goes up.
export const ownedCars = train => Math.max(train.wagons.length, carsNeeded(train.route));
// Where a train is in its route, asked only through these (its fields: state, stopIdx, nextIdx, at; goTo: the stop it
// was sent to next while it stood; vanished: put at a station out of sight, after the track under it was torn up):
// the station it stands at, when not on its way: its shop, a stop, or a station its new route left out;
export const standsAt = (g, train) => g.stations[train.state === 'shop' ? train.builtAt : train.at ?? stopStation(train, train.stopIdx)];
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
export function refitTrain(g, train, { route, cars, stops, next = null }) {
  const plan = simplifyPlan(planOf(cars, route ?? stops)), bad = planProblem(g, plan);
  if (bad) return { ok: false, error: bad };
  const added = Math.max(0, carsNeeded(plan) - ownedCars(train));
  if (added && !spend(g, added * CAR_PRICE, 'trains')) return { ok: false, error: 'Not enough cash for the new cars' };
  if (!same(plan.map(s => s.station), routeOf(train))) changeRoute(g, train, plan);
  else train.route = plan;
  changeHere(g, train);
  if (next != null && next >= 0 && next < plan.length) headFor(g, train, next);
  return { ok: true };
}
// Sent to stop k next: standing, it leaves for it; on its way, it goes there by the fastest way that reverses only at
// a station (no way there: it keeps to where it was heading).
function headFor(g, train, k) {
  if (train.state !== 'moving') { train.goTo = k; return; }
  if (k === train.nextIdx) return;
  const way = wayFrom(g, train, train.route[k].station);
  if (way) goOn(g, train, way.path, k);
}
// A train standing at a stop of its route (or new in its shop, for its first) takes the wagons that stop names now.
function changeHere(g, train) {
  if (train.state === 'moving' || (train.at != null && train.state !== 'shop')) return;
  const wanted = wagonsAt(train, train.state === 'shop' ? 0 : train.stopIdx);
  if (wanted && !same(wanted, carTypes(train))) changeCars(g, train, wanted, standsAt(g, train));
}

// The wagons a train is to leave stop k with (null only for a stop beyond its route).
const wagonsAt = (train, k) => train.route[k]?.wagons ?? null;
const same = (a, b) => a.length === b.length && a.every((x, k) => x === b[k]);

// New cars on a train at a station: loads in cars of a kind it keeps stay aboard, the rest go back on the platform.
function changeCars(g, train, cars, station) {
  const aboard = train.wagons.map(w => w.load).filter(Boolean);
  train.wagons = cars.map(type => { const k = aboard.findIndex(l => l.type === type); return { type, load: k < 0 ? null : aboard.splice(k, 1)[0] }; });
  for (const load of aboard) if (station) station.waiting[load.type] = Math.min(capFor(station, load.type), (station.waiting[load.type] ?? 0) + 1);
  priorityRefit(train, g);
}

// A new route for a train in service, taking over from where it is. Heading for (or standing at) a stop the new route
// also has: it carries on there, and along the new route from it. Otherwise: on its way, it turns for the stop of the
// new route nearest by rail from where it is; at a station, it leaves from there for that stop. A new train in its
// shop leaves for the new first stop.
function reroute(g, train, plan) {
  const old = routeOf(train), stops = plan.map(s => s.station);
  train.route = plan;
  if (train.state === 'shop') { train.stopIdx = 0; return; }
  const moving = train.state === 'moving';
  const cur = moving ? old[train.nextIdx] : train.at ?? old[train.stopIdx];
  const k = stops.indexOf(cur);
  if (k >= 0) { if (moving) { train.nextIdx = k; train.stopIdx = (k - 1 + stops.length) % stops.length; } else { train.stopIdx = k; delete train.at; } return; }
  if (!moving) { train.at = cur; train.stopIdx = 0; delete train.goTo; return; } // (departFrom leaves from there)
  if (!headOn(g, train, stops)) relocate(g, train, nearestByRail(g, train)[0]);
}

// A train on its way takes up a route anew from where it is: for the first of `first` (stop numbers) it can reach,
// else the stop it can reach soonest; never reversing on open track (wayFrom). Says if it found a way.
function headOn(g, train, stops, first = []) {
  for (const k of first) { const way = wayFrom(g, train, stops[k]); if (way) { goOn(g, train, way.path, k); return true; } }
  let best = null;
  stops.forEach((id, k) => { const way = wayFrom(g, train, id); if (way && (!best || way.len < best.len)) best = { ...way, k }; });
  if (best) goOn(g, train, best.path, best.k);
  return !!best;
}
// The way from a train on its way to a station: on to the end of the stretch it is on (the square it is heading
// into), then by rail, reversing only at a station, one it calls at or passes through. { path, len } (len: from where
// it is), or null.
function wayFrom(g, train, id) {
  const a = train.path[train.seg], b = train.path[train.seg + 1] ?? a;
  const dir = DIRS.findIndex(([dx, dy]) => dx === b[0] - a[0] && dy === b[1] - a[1]);
  const tiles = findTrainPath(g.world, { x: b[0], y: b[1], dir: dir < 0 ? undefined : dir }, g.stations[id], YOU, contestedFor(g));
  if (!tiles) return null;
  const path = b === a ? tiles : [a, ...tiles];
  return { path, len: lengthOf(path) - (b === a ? 0 : train.segPos) };
}
// on along a new path from where it is (the path starts at the square behind it), for stop k
function goOn(g, train, path, k) {
  const at = path.length > 1 && train.path ? train.segPos : 0;
  setPath(train, path, k);
  train.segPos = Math.min(at, train.lengths[0] ?? 0);
  train.stopIdx = (k - 1 + train.route.length) % train.route.length; // (the stop it last left, as the route shows it)
}
// Your stations by rail from a train on its way, nearest first (as the track lies now).
export function nearestByRail(g, train) {
  const a = train.path[train.seg], b = train.path[train.seg + 1] ?? a, f = train.lengths[train.seg] ? train.segPos / train.lengths[train.seg] : 0;
  const L = train.lengths[train.seg] ?? 0, mine = openStations(g).filter(s => s.owner === YOU);
  const far = s => {
    const d = [[a, f * L], [b, (1 - f) * L]].map(([[x, y], extra]) => { const n = trainPathLength(g.world, { x, y }, s, YOU); return n == null ? Infinity : n + extra; });
    return Math.min(...d);
  };
  return mine.map(s => ({ id: s.id, d: far(s) })).filter(x => x.d < Infinity).sort((p, q) => p.d - q.d).map(x => x.id);
}
// Put at a station (the track under it gone, or no way on it may take): out of sight there; from there it sets off
// as a new train would, if its route takes it anywhere (departFrom), and otherwise waits, out of sight, for one that
// does. No station at all: it waits where it is, out of sight.
function relocate(g, train, id) {
  train.path = null; train.state = 'stuck'; train.timer = 1; train.vanished = true;
  delete train.goTo;
  if (id != null) train.at = id;
}
// Track torn up (a rate war lost) on a train's way: under it, it is put at the station of yours that was nearest by
// rail before (`nearest`, as the track lay then); further on, it takes up its route anew from where it is, if it can.
export function trackLost(g, train, removed, nearest) {
  const { w } = g.world, gone = ([x, y]) => removed.has(y * w + x);
  const under = gone(train.path[train.seg]) || gone(train.path[train.seg + 1] ?? train.path[train.seg]);
  if (!under && headOn(g, train, routeOf(train), [train.nextIdx])) return;
  relocate(g, train, nearest.find(id => g.stations[id].owner === YOU && g.world.track[g.stations[id].y * w + g.stations[id].x]));
}

// Of a route's stops, the one nearest by rail from a place: { k, path } or null.
function nearestStop(g, from, stops) {
  let best = null;
  stops.forEach((id, k) => {
    const path = findTrainPath(g.world, from, g.stations[id], YOU, contestedFor(g));
    const len = path && lengthOf(path);
    if (path && (!best || len < best.len)) best = { k, path, len };
  });
  return best;
}
const lengthOf = path => path.slice(1).reduce((n, [x, y], k) => n + Math.hypot(x - path[k][0], y - path[k][1]), 0);
const contestedFor = g => new Set(g.rateWars.filter(w => w.owners[0] === YOU).map(w => g.stations[w.stations[1]]).map(s => s.y * g.world.w + s.x));
function setPath(train, path, nextIdx) {
  if (path.length < 2) path = [path[0], path[0]]; // (already there, as after turning at its station: it arrives at once)
  train.path = path;
  train.lengths = path.slice(1).map(([x, y], k) => Math.hypot(x - path[k][0], y - path[k][1]));
  train.pos = 0; train.seg = 0; train.segPos = 0;
  train.nextIdx = nextIdx;
  train.state = 'moving';
  delete train.vanished; // (on its way: in sight)
}

// Whether another railroad's station already serves a town this station serves.
function servedByOthers(g, station) {
  const near = (s, [x, y]) => Math.max(Math.abs(s.x - x), Math.abs(s.y - y)) <= s.radius;
  const towns = g.world.cities.filter(c => c.tiles.some(t => near(station, t)));
  return openStations(g).some(o => o.owner !== station.owner && towns.some(c => c.tiles.some(t => near(o, t))));
}

// A train's number is its id; trains are found by it, as retiring one leaves a gap.
export const trainById = (g, id) => g.trains.find(t => t.id === id) ?? null;

// Retire a train for good: it leaves service with its cargo, and costs nothing more.
export function retireTrain(g, train) {
  const k = g.trains.indexOf(train);
  if (k < 0) return { ok: false, error: 'No such train' };
  g.trains.splice(k, 1);
  return { ok: true };
}

// A new engine for a train: paid for in full, and the old one's wear goes with it.
export function replaceEngine(g, train, locoId) {
  const loco = availableLocos(g).find(l => l.id === locoId);
  if (!loco) return { ok: false, error: 'That locomotive is not yet available' };
  if (!spend(g, loco.price, 'trains')) return { ok: false, error: 'Not enough cash for a new engine' };
  train.loco = loco; train.wear = 0; train.built = g.date.year;
  if (!train.named) train.name = train.name.replace(/^(No\. \d+) .*$/, `$1 ${loco.name}`); // (a name of its own stays)
  return { ok: true };
}

// A name of the player's own for a train: spaces tidied, at most 32 characters, never empty.
export const TRAIN_NAME_MAX = 32;
export function renameTrain(g, train, name) {
  const tidy = String(name).replace(/\s+/g, ' ').trim().slice(0, TRAIN_NAME_MAX).trim();
  if (!tidy) return { ok: false, error: 'A train needs a name' };
  if (tidy !== train.name) { train.name = tidy; train.named = true; }
  return { ok: true };
}

// The one way a train's route changes (a refit, a station lost in a rate war): the new route (stops) takes over from
// where the train is (see reroute). A route of fewer than two stops leaves the train without one: it waits, empty,
// for a new route.
export function changeRoute(g, train, route) {
  const plan = planOf(null, route);
  if (plan.length >= 2) return reroute(g, train, plan);
  // no route left (fewer than two stops): it waits for a new one; on its way, put at the station nearest by rail, out
  // of sight (relocate)
  const nearest = train.state === 'moving' && train.path ? nearestByRail(g, train)[0] : null;
  train.route = plan; train.stopIdx = 0; train.state = 'stuck'; train.timer = 5; train.path = null;
  delete train.at; delete train.goTo;
  for (const w of train.wagons) w.load = null;
  if (nearest != null) relocate(g, train, nearest);
}

// A route without a station (lost in a rate war), as the train would have run it: a dropped stop's wagons go to the
// next stop (unless it names its own); the same station left side by side is merged (also the last into the first),
// keeping the wagons it leaves with; the first stop still names wagons.
export function routeWithout(route, id) {
  const out = [];
  let carry = null;
  for (const s of route) {
    if (s.station === id) { carry = s.wagons ?? carry; continue; }
    const wagons = s.wagons ?? carry, prev = out.at(-1);
    carry = null;
    if (prev?.station === s.station) prev.wagons = wagons ? [...wagons] : prev.wagons;
    else out.push({ station: s.station, wagons: wagons ? [...wagons] : null });
  }
  while (out.length > 1 && out.at(-1).station === out[0].station) { const last = out.pop(); carry = last.wagons ?? carry; }
  if (out.length && !out[0].wagons) out[0].wagons = [...(carry ?? leavesWith(route, route.length - 1))];
  return out;
}

// Track under a train on its way has gone (a rate war): it finds a way on from where it is, to the stop it was heading
// for, or else the nearest stop of its route. Standing on track that is gone, it can only be put at the stop of its
// route nearest as the crow flies, to set off from there.

// Can a load of `type` picked up at station `from` be delivered somewhere on this train's route?
const deliverable = (g, train, type, from) => routeOf(train).some(id => id !== from && g.stations[id].demand.has(type));

// What a route offers each cargo: { cargo: [{ from, to }] }, the pairs of stops where a load of it can be picked up
// (supplied there, or made there by a mill in the station's area) and delivered (another stop that wants it). Only
// cargo with at least one pair: the wagons that suit the route, as a train loads only what it can deliver.
export function routeCargo(g, stops) {
  const ids = [...new Set(stops)];
  const at = id => g.stations[id];
  const made = s => new Set((s.industries ?? []).map(i => INDUSTRY[g.world.industries[i].type].makes).filter(Boolean));
  const out = {};
  for (const from of ids) {
    const s = at(from), here = new Set([...Object.keys(s.supply).filter(k => s.supply[k] > 0), ...made(s)]);
    for (const k of here) for (const to of ids) if (to !== from && at(to).demand.has(k)) (out[k] ??= []).push({ from, to });
  }
  return out;
}

// Which wagons suit the wagons of stop k: cargo loaded there for another stop on the route. By kind: [{ from, to }].
export function stopCargo(g, route, k) {
  const stops = route.map(s => s.station), out = {};
  for (const [kind, pairs] of Object.entries(routeCargo(g, stops))) {
    const here = pairs.filter(p => p.from === stops[k]);
    if (here.length) out[kind] = here;
  }
  return out;
}

function loadCars(g, train, station) {
  // cargo that can't be delivered anywhere on the route goes back on the platform
  for (const w of train.wagons) {
    const load = w.load;
    if (!load || deliverable(g, train, load.type, load.from)) continue;
    station.waiting[load.type] = Math.min(capFor(station, load.type), (station.waiting[load.type] ?? 0) + 1);
    w.load = null;
  }
  train.wagons.forEach(w => {
    const { type } = w;
    if (w.load) return;
    if ((station.waiting[type] ?? 0) >= 1 && deliverable(g, train, type, station.id)) {
      station.waiting[type] -= 1;
      w.load = { type, from: station.id, loadedDay: g.day };
      credit(g, station, type);
      station.traffic++;
    }
  });
}

function unloadCars(g, train, station) {
  let earned = 0;
  train.wagons.forEach(w => {
    const load = w.load;
    if (!load || load.from === station.id || !station.demand.has(load.type)) return;
    const fare = deliveryRevenue(g, station, load);
    earned += fare;
    // what each of your stations has earned you: half a fare where a load is picked up, half where delivered
    for (const s of [station, g.stations[load.from]]) if (s?.owner === YOU) s.earned = (s.earned ?? 0) + fare / 2;
    w.load = null;
    train.delivered++;
    station.traffic++;
    if (load.type === 'passengers' || load.type === 'mail') credit(g, station, load.type);
    convertDelivery(g, station, load.type);
  });
  return earned;
}

// Routes between stations are reused until the track changes.
function trainRoute(g, from, to) {
  if (g.routeCache.version !== g.trackVersion) { g.routeCache.clear(); g.routeCache.version = g.trackVersion; }
  const key = `${from.id}>${to.id}`;
  if (!g.routeCache.has(key)) {
    // a station you are fighting a rate war for is on the defender's ground, but your trains may run in
    g.routeCache.set(key, findTrainPath(g.world, from, to, YOU, contestedFor(g)));
  }
  return g.routeCache.get(key);
}

function departFrom(g, train) {
  // a new train leaves its engine shop for its first stop
  const fromShop = train.state === 'shop';
  if (train.at != null && !fromShop) { // (at a station its new route left out: for the nearest stop of it)
    const best = nearestStop(g, g.stations[train.at], routeOf(train));
    if (best) { delete train.at; setPath(train, best.path, best.k); train.warned = false; return; }
    train.state = 'stuck'; train.timer = 5;
    return;
  }
  const here = standsAt(g, train), nextIdx = stopNext(train);
  delete train.goTo;
  const next = g.stations[stopStation(train, nextIdx)];
  const path = trainRoute(g, here, next);
  if (!path) {
    train.state = fromShop ? 'shop' : 'stuck'; train.timer = 5; // (a new train keeps trying from its shop)
    if (!train.warned) announce(g, `${train.name} cannot reach ${next.name}`, 'The line is not connected.', 'warning');
    train.warned = true;
    return;
  }
  train.warned = false;
  setPath(train, path, nextIdx);
}

function arrive(g, train) {
  train.stopIdx = train.nextIdx;
  const station = g.stations[stopStation(train, train.stopIdx)];
  if (station.improvements.some(id => IMPROVEMENTS[id].maintains)) train.serviced = true;
  const earned = unloadCars(g, train, station);
  // a priority shipment it carries is delivered (or left here) before it changes wagons; then picked up with the
  // wagons it leaves with
  priorityAt(g, train, station);
  const wanted = wagonsAt(train, train.stopIdx);
  if (wanted && !same(wanted, carTypes(train))) changeCars(g, train, wanted, station); // (after delivering)
  priorityAt(g, train, station);
  train.revenueYear += earned; train.revenueTotal += earned; train.lastTrip = earned;
  g.cash += earned; g.revenueTotal += earned; g.ledger.revenue += earned;
  if (!station.visited) {
    station.visited = true;
    // news only when it is the town's first railway: not at a competitor's station (yours call there only
    // in a rate war), nor where a competitor's trains already call
    if (station.owner === YOU && !servedByOthers(g, station)) announce(g, `First train arrives in ${station.name}!`,
      `Crowds cheer as the ${train.loco.name} steams into town. Revenue: ${cash(g, earned)}.`, 'first');
  }
  if (earned) train.lastEarned = { amount: earned, day: g.day };
  train.state = 'loading'; train.timer = loadDays(g, station); train.path = null;
}

export function stepTrain(g, train, dt) {
  if (train.route.length < 2) { train.state = 'stuck'; return; } // no route: waits for a new one
  if (train.state === 'loading' || train.state === 'stuck' || train.state === 'shop') {
    train.timer -= dt;
    if (train.timer > 0) return;
    // loaded as it leaves; a priority shipment too (also one it did not find on arriving: a new train built where it
    // waits, a shipment offered while it stood there, a car fitted there)
    if (train.state === 'loading') { const here = standsAt(g, train); loadCars(g, train, here); priorityAt(g, train, here); }
    departFrom(g, train);
    return;
  }
  let budget = dt;
  while (budget > 0 && train.state === 'moving') {
    const [x, y] = train.path[train.seg + 1];
    const speed = trainSpeed(train, g.world.terrain[y * g.world.w + x], g.scenario);
    const left = train.lengths[train.seg] - train.segPos;
    const can = speed * budget;
    if (can < left) { train.segPos += can; budget = 0; }
    else {
      budget -= left / speed;
      train.seg++; train.segPos = 0;
      if (train.seg >= train.lengths.length) arrive(g, train);
    }
  }
  if (train.state === 'moving') train.pos = train.seg + train.segPos / train.lengths[train.seg];
}

// A train's maintenance this year (a quarter if it has called at a shop).
export function trainMaintenance(g, t) {
  const full = t.loco.upkeep + ownedCars(t) * CAR_UPKEEP + t.wear;
  return Math.round(t.serviced ? full * SERVICED_SHARE : full);
}
// cash less bonds, plus the stock the railroad holds in other railroads at what it would fetch.
// Its own (treasury) stock is not an asset: counting it would count the railroad twice.
// Book value (net worth): what a railroad owns less what it owes. Track, stations and trains count at
// what they cost, as in the original's balance sheet, for as long as the railroad still has them: what is
// retired, replaced, torn up or lost is written off. Stock in other railroads counts at what selling it
// would fetch; its own (treasury) stock not at all.
export const trainBookValue = t => t.loco.price + ownedCars(t) * CAR_PRICE;
// How full a train's wagons are, per wagon type (in consist order) and in total.
export function loadByType(train) {
  const pct = (full, cars) => (cars ? Math.round((100 * full) / cars) : 0);
  const byType = new Map();
  train.wagons.forEach(({ type, load }) => {
    const t = byType.get(type) ?? { type, cars: 0, full: 0 };
    t.cars++;
    if (load) t.full++;
    byType.set(type, t);
  });
  const types = [...byType.values()].map(t => ({ ...t, percent: pct(t.full, t.cars) }));
  const full = types.reduce((n, t) => n + t.full, 0);
  return { types, cars: train.wagons.length, full, percent: pct(full, train.wagons.length) };
}
