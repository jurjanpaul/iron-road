// Robot players, for weighing the game's numbers: honest games (no cash top-ups), played through the game's own modules,
// by players of several skills. A policy says how clever a robot is. Used by play.mjs and one.mjs; what they are for,
// and what was found with them: NOTES.md, Balance.
// BALANCE_SRC: the folder of the game's source to play (default: this repository's src; a copy with other numbers:
// variant.mjs).
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const SRC = pathToFileURL(resolve(process.env.BALANCE_SRC ?? new URL('../../src', import.meta.url).pathname)).href;
const api = await import(`${SRC}/game.js`);
const { findBuildPath, pathTime } = await import(`${SRC}/track.js`);
const { catchment, CARGO, revenueFor } = await import(`${SRC}/economy.js`);
const { buyShares, floatOf } = await import(`${SRC}/stocks.js`);
const { distance } = await import(`${SRC}/grid.js`);
const { T } = await import(`${SRC}/world.js`);

const { createGame, advance, placeStation, layTrack, buyTrain, availableLocos, canPlaceStation, trackCost, upgradeStation, buyImprovement,
  issueBond, repayBond, canIssueBond, nextBondRate, bookValue, townOffer, acceptTownOffer, replaceEngine, retireTrain, trainSpeed, STATION_TYPES, stationsOf } = api;
const YOU = 0;

const BASE = { tick: 30, start: 'pair', pick: 'roi', minDist: 6, maxDist: 20, cars: 3, engine: 'value', trains: 'waiting', maxPerLine: 5, reserve: 60000, look: 8, needRoi: 0.2, perTick: 3,
  type: 'bySize', bonds: false, maxBonds: 0, upgrade: false, improve: false, replace: false, freight: false, buyback: false, offers: true, priority: false, maxLines: 0, only: 0 };
export const POLICIES = {
  // builds one line and then only watches
  passive: { tick: 90, start: 'biggest', pick: 'nearest', minDist: 5, maxDist: 14, cars: 2, engine: 'cheapest', trains: 'one', maxPerLine: 1, reserve: 150000, type: 'depot', maxLines: 1 },
  // builds where it shouldn't: from a village to far villages, overloaded trains, twice a year
  clumsy: { tick: 180, start: 'village', pick: 'nearest', minDist: 10, maxDist: 30, cars: 5, engine: 'cheapest', trains: 'one', maxPerLine: 1, reserve: 50000, type: 'depot', only: 1 },
  // a first-time player who reads nothing: starts in the biggest town, builds to the nearest town whatever its size,
  // one small train a line, looks in four times a year, never borrows more, never upgrades or replaces
  novice: { tick: 90, start: 'biggest', pick: 'nearest', minDist: 5, maxDist: 14, cars: 2, engine: 'cheapest', trains: 'one', maxPerLine: 1, reserve: 150000, type: 'depot' },
  // a beginner with some sense: of the nearest towns the biggest, a second train where cargo piles up, a new engine
  // for a worn-out one; no bonds, no upgrades; looks in every two months
  beginner: { tick: 60, start: 'biggest', pick: 'bigNear', minDist: 5, maxDist: 16, cars: 2, engine: 'value', trains: 'waiting', maxPerLine: 2, reserve: 100000, type: 'depot', replace: 'worn', perTick: 1 },
  // someone who has read the Help: picks paying pairs of towns, stations for towns, adds trains where cargo waits,
  // a bond when a good line is out of reach, a new engine now and then; delivers priority shipments
  average: { bonds: true, maxBonds: 2, upgrade: true, replace: true, priority: true },
  // someone who knows the numbers: the right number of trains at once, long lines, terminals, improvements, freight
  // where it pays, bonds while cheap, half the stock in the treasury
  expert: { tick: 15, minDist: 8, maxDist: 36, cars: 4, engine: 'best', trains: 'computed', maxPerLine: 10, reserve: 20000, type: 'bigBySize',
    bonds: true, maxBonds: 4, upgrade: true, improve: true, replace: true, freight: true, buyback: true, offers: false, priority: true },
};
const TYPES = { depot: () => 'depot', bySize: size => (size >= 2 ? 'station' : 'depot'), bigBySize: size => (size >= 3 ? 'terminal' : size >= 2 ? 'station' : 'depot') };
// a policy by name, with changes: "expert+maxPerLine=1+maxDist=14"
export function policyOf(spec) {
  const [name, ...changes] = spec.split('+');
  const policy = { ...BASE, ...POLICIES[name] };
  for (const change of changes) { const [key, value] = change.split('='); policy[key] = value === 'true' ? true : value === 'false' ? false : isNaN(+value) ? value : +value; }
  return policy;
}

