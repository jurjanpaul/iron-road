// Rival railroads: companies with visible track and stations whose trains run unseen.
// Their earnings are simulated from the network they own; their presidents trade shares;
// and where two companies serve the same town, a rate war decides who keeps it.
import { newStock, buyShares, sellShares, floatOf, tender, tenderCost, fundamentalValue, controller, companies, BLOCK, BROKER_FEE, companyName } from './stocks.js';
import { trackCost, stationUpkeep, TRACK_UPKEEP, placeStation, layTrack, upgradeStation, setRoute, announce, rivalOf, stationsOf, canPlaceStation, trackSegments, MONTHS, tidyRoute } from './game.js';
import { findBuildPath, trainPathLength } from './track.js';
import { DIRS, opposite, turnOk } from './dirs.js';
import { NO_OWNER, YOU } from './world.js';
import { revenueFor } from './economy.js';
import { nextRandom } from './rng.js';
import { climate } from './climate.js';
import { GB } from './maps/gb.js';
import { cash } from './format.js';
import { distance, nearest } from './grid.js';
import { US } from './maps/us.js';
import { EU } from './maps/eu.js';
import { NL } from './maps/nl.js';

// Fictional companies and presidents for each map.
const RIVALS = {
  us: [
    { name: 'Allegheny Central', president: 'Cornelius Hale', color: 0x2f5fa8 },
    { name: 'Chesapeake & Western', president: 'Josiah Pembrook', color: 0x8a3a8a },
    { name: 'Mohawk Valley Line', president: 'Ezra Whitcombe', color: 0x2f8a6a },
  ],
  gb: [
    { name: 'Northern Counties Union', president: 'Sir Edmund Marlow', color: 0x2f5fa8 },
    { name: 'Western Valleys Railway', president: 'Thaddeus Grey', color: 0x8a3a8a },
    { name: 'Albion Midland Line', president: 'Lord Ashcombe', color: 0x2f8a6a },
  ],
  eu: [
    { name: 'Rhenish Continental', president: 'Baron Konrad von Elmshorn', color: 0x2f5fa8 },
    { name: 'Compagnie du Midi-Orient', president: 'Émile Duvernay', color: 0x8a3a8a },
    { name: 'Danube & Adriatic Line', president: 'Count Ferenc Szalay', color: 0x2f8a6a },
  ],
  nl: [
    { name: 'Hollandsche IJzeren Weg', president: 'Willem van der Hoeven', color: 0x2f5fa8 },
    { name: 'Rhijnsche Spoorweg', president: 'Jacob Schimmelpenninck', color: 0x8a3a8a },
    { name: 'Brabantsche Staatslijn', president: 'Pieter Verhagen', color: 0x2f8a6a },
  ],
};
export const rivalRoster = g => RIVALS[g.scenario?.id] ?? RIVALS.us;
const SPAWN_DAYS = [180, 720, 1440]; // rivals appear after six months, two years and four years
const LEVEL = { depot: 1, station: 2, terminal: 3 };

export function addRival(g, { cash = 1000000 } = {}) {
  const id = g.rivals.length + 1;
  const spec = rivalRoster(g)[(id - 1) % rivalRoster(g).length];
  const r = {
    id, name: spec.name, color: spec.color, active: true,
    president: { name: spec.president },
    cash, bonds: 500000, revenueYear: 0, costYear: 0,
    stock: newStock(),
  };
  g.rivals.push(r);
  return r;
}

// ---------- towns and sites ----------
// A station serves a town when its catchment covers any of the town's blocks.
export const servesTown = (g, s, cityId) =>
  g.world.cities[cityId].tiles.some(([x, y]) => Math.max(Math.abs(s.x - x), Math.abs(s.y - y)) <= s.radius);
const servedBy = (g, cityId, pred) => g.stations.some(s => pred(s) && servesTown(g, s, cityId));
const ownStations = (g, r) => stationsOf(g, r.id).filter(s => s.linked !== false);

