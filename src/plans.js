// Route plans: a train's route as stops, each the station it calls at and the wagons it leaves there with. What is
// wrong with one, one as it is saved (simplified), the wagons one needs, one without a station lost in a rate war,
// and the cargo that suits one. (No train is moved here: trains.js and ways.js.)
import { MAX_CARS, MAX_STOPS } from './rules.js';
import { callable } from './stations.js';
import { INDUSTRY } from './economy.js';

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