// ---------- reading the map as a player would ----------
const yearOf = game => game.date.year + game.date.month / 12;
// the best site for a station of this radius serving (x, y): the free square nearby whose area supplies most
function bestSite(game, at, radius, reach = 2) {
  let best = null;
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    const x = at.x + dx, y = at.y + dy;
    if (x < 1 || y < 1 || x >= game.world.w - 1 || y >= game.world.h - 1 || !canPlaceStation(game, x, y)) continue;
    const area = catchment(game.world, x, y, radius);
    const worth = Object.entries(area.supply).reduce((sum, [kind, amount]) => sum + amount * CARGO[kind].perTile, 0) - 0.01 * Math.hypot(dx, dy);
    if (!best || worth > best.worth) best = { x, y, worth, area };
  }
  return best;
}
// loads a month that could go between two areas, by kind, each way
function traffic(areaA, areaB) {
  const out = {};
  for (const [from, to] of [[areaA, areaB], [areaB, areaA]]) for (const [kind, amount] of Object.entries(from.supply)) if (to.demand.has(kind)) out[kind] = (out[kind] ?? 0) + amount;
  return out;
}
const speedOf = (game, loco, cars) => trainSpeed({ loco, wagons: Array(cars).fill(0) }, T.CLEAR, game.scenario);
function pickLoco(game, policy, cars) {
  const locos = availableLocos(game);
  if (policy.engine === 'cheapest') return locos.reduce((a, b) => (b.price < a.price ? b : a));
  const fastest = locos.reduce((a, b) => (speedOf(game, b, cars) > speedOf(game, a, cars) ? b : a));
  if (policy.engine === 'best') return fastest;
  return locos.reduce((a, b) => (speedOf(game, b, cars) / (b.price + 5000 * cars) > speedOf(game, a, cars) / (a.price + 5000 * cars) ? b : a)); // speed for money
}
// the wagons for a line: its kinds of cargo in proportion to what there is to carry
function wagonsFor(loads, cars) {
  const kinds = Object.entries(loads).sort((a, b) => b[1] * CARGO[b[0]].perTile - a[1] * CARGO[a[0]].perTile).slice(0, cars);
  if (!kinds.length) return [];
  const wagons = kinds.map(([kind]) => kind), share = kind => wagons.filter(w => w === kind).length;
  while (wagons.length < cars) wagons.push(kinds.reduce((a, b) => (b[1] / share(b[0]) > a[1] / share(a[0]) ? b : a))[0]);
  return wagons.sort();
}
// what a line would bring in a year, and what it takes: an estimate as a player with the Help open could make
function estimate(game, policy, areaA, areaB, straight, pathLen, shareA = 1) {
  const loads = traffic({ supply: Object.fromEntries(Object.entries(areaA.supply).map(([k, v]) => [k, v * shareA])), demand: areaA.demand }, areaB);
  const cars = Math.min(policy.cars, Math.max(1, Object.keys(loads).length + 1));
  const loco = pickLoco(game, policy, cars), speed = speedOf(game, loco, cars);
  const days = pathLen / speed;
  const revenue = Object.entries(loads).reduce((sum, [kind, amount]) => sum + amount * 12 * revenueFor(kind, straight, days, yearOf(game), game.startYear, game.scenario.fares ?? 1), 0);
  const yearLoads = Object.values(loads).reduce((a, b) => a + b, 0) * 12;
  const perTrain = (360 / (2 * (days + 2))) * 2 * cars * 0.8; // loads a train carries in a year, wagons four fifths full
  const trains = Math.max(1, Math.min(policy.maxPerLine, Math.ceil(yearLoads / perTrain)));
  return { loads, cars, loco, revenue: Math.min(revenue, (trains * perTrain / Math.max(1, yearLoads)) * revenue), trains, trainCost: loco.price + 5000 * cars, upkeep: trains * (loco.upkeep + api.CAR_UPKEEP * cars) };
}