// A spot for a depot in a town: as near its centre as possible, as long as the depot serves it.
function siteIn(g, city, owner) {
  const spots = [];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) spots.push({ x: city.x + dx, y: city.y + dy, d: Math.hypot(dx, dy) });
  const serves = p => city.tiles.some(([x, y]) => Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= 2);
  return spots.sort((a, b) => a.d - b.d).find(p => serves(p) && canPlaceStation(g, p.x, p.y, owner)) ?? null;
}

function spawn(g) {
  const next = g.rivals.length;
  if (next >= SPAWN_DAYS.length || g.day < SPAWN_DAYS[next]) return;
  const mine = stationsOf(g, YOU);
  const towns = g.world.cities
    .filter(c => !servedBy(g, c.id, () => true))
    .map(c => ({ c, far: mine.length ? Math.min(...mine.map(s => distance(s, c))) : 50 }))
    .filter(t => t.far >= 15)
    .sort((a, b) => b.c.size - a.c.size || b.far - a.far);
  const pick = towns[Math.floor(nextRandom(g) * Math.min(3, towns.length))];
  if (!pick) return;
  const r = addRival(g);
  const site = siteIn(g, pick.c, r.id);
  if (!site || !placeStation(g, site.x, site.y, r.id).ok) { g.rivals.pop(); return; }
  announce(g, `${r.name} chartered in ${pick.c.name}`, `${r.president.name} has founded a new railroad. Expect competition.`, 'rival');
}

// Twice a year a rival lays a line from its network to a promising town.
function expand(g, r) {
  const own = ownStations(g, r);
  if (!own.length) return;
  const cands = [];
  for (const c of g.world.cities) {
    if (own.some(s => servesTown(g, s, c.id))) continue;
    let from = null, d = Infinity;
    for (const s of own) { const e = distance(s, c); if (e < d) { d = e; from = s; } }
    if (d < 6 || d > 24) continue;
    const contested = servedBy(g, c.id, s => s.owner !== r.id);
    if (contested && nextRandom(g) > 0.3) continue; // only sometimes picks a fight
    cands.push({ c, from, score: c.size * 8 - d * 0.6 + (contested ? 4 : 0) + nextRandom(g) * 4 });
  }
  for (const { c, from } of cands.sort((a, b) => b.score - a.score).slice(0, 3)) {
    // a town a competitor already serves: build into its station and fight a rate war for it
    const theirs = nearest(g.stations.filter(s => s.owner !== r.id && isLive(g, s) && servesTown(g, s, c.id) && !warAt(g, s) && !warBan(g, s, r.id)), from);
    if (theirs) {
      const path = findBuildPath(g.world, from, theirs, r.id, { reuse: true });
      if (!path || trackCost(g, path) > r.cash * 0.8) continue;
      if (layTrack(g, path, r.id).ok) return;
      continue;
    }
    const site = siteIn(g, c, r.id);
    if (!site) continue;
    const path = findBuildPath(g.world, from, site, r.id, { reuse: true });
    if (!path || trackCost(g, path) + 25000 > r.cash * 0.8) continue;
    if (!layTrack(g, path, r.id).ok) continue;
    if (placeStation(g, site.x, site.y, r.id).ok) announce(g, `${r.name} reaches ${c.name}`, '', 'news');
    return;
  }
}