// ---------- one game ----------
export function play({ map, vary, years, policy: spec, trace = false, stopCash = Infinity }) {
  const policy = policyOf(spec), typeFor = TYPES[policy.type], game = createGame({ map, vary, company: `${spec.split('+')[0]} & Co` }), { world } = game;
  const lines = []; // { a, b, trains: [], wagons, want, lastTrain }
  const stats = { waitMonths: 0, idleMonths: 0, built: 0, bondsIssued: 0, firstRevenueDay: null, offers: 0, lost: 0, prioOffered: 0, prioTried: 0, prioFees: 0, prioCost: 0 };
  const year = { lines: 0, trains: 0 }; // this year's purchases
  const served = new Set(); // towns with a station of mine
  const tried = new Map(); // candidate → day it failed (not asked again for a while)
  const log = (...args) => { if (trace) console.log(`${game.date.year}-${game.date.month + 1}`, ...args); };
  const mine = () => stationsOf(game, YOU);
  const radiusFor = size => STATION_TYPES[typeFor(size)].radius;
  const prio = { since: null, train: null, asked: false };

  function openStation(site, size) {
    const placed = placeStation(game, site.x, site.y);
    if (!placed.ok) return null;
    const station = placed.station, want = typeFor(size);
    while (station.type !== want && game.cash > 30000 && upgradeStation(game, station.id).ok);
    station.cities.forEach(id => served.add(id));
    const offer = townOffer(game, station);
    if (offer) { stats.offers++; if (policy.offers) acceptTownOffer(game, offer); }
    return station;
  }
  function addTrain(line) {
    const loco = pickLoco(game, policy, line.wagons.length);
    const bought = buyTrain(game, loco.id, line.wagons, [line.a, line.b]);
    if (bought.ok) { line.trains.push(bought.train.id); line.lastTrain = game.day; year.trains++; }
    return bought.ok;
  }
  // candidates: a new station (at a town, or for the expert an industry) joined to one of mine
  function candidates() {
    if (policy.maxLines && lines.length >= policy.maxLines) return [];
    const out = [], stations = mine();
    const targets = [...world.cities.filter(city => !served.has(city.id) && (!policy.only || city.size <= policy.only)).map(city => ({ key: `c${city.id}`, at: city, size: city.size, radius: radiusFor(city.size) })),
      ...(policy.freight ? world.industries.filter(ind => !ind.place && !stations.some(s => s.industries.includes(ind.id))).map(ind => ({ key: `i${ind.id}`, at: ind, size: 1, radius: 2, reach: 1 })) : [])];
    for (const target of targets) {
      const near = stations.map(station => ({ station, d: distance(station, target.at) })).filter(({ d }) => d >= policy.minDist && d <= policy.maxDist).sort((a, b) => a.d - b.d).slice(0, policy.pick === 'roi' ? 3 : 1);
      for (const { station, d } of near) {
        const key = `${target.key}-${station.id}`;
        if ((tried.get(key) ?? -1e9) > game.day - 720) continue;
        const weight = (target.at.tiles?.length ?? 2) * (0.6 + 0.2 * target.size);
        out.push({ key, target, station, d, quick: policy.pick === 'roi' ? (weight * Math.min(d, 24)) / (d * 5500 + 60000) : -d });
      }
    }
    out.sort((a, b) => b.quick - a.quick);
    if (policy.pick === 'nearest') return out.slice(0, 2);
    if (policy.pick === 'bigNear') return out.slice(0, 4).sort((a, b) => b.target.size - a.target.size || a.d - b.d).slice(0, 2); // of the nearest four, the biggest
    return out.slice(0, policy.look);
  }
  function assess(cand) {
    const site = bestSite(game, cand.target.at, cand.target.radius, cand.target.reach ?? 2);
    if (!site) return null;
    const path = findBuildPath(world, cand.station, site, YOU, { reuse: true });
    if (!path) return null;
    const from = cand.station, share = 1 / (1 + lines.filter(line => line.a === from.id || line.b === from.id).length);
    const est = estimate(game, policy, { supply: from.supply, demand: from.demand }, site.area, distance(from, site), pathTime(world, path.tiles), share);
    const stationCost = STATION_TYPES[typeFor(cand.target.size)].cost;
    const cost = trackCost(game, path) + stationCost + est.trains * est.trainCost;
    const net = est.revenue - est.upkeep - path.tiles.length * api.TRACK_UPKEEP - STATION_TYPES[typeFor(cand.target.size)].upkeep;
    return { ...cand, site, path, est, cost, first: trackCost(game, path) + stationCost + est.trainCost, net, roi: net / cost };
  }
  function build(plan) {
    const laid = layTrack(game, plan.path);
    if (!laid.ok) { tried.set(plan.key, game.day); return false; }
    const station = openStation(plan.site, plan.target.size);
    if (!station) { tried.set(plan.key, game.day); return false; }
    const loads = traffic({ supply: plan.station.supply, demand: plan.station.demand }, { supply: station.supply, demand: station.demand });
    const wagons = wagonsFor(loads, plan.est.cars);
    if (!wagons.length) { tried.set(plan.key, game.day); return false; }
    const line = { a: plan.station.id, b: station.id, trains: [], wagons, want: policy.trains === 'computed' ? plan.est.trains : 1, lastTrain: game.day };
    lines.push(line); stats.built++; year.lines++;
    addTrain(line);
    log('line', plan.station.name, '→', station.name, 'd', Math.round(distance(plan.station, station)), 'cost', Math.round(plan.cost / 1000), 'k est rev', Math.round(plan.est.revenue / 1000), 'k roi', plan.roi.toFixed(2), wagons.join('+'), 'trains', plan.est.trains);
    return true;
  }
  function start() {
    const towns = [...world.cities].sort((a, b) => b.size - a.size || b.tiles.length - a.tiles.length);
    let best = null;
    const firsts = policy.start === 'biggest' ? towns.slice(0, 5) : policy.start === 'village' ? towns.filter(town => town.size === 1).slice(vary % 7, (vary % 7) + 3) : towns.filter(town => town.size >= 2).slice(0, 40);
    for (const town of firsts) {
      if (best && policy.start !== 'pair') break; // (the biggest town that has a neighbour to build to)
      const siteA = bestSite(game, town, radiusFor(town.size));
      if (!siteA) continue;
      const within = world.cities.filter(other => other !== town && (!policy.only || other.size <= policy.only) && distance(other, town) >= policy.minDist && distance(other, town) <= policy.maxDist);
      const byNear = [...within].sort((a, b) => distance(a, town) - distance(b, town));
      const others = policy.pick === 'nearest' ? byNear.slice(0, 1) : policy.pick === 'bigNear' ? byNear.slice(0, 4).sort((a, b) => b.size - a.size).slice(0, 1)
        : within.sort((a, b) => b.size * distance(b, town) - a.size * distance(a, town)).slice(0, 6);
      for (const other of others) {
        const siteB = bestSite(game, other, radiusFor(other.size));
        if (!siteB) continue;
        const path = findBuildPath(world, siteA, siteB, YOU, { reuse: true });
        if (!path) continue;
        const est = estimate(game, policy, siteA.area, siteB.area, distance(siteA, siteB), pathTime(world, path.tiles));
        const cost = trackCost(game, path) + STATION_TYPES[typeFor(town.size)].cost + STATION_TYPES[typeFor(other.size)].cost + est.trains * est.trainCost;
        if (cost > game.cash * 0.9) continue;
        const roi = (est.revenue - est.upkeep) / cost;
        if (!best || roi > best.roi) best = { town, other, siteA, siteB, path, est, cost, roi };
      }
    }
    if (!best) return false;
    const first = openStation(best.siteA, best.town.size);
    build({ key: 'start', station: first, site: best.siteB, target: { size: best.other.size }, path: best.path, est: best.est, cost: best.cost, roi: best.roi });
    return true;
  }
  function runTrains() {
    for (const line of lines) {
      const a = game.stations[line.a], b = game.stations[line.b];
      if (a.owner !== YOU || b.owner !== YOU) continue;
      line.trains = line.trains.filter(id => game.trains.some(train => train.id === id));
      if (line.trains.length >= policy.maxPerLine) continue;
      const cost = pickLoco(game, policy, line.wagons.length).price + 5000 * line.wagons.length;
      if (game.cash < cost + policy.reserve) continue;
      if (policy.trains === 'computed' && line.trains.length < line.want) { addTrain(line); continue; }
      if (policy.trains === 'one') { if (!line.trains.length) addTrain(line); continue; }
      // where cargo piles up (most of what the platform holds) a train is short
      const waiting = Math.max(...[a, b].map(station => Math.max(...line.wagons.map(kind => station.waiting[kind] ?? 0))));
      if (waiting >= 11 && game.day - line.lastTrain >= 60) addTrain(line);
    }
  }
  function upkeepWork() {
    if (policy.upgrade) for (const station of mine()) {
      const next = api.nextStationType(station);
      if (!next) continue;
      const cost = STATION_TYPES[next].cost - STATION_TYPES[station.type].cost;
      if (game.cash < cost + policy.reserve) continue;
      const now = station.supply.passengers ?? 0, then = catchment(world, station.x, station.y, STATION_TYPES[next].radius).supply.passengers ?? 0;
      if (then >= now * 1.25 && then - now >= 1) { upgradeStation(game, station.id); log('upgrade', station.name, next); }
    }
    if (policy.replace) for (const train of game.trains) {
      if (train.id === prio.train) continue;
      const loco = pickLoco(game, policy, train.wagons.length);
      if (game.cash < loco.price + policy.reserve * 2) continue;
      const faster = loco.id !== train.loco.id && speedOf(game, loco, train.wagons.length) >= speedOf(game, train.loco, train.wagons.length) * 1.25;
      if ((policy.replace !== 'worn' && faster) || train.wear >= 4000) replaceEngine(game, train, loco.id);
    }
    if (policy.improve) for (const station of mine()) {
      const yearly = station.earnedLastYear ?? 0;
      const buy = (id, need) => { if (!station.improvements.includes(id) && yearly >= need && game.cash > api.IMPROVEMENTS[id].cost + policy.reserve) { buyImprovement(game, station.id, id); log('improve', station.name, id); } };
      buy('postoffice', 170000); buy('restaurant', 175000); buy('hotel', 260000);
      const shops = train => api.routeOf(train).some(id => game.stations[id].improvements.some(imp => api.IMPROVEMENTS[imp].maintains));
      if (game.trains.filter(train => api.routeOf(train).includes(station.id) && !shops(train)).length >= 3 && game.cash > 25000 + policy.reserve) buyImprovement(game, station.id, 'maintshop');
    }
  }
  // a priority shipment: a train of its own for it (one wagon), retired when it is over
  function priorityWork() {
    const shipment = game.priority;
    if (!shipment) {
      if (prio.train != null) { const train = game.trains.find(t => t.id === prio.train); if (train) retireTrain(game, train); prio.train = null; }
      return;
    }
    if (shipment.since !== prio.since) { prio.since = shipment.since; stats.prioOffered++; prio.asked = false; }
    if (!policy.priority || prio.asked) return;
    const loco = pickLoco(game, { engine: 'value' }, 1);
    prio.asked = true;
    if (game.cash < loco.price + 5000 || shipment.fee < 1.5 * (loco.price + 5000)) return; // (not worth a train of its own)
    const bought = buyTrain(game, loco.id, [shipment.cargo], [shipment.from, shipment.to]);
    if (bought.ok) { prio.train = bought.train.id; stats.prioTried++; stats.prioCost += loco.price + 5000; log('priority', shipment.cargo, Math.round(shipment.fee / 1000), 'k', Math.round(distance(game.stations[shipment.from], game.stations[shipment.to])), 'squares'); }
  }
  function money() {
    if (policy.buyback) {
      // half the stock in the treasury: no board can throw you out, no rival take you over
      while ((game.stock.holders[YOU] ?? 0) * 2 < game.stock.shares && floatOf(game.stock) >= 10000 && game.cash > game.stock.price * 11000 + 400000) if (!buyShares(game, YOU, YOU).ok) break;
    }
    while (game.bondList.length && game.cash > 500000 + 600000 + policy.reserve) if (!repayBond(game).ok) break;
  }
  function expand() {
    const plans = candidates().map(cand => { const plan = assess(cand); if (!plan || (policy.pick === 'roi' && plan.roi < policy.needRoi)) tried.set(cand.key, game.day); return plan; }).filter(Boolean);
    if (!plans.length) { stats.idleMonths += policy.tick / 30; return; }
    if (policy.pick === 'roi') plans.sort((a, b) => b.roi - a.roi);
    const need = policy.pick === 'roi' ? policy.needRoi : -1; // (a line that pays for itself in five years or less)
    let built = 0;
    for (const plan of plans) {
      if (built >= policy.perTick) break;
      if (plan.roi < need) break;
      if (game.cash < plan.first + policy.reserve) {
        if (policy.bonds && built === 0 && plan.roi > 0.3 && game.bondList.length < policy.maxBonds && canIssueBond(game) && nextBondRate(game) <= 0.07 && game.cash + 500000 >= plan.first + policy.reserve) { issueBond(game); stats.bondsIssued++; log('bond', nextBondRate(game)); }
        else { if (built === 0) stats.waitMonths += policy.tick / 30; break; }
      }
      if (build(plan)) built++; else continue;
      if (policy.pick !== 'roi') break;
    }
  }

  const yearly = [];
  const startYear = game.date.year;
  let lastReport = 0;
  for (let day = 0; day < 360 * years && !game.over && game.cash < stopCash; day += policy.tick) {
    if (!mine().length) { if (day === 0 || policy.tick <= 30 || day % 90 === 0) start(); }
    else { priorityWork(); runTrains(); upkeepWork(); expand(); money(); }
    const stationsBefore = mine().length;
    advance(game, policy.tick);
    if (mine().length < stationsBefore) stats.lost += stationsBefore - mine().length;
    if (stats.firstRevenueDay == null && game.revenueTotal > 0) stats.firstRevenueDay = game.day;
    while (game.reports.length > lastReport) {
      const report = game.reports[lastReport++];
      for (const station of game.stations) { station.earnedLastYear = (station.earned ?? 0) - (station.earnedBefore ?? 0); station.earnedBefore = station.earned ?? 0; }
      const rivals = game.rivals.filter(rival => rival.active).map(rival => ({ value: Math.round(bookValue(game, rival.id)), price: +rival.stock.price.toFixed(2), stations: stationsOf(game, rival.id).length, cash: Math.round(rival.cash) }));
      stats.prioFees += report.other ?? 0;
      yearly.push({ year: report.year, n: report.year - startYear + 1, revenue: Math.round(report.revenue), other: Math.round(report.other ?? 0), costs: Math.round(report.trainMaint + report.trackMaint + report.stationMaint), interest: Math.round(report.interest),
        net: Math.round(report.net), cash: Math.round(report.cash), bonds: report.bonds, book: Math.round(bookValue(game)), price: +game.stock.price.toFixed(2), shares: game.stock.shares, own: game.stock.holders[YOU] ?? 0,
        mood: game.board.mood, trains: game.trains.length, stations: mine().length, towns: served.size, lines: lines.length, climate: game.economy.state,
        spent: Math.round((report.track ?? 0) + (report.stations ?? 0) + (report.trains ?? 0)), newLines: year.lines, newTrains: year.trains,
        rivals, rivalsEver: game.rivals.length, wars: game.rateWars.length });
      year.lines = 0; year.trains = 0;
    }
  }
  const reason = game.over ? String(game.over.reason ?? game.over.short ?? 'over') : null;
  return { map, vary, policy: spec, over: reason && (/thrown/.test(reason) ? 'board' : /rate war/.test(reason) ? 'ratewar' : /over|control|taken/.test(reason) ? 'takeover' : reason.slice(0, 40)),
    overYear: game.over ? game.date.year - startYear : null, yearly, stats, game };
}