// Unseen trains: each station's goods earn their fare to the nearest station on the same network that takes them.
// A rival's unseen trains are modelled, not run: each month it carries a share of what its towns
// supply to the nearest of its stations that accepts it, and pays for trains, stations, track and bonds.
// Calibrated so a rival earns about what you would with one ordinary train per station on its network.
export const RIVAL_CARRY = 0.25;   // share of supply its trains carry
export const RIVAL_RUN = 3;        // running cost per load per square carried
export const RIVAL_TRAIN = 3000;   // yearly maintenance of the trains serving one station
// Distances over its own track between a rival's stations (Infinity where its track does not connect
// them), cached until the track or its stations change. Not part of the game state.
const NETS = new WeakMap();
const STOP_DELAY = 2; // squares' worth of time lost calling at a station on the way
function network(g, r) {
  const own = ownStations(g, r);
  const key = `${g.trackVersion}:${own.map(s => s.id).join(',')}`;
  let n = NETS.get(r);
  if (!n || n.key !== key) {
    // direct runs between each pair, then routes that call at stations on the way (a train may stop and
    // reverse there, as yours do), with a short delay for each stop
    const k = own.length, D = own.map(() => new Array(k).fill(Infinity));
    for (let i = 0; i < k; i++) { D[i][i] = 0; for (let j = i + 1; j < k; j++) D[i][j] = D[j][i] = trainPathLength(g.world, own[i], own[j], r.id) ?? Infinity; }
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
// stations accepting it pays best: paid by the distance between them, less the slower the route.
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

function earnings(g, r, controlled = false) {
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

// A rival railroad trades stock with its own cash, keeping a reserve for building:
// it defends itself when raided, buys its own stock cheap, and raids undervalued railroads.
function trade(g, r) {
  const me = String(r.id);
  const can = price => r.cash >= BLOCK * price * (1 + BROKER_FEE) + 300000;
  const ownTreasury = r.stock.holders[me] ?? 0;
  const half = r.stock.shares / 2;
  const boss = controller(r.stock);
  if (boss !== null && boss !== me) return; // a railroad controlled by another does not trade on its own
  const affords = cost => r.cash >= cost + 300000;
  // defend against a raider: buy back its own stock, or once the public has none, tender for the raider's
  const raider = Object.entries(r.stock.holders).filter(([who, n]) => who !== me && n >= r.stock.shares * 0.3).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (raider && ownTreasury <= half) {
    if (floatOf(r.stock) >= BLOCK) { if (can(r.stock.price)) { buyShares(g, r.id, r.id); return; } }
    else if (affords(tenderCost(r.stock, raider))) { tender(g, r.id, r.id, raider); return; }
  }
  if (nextRandom(g) > 0.25) return;
  const options = companies(g).map(c => ({ ...c, value: fundamentalValue(g, c.owner) / c.stock.price }));
  // the best bargain: its own stock (up to half) or another railroad's
  const target = options
    .filter(o => o.value > 1.15 && (o.owner !== r.id || ownTreasury < r.stock.shares / 2))
    .sort((a, b) => b.value - a.value)[0];
  if (target && floatOf(target.stock) >= BLOCK) { if (can(target.stock.price)) { buyShares(g, r.id, target.owner); return; } }
  else if (target && target.owner !== r.id) {
    // no public stock: tender for the holding that gives it control, the cheapest one if several do
    const mine = target.stock.holders[me] ?? 0;
    const holder = Object.entries(target.stock.holders).filter(([who, n]) => who !== me && mine <= half && mine + n > half)
      .sort((a, b) => a[1] - b[1])[0]?.[0];
    if (holder && affords(tenderCost(target.stock, holder))) { tender(g, r.id, target.owner, holder); return; }
  }
  const sell = options.find(o => o.owner !== r.id && (o.stock.holders[me] ?? 0) >= BLOCK && o.value < 0.7);
  if (sell) sellShares(g, r.id, sell.owner);
}

// ---------- rate wars ----------
const warPoints = s => LEVEL[s.type] + s.improvements.length * 0.5 + (s.owner === YOU ? s.traffic : s.service ?? 0) * 0.5;
const isLive = (g, s) => s.owner === YOU || rivalOf(g, s.owner)?.active;

// A rate war starts when a railroad lays track into a competitor's station. For a year both
// compete for the town; the better-served side wins it.
export const warAt = (g, station) => g.rateWars.find(w => w.stations[1] === station.id) ?? null;

// After losing a rate war, a railroad waits 18 months before it may start another over that station.
export const WAR_BAN_MONTHS = 18;
const monthIndex = g => g.date.year * 12 + g.date.month;
export const warBan = (g, station, owner) =>
  g.warBans.find(b => b.station === station.id && b.owner === owner && b.until > monthIndex(g)) ?? null;
export const banEnds = b => `${MONTHS[b.until % 12]} ${Math.floor(b.until / 12)}`;

export function startRateWar(g, station, challenger) {
  const near = nearest(stationsOf(g, challenger).filter(s => s.id !== station.id), station);
  const city = nearestCity(g, station);
  const w = { city: city.id, stations: [(near ?? station).id, station.id], owners: [challenger, station.owner], score: [0, 0], months: 0 };
  g.rateWars.push(w);
  announce(g, `Rate war in ${city.name}!`,
    `${companyName(g, challenger)} has built into ${companyName(g, station.owner)}’s ${station.name}. In a year the better-served railroad takes it; the loser’s line into it is torn up.`, 'ratewar');
  return w;
}

const nearestCity = (g, s) => nearest(g.world.cities, s);

// Tear up the loser's line(s) into a station: along each line out of it, up to the next station or
// junction, so that lines running elsewhere survive. A plain crossing of another line is passed through.
export function tearUpLines(g, station, loser) {
  const { world } = g, { w } = world;
  const idx = (x, y) => y * w + x;
  const removed = new Set(), cuts = [];
  const unlink = (x, y, d) => { // cut the link from (x,y) in direction d, both sides
    world.track[idx(x, y)] &= ~(1 << d);
    world.track[idx(x + DIRS[d][0], y + DIRS[d][1])] &= ~(1 << opposite(d));
    cuts.push(idx(x, y), idx(x + DIRS[d][0], y + DIRS[d][1]));
  };
  for (let d0 = 0; d0 < 8; d0++) {
    if (!(world.track[idx(station.x, station.y)] & (1 << d0))) continue;
    let px = station.x, py = station.y, came = d0;
    for (;;) {
      const x = px + DIRS[came][0], y = py + DIRS[came][1], i = idx(x, y);
      if (world.trackOwner[i] !== loser) {
        if (px === station.x && py === station.y) break; // the winner's own line: keep it
        unlink(px, py, came); break;
      }
      if (world.stationAt[i] >= 0) { unlink(px, py, came); break; }
      const bits = world.track[i], back = opposite(came);
      const dirs = [];
      for (let d = 0; d < 8; d++) if (bits & (1 << d) && d !== back) dirs.push(d);
      const onward = dirs.filter(d => turnOk(came, d));
      const rest = dirs.filter(d => !onward.includes(d));
      const joins = (a, b) => turnOk(opposite(a), b);
      const crossing = onward.length === 1 && rest.length > 0 && rest.every(r => !joins(r, back) && !joins(r, onward[0]));
      if (onward.length > 1 || (rest.length && !crossing)) { unlink(px, py, came); break; } // a junction
      if (crossing) { // keep the other line, take ours out of the tile (if that leaves a stub, it goes later)
        world.track[i] &= ~((1 << back) | (1 << onward[0]));
        world.track[idx(px, py)] &= ~(1 << came);
        cuts.push(i);
      } else {
        world.track[i] = 0; world.trackOwner[i] = NO_OWNER;
        world.track[idx(px, py)] &= ~(1 << came);
      }
      removed.add(i);
      if (!onward.length) break; // a dead end
      px = x; py = y; came = onward[0];
    }
  }
  for (const i of clearUp(g, loser, cuts)) removed.add(i);
  // the loser's own trains that were running over it start their routes afresh
  if (loser === 0 && removed.size) for (const t of g.trains) if (t.path?.some(([x, y]) => removed.has(idx(x, y))) && t.stops.length >= 2) setRoute(g, t, t.stops);
  g.trackVersion++;
  return removed.size;
}

// What a cut leaves behind goes too: stubs that now lead nowhere (followed back to where the line has
// somewhere to go), and any of the owner's track no longer joined to one of its stations.
function clearUp(g, owner, cuts) {
  const { world } = g, { w } = world;
  const links = i => [...Array(8).keys()].filter(d => world.track[i] & (1 << d));
  const next = (i, d) => i + DIRS[d][1] * w + DIRS[d][0];
  const removed = [], todo = [...cuts];
  const remove = i => { // its neighbours may be left as stubs in turn
    for (const d of links(i)) { const j = next(i, d); world.track[j] &= ~(1 << opposite(d)); todo.push(j); }
    world.track[i] = 0; world.trackOwner[i] = NO_OWNER; removed.push(i);
  };
  const plain = i => world.trackOwner[i] === owner && world.stationAt[i] < 0 && world.track[i];
  const stubs = () => { while (todo.length) { const i = todo.pop(); if (plain(i) && links(i).length <= 1) remove(i); } };
  stubs(); // from the cuts back
  // track cut off from all the owner's stations
  const reached = new Set();
  const stack = stationsOf(g, owner).map(s => s.y * w + s.x);
  stack.forEach(i => reached.add(i));
  while (stack.length) {
    const i = stack.pop();
    for (const d of links(i)) { const j = next(i, d); if (!reached.has(j) && world.trackOwner[j] === owner) { reached.add(j); stack.push(j); } }
  }
  for (let i = 0; i < world.track.length; i++) if (plain(i) && !reached.has(i)) remove(i);
  stubs();
  return removed;
}

function transfer(g, station, owner) {
  const was = station.owner;
  station.owner = owner;
  station.visited = true; // served by its former owner: its first train came long ago
  station.linked = owner === YOU ? undefined : false;
  g.world.trackOwner[station.y * g.world.w + station.x] = owner;
  g.trackVersion++;
  if (was === YOU) dropFromRoutes(g, station);
}

// Your trains stop calling at a station you no longer may use.
function dropFromRoutes(g, station) {
  for (const t of g.trains) {
    if (!t.stops.includes(station.id)) continue;
    const stops = tidyRoute(t.stops.filter(id => id !== station.id));
    if (stops.length >= 2) setRoute(g, t, stops);
    else {
      t.stops = stops; t.stopIdx = 0; t.state = 'stuck'; t.timer = 5; t.path = null;
      t.cargo = t.cargo.map(() => null);
      announce(g, `${t.name} has lost its route`, 'Give it a new route with “Change route & cars”.', 'warning');
    }
  }
}

// A rate war that ends before its year is out says so in the news, and why; if you were the challenger, your trains
// stop calling at the station you no longer may use.
export function endWar(g, w, why) {
  w.done = true;
  const b = g.stations[w.stations[1]];
  if (w.owners[0] === YOU && b.owner !== YOU) dropFromRoutes(g, b);
  announce(g, `The rate war in ${g.world.cities[w.city].name} is over`, why, 'ratewar');
}

function scoreRateWars(g) {
  for (const w of g.rateWars) {
    const b = g.stations[w.stations[1]], [challenger, defender] = w.owners;
    if (b.owner !== defender || !isLive(g, b)) {
      endWar(g, w, b.owner === challenger ? `${b.name} belongs to ${companyName(g, challenger)} now.` : `${b.name} has passed to ${companyName(g, b.owner) ?? 'another railroad'}.`);
      continue;
    }
    // the challenger fights from whichever of its stations is now nearest the disputed one (a station of its may have
    // changed hands, or a takeover brought it a nearer one)
    const a = nearest(stationsOf(g, challenger).filter(s => s.id !== b.id && isLive(g, s)), b);
    if (!a) { endWar(g, w, `${companyName(g, challenger)} has no station left to fight it from.`); continue; }
    w.stations[0] = a.id;
    // the challenger also scores for its trains' work at the contested station (only yours are counted there)
    w.score[0] += warPoints(a) + (w.owners[0] === YOU ? b.traffic * 0.5 : 0);
    w.score[1] += warPoints(b);
    w.months++;
    if (w.months < 12) continue;
    const win = w.score[0] >= w.score[1] ? 0 : 1;
    const winner = w.owners[win], loser = w.owners[1 - win];
    if (win === 0) transfer(g, b, winner);
    w.done = true;
    g.warBans = [...g.warBans.filter(x => x.until > monthIndex(g)), { station: b.id, owner: loser, until: monthIndex(g) + WAR_BAN_MONTHS }];
    if (loser === 0 && win === 1) dropFromRoutes(g, b); // your challenge failed: your trains no longer call there
    tearUpLines(g, b, loser);
    announce(g, `${companyName(g, winner)} wins the rate war in ${g.world.cities[w.city].name}`,
      win === 0 ? `${b.name} passes to ${companyName(g, winner)}; ${companyName(g, loser)}’s line into it is torn up.`
        : `${companyName(g, winner)} keeps ${b.name}; ${companyName(g, loser)}’s line into it is torn up.`, 'ratewar');
  }
  g.rateWars = g.rateWars.filter(w => !w.done);
}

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

function linkUp(g, r) {
  const plan = planLink(g, r);
  if (plan && trackCost(g, plan.path) < r.cash - 100000) layTrack(g, plan.path, r.id);
}

export function rivalsMonthly(g) {
  spawn(g);
  const month = Math.round(g.day / 30);
  for (const r of g.rivals.filter(x => x.active)) {
    const ctl = controlledBy(g, r.id);
    // under your control it builds only on your orders, and it is at peace with you
    if (ctl) {
      for (const w of g.rateWars.filter(w => w.owners.includes(0) && w.owners.includes(r.id)))
        endWar(g, w, `${g.company} now controls ${r.name}, so the two make peace; ${g.stations[w.stations[1]].name} stays ${companyName(g, w.owners[1])}’s.`);
      g.rateWars = g.rateWars.filter(w => !w.done);
    }
    else if ((month + r.id) % 6 === 0) expand(g, r); // a new town every six months, cash permitting
    else if ((month + r.id) % 3 === 1) linkUp(g, r); // and links its stations where that pays
    earnings(g, r, ctl);
    trade(g, r);
  }
  scoreRateWars(g);
  for (const s of g.stations) s.traffic = 0;
}

export function rivalsYearly(g) {
  for (const r of g.rivals.filter(x => x.active)) {
    r.revenueYear = 0; r.costYear = 0;
    // a prosperous rival enlarges a depot in its biggest town (not one you control: it acts on your orders)
    if (r.cash > 500000 && !controlledBy(g, r.id)) {
      const depot = ownStations(g, r).filter(s => s.type !== 'terminal').sort((a, b) => b.supply.passengers - a.supply.passengers)[0];
      if (depot) upgradeStation(g, depot.id, r.id);
    }
  }
}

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
  const yours = c => g.stations.some(s => s.owner === YOU && servesTown(g, s, c.id)); // never built into
  const all = g.world.cities.filter(c => c !== from && !yours(c))
    .map(city => ({ city, d: distance(city, from), miles: milesBetween(g.world, city, from), own: own.some(s => servesTown(g, s, city.id)) }))
    .sort((a, b) => a.d - b.d);
  return { near: all.slice(0, NEAR), far: all.slice(NEAR).filter(t => t.city.size >= 2 && t.miles <= FAR_MILES) };
}

export const controlledBy = (g, owner) => owner !== YOU && !!rivalOf(g, owner)?.active && controller(rivalOf(g, owner).stock) === String(YOU);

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
  const own = ownStations(g, r);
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
  if (g.stations.some(s => s.owner === YOU && servesTown(g, s, to))) return { ok: false, error: `${city.name} is yours already` };
  const theirs = g.stations.filter(s => s.owner !== r.id && s.owner !== YOU && isLive(g, s) && servesTown(g, s, to) && !warAt(g, s) && !warBan(g, s, r.id))[0];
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
