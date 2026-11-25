import { generateWorld, isWater, T, NO_OWNER } from './world.js';
import { generateGB } from './maps/gb.js';
import { generateUS } from './maps/us.js';
import { generateEU } from './maps/eu.js';
import { findTrainPath, hasTrack, buildPath, segmentCost, removeTrackAt, canLeave, linked, segmentSlot, trackBookValue, crossesCompetitor } from './track.js';
import { DIRS } from './dirs.js';
import { stationAngle } from './trackshape.js';
import { seedState } from './rng.js';
import { newEconomy, climate, climateMonthly } from './climate.js';
import { monthlyMarket, newStock, holdingsValue } from './stocks.js';
import { rivalsMonthly, rivalsYearly, startRateWar, warAt, controlledBy, warBan, banEnds, WAR_BAN_MONTHS } from './rivals.js';
import { catchment, revenueFor, INDUSTRY, LEVEL_OUTPUT } from './economy.js';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_PER_MONTH = 30;

export const STATION_TYPES = {
  // upkeep a year, as in the original
  depot: { name: 'Depot', radius: 2, cost: 25000, upkeep: 2000 },
  station: { name: 'Station', radius: 3, cost: 50000, upkeep: 3000 },
  terminal: { name: 'Terminal', radius: 4, cost: 100000, upkeep: 4000 },
};

// The locomotive roster of the American map, in order of introduction.
export const LOCOS = [
  { id: 'grasshopper', name: 'Grasshopper', wheels: '0-4-0', year: 1830, mph: 15, power: 2, price: 20000, upkeep: 3000 },
  { id: 'norris', name: 'Norris', wheels: '4-2-0', year: 1838, mph: 25, power: 3, price: 30000, upkeep: 4000 },
  { id: 'american', name: 'American', wheels: '4-4-0', year: 1848, mph: 35, power: 4, price: 40000, upkeep: 5000 },
  { id: 'mogul', name: 'Mogul', wheels: '2-6-0', year: 1863, mph: 35, power: 6, price: 50000, upkeep: 6000 },
  { id: 'tenwheeler', name: 'Ten-Wheeler', wheels: '4-6-0', year: 1868, mph: 45, power: 6, price: 60000, upkeep: 7000 },
  { id: 'consolidation', name: 'Consolidation', wheels: '2-8-0', year: 1878, mph: 40, power: 8, price: 70000, upkeep: 8000 },
];
// The British roster.
export const LOCOS_GB = [
  { id: 'planet', name: 'Planet', wheels: '2-2-0', year: 1830, mph: 20, power: 2, price: 20000, upkeep: 3000 },
  { id: 'patentee', name: 'Patentee', wheels: '2-2-2', year: 1834, mph: 28, power: 3, price: 28000, upkeep: 4000 },
  { id: 'ironduke', name: 'Iron Duke', wheels: '4-2-2', year: 1847, mph: 45, power: 3, price: 45000, upkeep: 5500 },
  { id: 'dxgoods', name: 'DX Goods', wheels: '0-6-0', year: 1858, mph: 30, power: 6, price: 45000, upkeep: 5500 },
  { id: 'stirling', name: 'Stirling Single', wheels: '4-2-2', year: 1870, mph: 55, power: 4, price: 60000, upkeep: 7000 },
  { id: 'gladstone', name: 'Gladstone', wheels: '0-4-2', year: 1882, mph: 50, power: 6, price: 70000, upkeep: 8000 },
];

// The European roster, from 1900 (as in the original's Europe, which ran to 2000 and ended with the TGV):
// steam, then electric and diesel. `traction` other than steam: no tender, no smoke.
export const LOCOS_EU = [
  { id: 's3', name: 'S 3', wheels: '4-4-0', year: 1893, mph: 56, power: 5, price: 60000, upkeep: 7000 },
  { id: 'deglehn', name: 'de Glehn Atlantic', wheels: '4-4-2', year: 1900, mph: 70, power: 5, price: 75000, upkeep: 8500 },
  { id: 'p8', name: 'P 8', wheels: '4-6-0', year: 1906, mph: 62, power: 8, price: 80000, upkeep: 9000 },
  { id: 's36', name: 'S 3/6', wheels: '4-6-2', year: 1908, mph: 75, power: 8, price: 95000, upkeep: 10000 },
  { id: 'g81', name: 'G 8.1', wheels: '0-8-0', year: 1913, mph: 34, power: 12, price: 80000, upkeep: 9000 },
  { id: 'crocodile', name: 'Crocodile', wheels: 'C-C', year: 1919, mph: 40, power: 14, price: 120000, upkeep: 9000, traction: 'electric' },
  { id: 'br01', name: 'Class 01', wheels: '4-6-2', year: 1926, mph: 80, power: 10, price: 110000, upkeep: 11000 },
  { id: 'hamburger', name: 'Flying Hamburger', wheels: '2-car', year: 1933, mph: 100, power: 4, price: 130000, upkeep: 10000, traction: 'diesel' },
  { id: 'br05', name: 'Class 05', wheels: '4-6-4', year: 1935, mph: 110, power: 9, price: 140000, upkeep: 13000 },
  { id: 'cc7100', name: 'CC 7100', wheels: 'C-C', year: 1952, mph: 100, power: 14, price: 160000, upkeep: 11000, traction: 'electric' },
  { id: 'v200', name: 'V 200', wheels: 'B-B', year: 1953, mph: 87, power: 12, price: 150000, upkeep: 11000, traction: 'diesel' },
  { id: 'br103', name: 'Class 103', wheels: 'C-C', year: 1965, mph: 125, power: 14, price: 200000, upkeep: 12000, traction: 'electric' },
  { id: 'tgv', name: 'TGV', wheels: 'Bo-Bo', year: 1981, mph: 170, power: 12, price: 300000, upkeep: 15000, traction: 'electric' },
];

export const SCENARIOS = {
  us: { id: 'us', name: 'Eastern United States', blurb: 'The real states, from Maine to Georgia, and the Great Lakes', currency: '$', gazette: 'The Railway Gazette', locos: LOCOS, startYear: 1830 },
  gb: { id: 'gb', name: 'Great Britain', blurb: 'The real island, from Penzance to Inverness', currency: '£', gazette: 'The Railway Times', locos: LOCOS_GB, startYear: 1830 },
  eu: { id: 'eu', name: 'Europe, 1900', blurb: 'Lisbon to Moscow, Sicily to Trondheim. Very large: best on a computer', currency: '£', gazette: 'The Continental Railway Journal', locos: LOCOS_EU, startYear: 1900,
    clock: 1 / 3, mphFrom: 56, trainPace: 0.5 }, // a calendar at a third of the pace, and speeds compressed (see trainSpeed)
};

export const CAR_PRICE = 5000; // each car, as in the original
// Train maintenance, as in the original: the engine's, plus each car's, plus wear that builds up
// every year; a train that called at an engine or maintenance shop that year pays a quarter, and wears slower.
export const CAR_UPKEEP = 500;
export const WEAR = { maintained: 500, neglected: 1000 }; // added each year
export const SERVICED_SHARE = 0.25;
export const TRACK_UPKEEP = 150; // a year, per segment
export const OVERDRAFT_RATE = 0.12;
export const MAX_CARS = 8;
export const BOND_SIZE = 500000;
export const MAX_BONDS = 8;
const LOAD_DAYS = 2;
const WAITING_CAP = 16;
// Share of waiting cargo still at the station after a month without storage.
const MONTHLY_KEEP = { passengers: 0.8, mail: 0.85, livestock: 0.8, coal: 0.95, steel: 0.95 };

// Station improvements, as in the original.
export const IMPROVEMENTS = {
  // as in the original: trains are built only at engine shops; a railroad's first station gets one free
  engineshop: { name: 'Engine Shop', cost: 100000, desc: 'New trains are built here, and trains calling here are maintained.', maintains: true },
  maintshop: { name: 'Maintenance Shop', cost: 25000, desc: 'Trains calling here are maintained: a quarter of the maintenance, and slower wear.', maintains: true },
  postoffice: { name: 'Post Office', cost: 50000, desc: 'Mail delivered here pays 25% more; waiting mail keeps.', keeps: ['mail'], bonus: { mail: 0.25 } },
  restaurant: { name: 'Restaurant', cost: 25000, upkeep: 2000, desc: 'Passengers arriving here pay 10% more.', bonus: { passengers: 0.1 } },
  hotel: { name: 'Hotel', cost: 100000, upkeep: 5000, desc: 'Passengers arriving here pay 25% more; travellers wait patiently.', keeps: ['passengers'], bonus: { passengers: 0.25 } },
  pens: { name: 'Livestock Pens', cost: 25000, desc: 'Livestock keeps, and twice as much can wait.', keeps: ['livestock'] },
  storage: { name: 'Goods Storage', cost: 25000, desc: 'Coal and steel keep, and twice as much can wait.', keeps: ['coal', 'steel'] },
  yard: { name: 'Switching Yard', cost: 50000, desc: 'Trains load in half the time.' },
};
const hasImp = (s, id) => s.improvements.includes(id);
const keeps = (s, type) => s.improvements.some(id => IMPROVEMENTS[id].keeps?.includes(type));
const capFor = (s, type) => WAITING_CAP * (keeps(s, type) && !['mail', 'passengers'].includes(type) ? 2 : 1);
export const loadDays = (g, s) => LOAD_DAYS * (hasImp(s, 'yard') ? 0.5 : 1);
const GRADE_FACTOR = { [T.HILLS]: 0.8, [T.MOUNTAINS]: 0.6 };

export const DEFAULT_COMPANY = { us: 'Atlantic & Western Railroad', gb: 'Albion & Northern Railway' };

// The map for a game. A real map (Great Britain or the eastern United States) when a map is named without
// a seed, its town sizes and industries shifted by `vary` (a seed for the game; none: always the same);
// with a seed and no map, the generated map: for tests, and American games saved before the map was real.
export function worldFor(spec) {
  if (spec.seed !== undefined) return generateWorld({ seed: spec.seed, w: spec.w, h: spec.h });
  return (spec.map === 'gb' ? generateGB : spec.map === 'eu' ? generateEU : generateUS)({ vary: spec.vary });
}

export function createGame({ seed, w = 144, h = 96, world, map, company, vary } = {}) {
  const spec = world ? null : map && seed === undefined ? { map, ...(vary != null ? { vary } : {}) } : { map: 'us', seed: seed ?? 'rails', w, h };
  map = spec?.map ?? map ?? 'us';
  const scenario = SCENARIOS[map] ?? SCENARIOS.us, year = scenario.startYear;
  return {
    // how to regenerate the map when loading a saved game (null: a hand-made world)
    worldSpec: spec,
    company: company || DEFAULT_COMPANY[map] || DEFAULT_COMPANY.us,
    world: world ?? worldFor(spec),
    scenario,
    startYear: year, // the map's era: 1830, or 1900 for Europe; freight rates fall from it
    day: 0,
    date: { year, month: 0, day: 1 },
    cash: 1000000, bondList: [{ amount: BOND_SIZE, rate: 0.05, issued: year }],
    get bonds() { return this.bondList.reduce((t, b) => t + b.amount, 0); },
    stations: [], trains: [], trainSeq: 0,
    news: [], newsSeq: 0,
    revenueTotal: 0,
    ledger: newLedger(), reports: [], growth: [],
    trackVersion: 0, routeCache: new Map(),
    // the wider world of business
    rivals: [], rateWars: [], warBans: [], over: null,
    economy: newEconomy(),
    stock: newStock(),
    rngState: seedState(`${seed ?? vary ?? 'rails'}-business`), // the business news of this game
  };
}

function newLedger() {
  return { revenue: 0, track: 0, stations: 0, trains: 0, trainMaint: 0, trackMaint: 0, stationMaint: 0, interest: 0 };
}

export const fmtDate = g => `${MONTHS[g.date.month]} ${g.date.year}`;
export function announce(g, headline, body = '', kind = 'news') {
  g.news.push({ id: ++g.newsSeq, date: fmtDate(g), headline, body, kind });
}

export const availableLocos = g => g.scenario.locos.filter(l => l.year <= g.date.year);

// Company 0 is the player's; rivals are g.rivals[owner - 1].
export const rivalOf = (g, owner) => g.rivals?.[owner - 1];

export function spend(g, amount, category, owner = 0) {
  if (owner !== 0) {
    const r = rivalOf(g, owner);
    if (!r || amount > r.cash) return false;
    r.cash -= amount;
    return true;
  }
  if (amount > g.cash) return false;
  g.cash -= amount;
  g.ledger[category] += amount;
  return true;
}

function stationName(g, x, y, type) {
  const { world } = g;
  const near = [...world.cities].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
  const base = near ? near.name : 'Prairie';
  const close = near && Math.hypot(near.x - x, near.y - y) <= 5;
  const used = n => g.stations.some(s => s.name === n);
  const candidates = close
    ? [base, `${base} ${STATION_TYPES[type].name}`, `${base} Junction`, `East ${base}`, `West ${base}`]
    : [`${base} Crossing`, `${base} Siding`, `${base} Summit`, `${base} Falls`];
  return candidates.find(n => !used(n)) ?? `${base} No. ${g.stations.length + 1}`;
}

const UPGRADE = { depot: 'station', station: 'terminal' };
export const nextStationType = s => UPGRADE[s.type] ?? null;

export function upgradeStation(g, id) {
  const s = g.stations[id];
  const next = s && nextStationType(s);
  if (!next) return { ok: false, error: `${s?.name ?? 'It'} is already a Terminal` };
  const cost = STATION_TYPES[next].cost - STATION_TYPES[s.type].cost;
  if (!spend(g, cost, 'stations', s.owner)) return { ok: false, error: 'Not enough cash' };
  s.cost = (s.cost ?? 0) + cost;
  s.type = next;
  s.radius = STATION_TYPES[next].radius;
  refreshStation(g, s);
  return { ok: true, station: s };
}

export function refreshStation(g, s) {
  const c = catchment(g.world, s.x, s.y, s.radius);
  s.supply = c.supply; s.demand = c.demand;
  s.cities = [...c.cities]; s.industries = c.industries.map(i => i.id);
}

export function buyImprovement(g, stationId, id) {
  const s = g.stations[stationId], imp = IMPROVEMENTS[id];
  if (!s || !imp) return { ok: false, error: 'Unknown improvement' };
  if (hasImp(s, id)) return { ok: false, error: `${s.name} already has a ${imp.name}` };
  if (!spend(g, imp.cost, 'stations')) return { ok: false, error: 'Not enough cash' };
  s.cost = (s.cost ?? 0) + imp.cost;
  s.improvements.push(id);
  return { ok: true };
}

export function deliveryRevenue(g, station, load) {
  const from = g.stations[load.from];
  const dist = Math.hypot(from.x - station.x, from.y - station.y);
  const bonus = station.improvements.reduce((b, id) => b + (IMPROVEMENTS[id].bonus?.[load.type] ?? 0), 0);
  return Math.round((revenueFor(load.type, dist, g.day - load.loadedDay, g.date.year + g.date.month / 12, g.startYear) * (1 + bonus)) / 10) * 10;
}

// Credit the towns and industries around a station for traffic, so they can grow.
function credit(g, station, type) {
  const { world } = g;
  if (type === 'passengers' || type === 'mail') {
    station.cities.forEach(id => (world.cities[id].served = (world.cities[id].served ?? 0) + 1 / station.cities.length));
    return;
  }
  const sources = station.industries.map(id => world.industries[id]).filter(i => INDUSTRY[i.type].supply[type]);
  sources.forEach(i => (i.carried += 1 / sources.length));
}

export function canPlaceStation(g, x, y, owner = 0) {
  const { world } = g;
  const i = y * world.w + x;
  if (x < 0 || y < 0 || x >= world.w || y >= world.h) return false;
  if (isWater(world.terrain[i]) || world.stationAt[i] >= 0 || world.industryAt[i] >= 0) return false;
  if (world.trackOwner[i] !== NO_OWNER && world.trackOwner[i] !== owner) return false;
  if (competitorAreaAt(g, x, y, owner)) return false;
  return !g.stations.some(s => Math.max(Math.abs(s.x - x), Math.abs(s.y - y)) < 3);
}

// A competitor's station whose area covers (x, y): no one may open a depot there.
export const competitorAreaAt = (g, x, y, owner) =>
  g.stations.find(s => s.owner !== owner && Math.max(Math.abs(s.x - x), Math.abs(s.y - y)) <= s.radius) ?? null;

export function placeStation(g, x, y, owner = 0) {
  const { world } = g;
  const type = 'depot'; // every station starts small; upgrade it later
  const spec = STATION_TYPES[type];
  const i = y * world.w + x;
  if (!spec) return { ok: false, error: 'Unknown station type' };
  if (isWater(world.terrain[i])) return { ok: false, error: 'Cannot build on water' };
  if (world.stationAt[i] >= 0) return { ok: false, error: 'There is already a station here' };
  if (world.industryAt[i] >= 0) return { ok: false, error: 'An industry occupies this site' };
  if (g.stations.some(s => s.owner === owner) && !hasTrack(world, x, y, owner)) return { ok: false, error: 'Stations must be built on your track' };
  if (world.trackOwner[i] !== NO_OWNER && world.trackOwner[i] !== owner) return { ok: false, error: 'Stations must be built on your track' };
  const theirs = competitorAreaAt(g, x, y, owner);
  if (theirs) return { ok: false, error: `Inside the area of ${theirs.name}, a competitor’s station` };
  if (g.stations.some(s => Math.max(Math.abs(s.x - x), Math.abs(s.y - y)) < 3)) return { ok: false, error: 'Too close to another station' };
  const first = !g.stations.some(s => s.owner === owner); // a railroad's first station comes with an engine shop
  if (!spend(g, spec.cost, 'stations', owner)) return { ok: false, error: 'Not enough cash' };
  const station = {
    id: g.stations.length, name: stationName(g, x, y, type), type, x, y, radius: spec.radius,
    waiting: {}, visited: false, built: fmtDate(g), improvements: first ? ['engineshop'] : [], owner, traffic: 0,
    cost: spec.cost, // on the books: what was paid for it, upgrades and improvements included (a first engine shop is free)
    // fixed for good: later track never turns the building. A first station on bare ground (null)
    // takes the direction of the first track laid from it.
    angle: world.track[i] ? stationAngle(world.track[i]) : null,
  };
  world.trackOwner[i] = owner;
  refreshStation(g, station);
  for (const k of Object.keys(station.supply)) station.waiting[k] = Math.min(2, station.supply[k]);
  world.stationAt[i] = station.id;
  g.stations.push(station);
  return { ok: true, station };
}

// Squares a day. In proportion to the engine's mph; except in Europe (scenario.mphFrom), where engines from
// 1900 to the TGV would race across the screen: there the speed rises with the square root of mph, counted
// from the first engine's (the TGV about 1.7 times as fast as the S 3 instead of 3), and all trains run at
// scenario.trainPace (half) of that: patience. Fewer trips a year, so less income than elsewhere.
export function trainSpeed(train, terrain, scenario) {
  const loaded = train.cars.length;
  const pull = Math.min(1, (train.loco.power + 1) / (loaded + 1));
  const base = scenario?.mphFrom, mph = base ? base * Math.sqrt(train.loco.mph / base) : train.loco.mph;
  return (mph * pull * (GRADE_FACTOR[terrain] ?? 1) * (scenario?.trainPace ?? 1)) / 25;
}

// Game days per real second at each speed (pause, play, fast); Europe's calendar runs at its own pace
// (scenario.clock), so its trains can be watched.
const SPEEDS = [0, 3, 7];
export const GAME_SPEEDS = SPEEDS.length;
export const daysPerSecond = (scenario, i) => SPEEDS[i] * (scenario?.clock ?? 1);

// May `owner`'s trains call at station s? Its own, or one it is fighting a rate war for as the challenger.
export const callable = (g, s, owner = 0) => !!s && (s.owner === owner || g.rateWars.some(w => w.stations[1] === s.id && w.owners[0] === owner));

// The engine shop where a train for this first stop is built: the one nearest to it along your track.
// Stations still without a direction take that of the track now through them.
function settleStations(g) {
  const { world } = g;
  for (const s of g.stations) {
    const bits = world.track[s.y * world.w + s.x];
    if (s.angle == null && bits) s.angle = stationAngle(bits);
  }
}

export function engineShopFor(g, first) {
  let best = null, bestLen = Infinity;
  for (const s of g.stations) {
    if (s.owner !== 0 || !hasImp(s, 'engineshop')) continue;
    if (s === first) return s;
    const path = trainRoute(g, s, first);
    if (!path) continue;
    const len = path.slice(1).reduce((n, [x, y], k) => n + Math.hypot(x - path[k][0], y - path[k][1]), 0);
    if (len < bestLen) { best = s; bestLen = len; }
  }
  return best;
}

export function buyTrain(g, locoId, cars, stops) {
  const loco = availableLocos(g).find(l => l.id === locoId);
  if (!loco) return { ok: false, error: 'That locomotive is not yet available' };
  if (cars.length < 1 || cars.length > MAX_CARS) return { ok: false, error: `A train needs 1–${MAX_CARS} cars` };
  if (stops.length < 2) return { ok: false, error: 'Choose at least two stations' };
  if (!stops.every(id => callable(g, g.stations[id]))) return { ok: false, error: 'Your trains can only call at your own stations' };
  const shop = engineShopFor(g, g.stations[stops[0]]);
  if (!shop) return { ok: false, error: `No engine shop is connected to ${g.stations[stops[0]].name}: build one on its line` };
  if (!spend(g, loco.price + cars.length * CAR_PRICE, 'trains')) return { ok: false, error: 'Not enough cash' };
  // numbers are never reused, even after a train is retired
  const id = Math.max(g.trainSeq ?? 0, ...g.trains.map(t => t.id + 1));
  g.trainSeq = id + 1;
  const train = {
    id, name: `No. ${id + 1} ${loco.name}`, loco,
    cars: [...cars], cargo: cars.map(() => null), stops: [...stops], stopIdx: 0,
    builtAt: shop.id,
    // built at the shop: there it leaves (after a day) for its first stop, unless that is the shop itself
    ...(shop.id === stops[0] ? { state: 'loading', timer: loadDays(g, shop) } : { state: 'shop', timer: 1 }),
    path: null, pos: 0, lengths: [],
    revenueYear: 0, revenueTotal: 0, lastTrip: 0, warned: false, delivered: 0,
    built: g.date.year, wear: 0, serviced: false,
  };
  g.trains.push(train);
  return { ok: true, train };
}

// A refit: new cars and route. As in the original, only cars added are paid for.
export function refitTrain(g, train, { cars, stops }) {
  if (cars.length < 1 || cars.length > MAX_CARS) return { ok: false, error: `A train needs 1–${MAX_CARS} cars` };
  if (stops.length < 2 || !stops.every(id => callable(g, g.stations[id]))) return { ok: false, error: 'Choose at least two of your stations' };
  const added = Math.max(0, cars.length - train.cars.length);
  if (added && !spend(g, added * CAR_PRICE, 'trains')) return { ok: false, error: 'Not enough cash for the new cars' };
  train.cars = [...cars]; train.cargo = cars.map(() => null);
  setRoute(g, train, stops);
  return { ok: true };
}

// Whether another railroad's station already serves a town this station serves.
function servedByOthers(g, station) {
  const near = (s, [x, y]) => Math.max(Math.abs(s.x - x), Math.abs(s.y - y)) <= s.radius;
  const towns = g.world.cities.filter(c => c.tiles.some(t => near(station, t)));
  return g.stations.some(o => o.owner !== station.owner && towns.some(c => c.tiles.some(t => near(o, t))));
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
  train.name = train.name.replace(/^(No\. \d+) .*$/, `$1 ${loco.name}`);
  return { ok: true };
}

export function setRoute(g, train, stops) {
  if (stops.length < 2 || !stops.every(id => callable(g, g.stations[id]))) return false;
  train.stops = [...stops];
  train.stopIdx = 0;
  train.state = 'loading'; train.timer = loadDays(g, g.stations[stops[0]]); train.path = null;
  return true;
}

// Can a load of `type` picked up at station `from` be delivered somewhere on this train's route?
const deliverable = (g, train, type, from) => train.stops.some(id => id !== from && g.stations[id].demand.has(type));

function loadCars(g, train, station) {
  // cargo that can't be delivered anywhere on the route goes back on the platform
  train.cargo.forEach((load, k) => {
    if (!load || deliverable(g, train, load.type, load.from)) return;
    station.waiting[load.type] = Math.min(capFor(station, load.type), (station.waiting[load.type] ?? 0) + 1);
    train.cargo[k] = null;
  });
  train.cars.forEach((type, k) => {
    if (train.cargo[k]) return;
    if ((station.waiting[type] ?? 0) >= 1 && deliverable(g, train, type, station.id)) {
      station.waiting[type] -= 1;
      train.cargo[k] = { type, from: station.id, loadedDay: g.day };
      credit(g, station, type);
      station.traffic++;
    }
  });
}

// A company's main station: the one that has earned it the most; before anything is earned, its oldest.
// None for a company without stations. (Company names link to it.)
export function mainStation(g, owner) {
  let best = null;
  for (const s of g.stations) if (s.owner === owner && (!best || (s.earned ?? 0) > (best.earned ?? 0))) best = s;
  return best;
}

function unloadCars(g, train, station) {
  let earned = 0;
  train.cargo.forEach((load, k) => {
    if (!load || load.from === station.id || !station.demand.has(load.type)) return;
    const fare = deliveryRevenue(g, station, load);
    earned += fare;
    // what each of your stations has earned you: half a fare where a load is picked up, half where delivered
    for (const s of [station, g.stations[load.from]]) if (s?.owner === 0) s.earned = (s.earned ?? 0) + fare / 2;
    train.cargo[k] = null;
    train.delivered++;
    station.traffic++;
    if (load.type === 'passengers' || load.type === 'mail') credit(g, station, load.type);
    if (load.type === 'coal') convertCoal(g, station);
  });
  return earned;
}

// A steel mill in the catchment turns each load of coal into a load of steel.
function convertCoal(g, station) {
  const mills = station.industries.map(id => g.world.industries[id]).filter(i => i.type === 'steelmill');
  if (!mills.length) return;
  mills.forEach(m => (m.carried += 1 / mills.length));
  station.waiting.steel = Math.min(capFor(station, 'steel'), (station.waiting.steel ?? 0) + 1);
}

// Routes between stations are reused until the track changes.
function trainRoute(g, from, to) {
  if (g.routeCache.version !== g.trackVersion) { g.routeCache.clear(); g.routeCache.version = g.trackVersion; }
  const key = `${from.id}>${to.id}`;
  if (!g.routeCache.has(key)) {
    // a station you are fighting a rate war for is on the defender's ground, but your trains may run in
    const contested = new Set(g.rateWars.filter(w => w.owners[0] === 0).map(w => g.stations[w.stations[1]]).map(s => s.y * g.world.w + s.x));
    g.routeCache.set(key, findTrainPath(g.world, from, to, 0, contested));
  }
  return g.routeCache.get(key);
}

function departFrom(g, train) {
  // a new train leaves its engine shop for its first stop
  const fromShop = train.state === 'shop';
  const here = fromShop ? g.stations[train.builtAt] : g.stations[train.stops[train.stopIdx]];
  const nextIdx = fromShop ? 0 : (train.stopIdx + 1) % train.stops.length;
  const next = g.stations[train.stops[nextIdx]];
  const path = trainRoute(g, here, next);
  if (!path) {
    train.state = fromShop ? 'shop' : 'stuck'; train.timer = 5; // (a new train keeps trying from its shop)
    if (!train.warned) announce(g, `${train.name} cannot reach ${next.name}`, 'The line is not connected.', 'warning');
    train.warned = true;
    return;
  }
  train.warned = false;
  train.path = path;
  train.lengths = path.slice(1).map(([x, y], k) => Math.hypot(x - path[k][0], y - path[k][1]));
  train.pos = 0; train.seg = 0; train.segPos = 0;
  train.nextIdx = nextIdx;
  train.state = 'moving';
}

function arrive(g, train) {
  train.stopIdx = train.nextIdx;
  const station = g.stations[train.stops[train.stopIdx]];
  if (station.improvements.some(id => IMPROVEMENTS[id].maintains)) train.serviced = true;
  const earned = unloadCars(g, train, station);
  train.revenueYear += earned; train.revenueTotal += earned; train.lastTrip = earned;
  g.cash += earned; g.revenueTotal += earned; g.ledger.revenue += earned;
  if (!station.visited) {
    station.visited = true;
    // news only when it is the town's first railway: not at a competitor's station (yours call there only
    // in a rate war), nor where a competitor's trains already call
    if (station.owner === 0 && !servedByOthers(g, station)) announce(g, `First train arrives in ${station.name}!`,
      `Crowds cheer as the ${train.loco.name} steams into town. Revenue: ${g.scenario.currency}${earned.toLocaleString('en-US')}.`, 'first');
  }
  if (earned) train.lastEarned = { amount: earned, day: g.day };
  train.state = 'loading'; train.timer = loadDays(g, station); train.path = null;
}

function stepTrain(g, train, dt) {
  if (train.stops.length < 2) { train.state = 'stuck'; return; } // no route: waits for a new one
  if (train.state === 'loading' || train.state === 'stuck' || train.state === 'shop') {
    train.timer -= dt;
    if (train.timer > 0) return;
    if (train.state === 'loading') loadCars(g, train, g.stations[train.stops[train.stopIdx]]);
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

function monthly(g) {
  const change = climateMonthly(g);
  if (change) announce(g, change.headline, change.body, 'economy');
  const more = climate(g).supply; // good times bring more cargo
  for (const s of g.stations) {
    for (const k of Object.keys(s.waiting)) if (!keeps(s, k)) s.waiting[k] *= MONTHLY_KEEP[k] ?? 0.9;
    for (const [k, v] of Object.entries(s.supply)) s.waiting[k] = Math.min(capFor(s, k), (s.waiting[k] ?? 0) + v * more);
  }
  rivalsMonthly(g);
  monthlyMarket(g);
}

const CITY_SIZE_NAME = ['', 'village', 'town', 'city'];
const GROWTH_THRESHOLD = [0, 6, 14, 24]; // loads of passengers & mail a year
const sizeFor = tiles => (tiles <= 3 ? 1 : tiles <= 8 ? 2 : 3);

function growIndustries(g) {
  for (const ind of g.world.industries) {
    const spec = INDUSTRY[ind.type];
    const yearly = Object.values(spec.supply).reduce((a, b) => a + b, 0) * 12 * LEVEL_OUTPUT[ind.level];
    const thriving = spec.demand.length ? ind.carried >= 12 : ind.carried >= yearly * 0.5;
    if (thriving && ind.level < 4) {
      ind.level++; ind.idle = 0;
      announce(g, `${ind.name} expands`, `Output rises to level ${ind.level} thanks to reliable rail service.`, 'growth');
    } else if (ind.carried < 1) {
      ind.idle++;
      if (ind.idle >= 2 && ind.level > 1) { ind.level--; ind.idle = 0; announce(g, `${ind.name} cuts back`, 'Without rail service, output declines.', 'growth'); }
    } else ind.idle = 0;
    ind.carried = 0;
  }
}

function growthSites(g, city, n) {
  const { world } = g;
  const taken = new Set(city.tiles.map(([x, y]) => y * world.w + x));
  const cands = new Map();
  for (const [x, y] of city.tiles) for (const [dx, dy] of DIRS) {
    const nx = x + dx, ny = y + dy, i = ny * world.w + nx;
    if (nx < 1 || ny < 1 || nx >= world.w - 1 || ny >= world.h - 1 || taken.has(i)) continue;
    if (isWater(world.terrain[i]) || world.river[i] || world.terrain[i] === T.MOUNTAINS) continue;
    if (world.cityAt[i] >= 0 || world.industryAt[i] >= 0 || world.stationAt[i] >= 0 || world.track[i]) continue;
    cands.set(i, Math.hypot(nx - city.x, ny - city.y) + (i % 7) * 0.01);
  }
  return [...cands.entries()].sort((a, b) => a[1] - b[1]).slice(0, n).map(([i]) => [i % world.w, Math.floor(i / world.w)]);
}

function growCities(g) {
  for (const city of g.world.cities) {
    const need = GROWTH_THRESHOLD[city.size];
    const served = city.served ?? 0;
    city.served = 0;
    if (served < need) continue;
    const tiles = growthSites(g, city, served >= need * 2 ? 2 : 1);
    if (!tiles.length) continue;
    for (const [x, y] of tiles) { g.world.cityAt[y * g.world.w + x] = city.id; city.tiles.push([x, y]); }
    g.growth.push({ cityId: city.id, tiles });
    const size = Math.max(city.size, sizeFor(city.tiles.length));
    if (size > city.size) {
      city.size = size;
      announce(g, `${city.name} grows into a ${CITY_SIZE_NAME[size]}!`, 'The railway has put the town on the map.', 'growth');
    }
  }
}

// What building along a path costs now: land and labour follow the economic climate.
export const trackCost = (g, path) => Math.round(path.cost * climate(g).build);

export function trackSegments(world, owner = 0) {
  let n = 0;
  world.track.forEach((b, i) => { if (world.trackOwner[i] === owner) for (let d = 0; d < 8; d++) if (b & (1 << d)) n++; });
  return n / 2;
}

// A train's maintenance this year (a quarter if it has called at a shop).
export function trainMaintenance(g, t) {
  const full = t.loco.upkeep + t.cars.length * CAR_UPKEEP + t.wear;
  return Math.round(t.serviced ? full * SERVICED_SHARE : full);
}
export const stationUpkeep = s => STATION_TYPES[s.type].upkeep + s.improvements.reduce((n, id) => n + (IMPROVEMENTS[id].upkeep ?? 0), 0);

// What the railway costs to run for a year: trains, track and stations, and bond interest.
export function annualCosts(g) {
  const trainMaint = g.trains.reduce((n, t) => n + trainMaintenance(g, t), 0);
  const trackMaint = trackSegments(g.world) * TRACK_UPKEEP;
  const stationMaint = g.stations.filter(s => s.owner === 0).reduce((n, s) => n + stationUpkeep(s), 0);
  const interest = Math.round(g.bondList.reduce((t, b) => t + b.amount * b.rate, 0));
  return { trainMaint, trackMaint, stationMaint, interest, upkeep: trainMaint + trackMaint + stationMaint };
}

function yearly(g) {
  growIndustries(g);
  growCities(g);
  g.stations.forEach(s => refreshStation(g, s));
  const costs = annualCosts(g);
  g.cash -= costs.upkeep + costs.interest;
  for (const k of ['trainMaint', 'trackMaint', 'stationMaint', 'interest']) g.ledger[k] += costs[k];
  // as in the original: a negative cash position at the year end is charged 12%
  if (g.cash < 0) { const od = Math.round(-g.cash * OVERDRAFT_RATE); g.cash -= od; g.ledger.interest += od; }
  for (const t of g.trains) {
    t.lastYear = { revenue: t.revenueYear, maint: trainMaintenance(g, t) }; // for the train's report
    t.wear += t.serviced ? WEAR.maintained : WEAR.neglected; t.serviced = false;
  }
  const L = g.ledger;
  const report = { year: g.date.year, ...L, net: L.revenue - L.trainMaint - L.trackMaint - L.stationMaint - L.interest, cash: g.cash, bonds: g.bonds };
  g.reports.push(report);
  announce(g, `Annual Report for ${g.date.year}`, '', 'report');
  rivalsYearly(g);
  for (const t of g.trains) t.revenueYear = 0;
  g.ledger = newLedger();
}

function tickCalendar(g, before) {
  const d0 = Math.floor(before), d1 = Math.floor(g.day);
  for (let d = d0 + 1; d <= d1; d++) {
    if (d % DAYS_PER_MONTH !== 0) continue;
    monthly(g);
    if (g.date.month === 11) { yearly(g); g.date.month = 0; g.date.year++; }
    else g.date.month++;
  }
  g.date.day = 1 + (d1 % DAYS_PER_MONTH);
}

export function advance(g, days) {
  let remaining = days;
  while (remaining > 1e-9) {
    const dt = Math.min(0.25, remaining);
    const before = g.day;
    g.day += dt;
    for (const t of g.trains) stepTrain(g, t, dt);
    tickCalendar(g, before);
    remaining -= dt;
  }
}

// cash less bonds, plus the stock the railroad holds in other railroads at what it would fetch.
// Its own (treasury) stock is not an asset: counting it would count the railroad twice.
// Book value (net worth): what a railroad owns less what it owes. Track, stations and trains count at
// what they cost, as in the original's balance sheet, for as long as the railroad still has them: what is
// retired, replaced, torn up or lost is written off. Stock in other railroads counts at what selling it
// would fetch; its own (treasury) stock not at all.
export const trainBookValue = t => t.loco.price + t.cars.length * CAR_PRICE; // only cars added are paid for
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

export function bookValue(g, owner = 0) {
  const r = owner === 0 ? null : rivalOf(g, owner);
  const money = r ? r.cash - r.bonds : g.cash - g.bonds;
  const stations = g.stations.reduce((n, s) => n + (s.owner === owner ? s.cost ?? 0 : 0), 0);
  const trains = owner === 0 ? g.trains.reduce((n, t) => n + trainBookValue(t), 0) : 0; // rivals' trains are not modelled
  return money + stations + trains + trackBookValue(g.world, owner) + holdingsValue(g, owner);
}

export function layTrack(g, path, owner = 0) {
  if (!path) return { ok: false, error: 'No route there' };
  const [sx, sy] = path.tiles[0];
  if (!hasTrack(g.world, sx, sy, owner)) return { ok: false, error: 'Track must start from your railway' };
  const { world } = g;
  const others = ([x, y]) => world.trackOwner[y * world.w + x] !== NO_OWNER && world.trackOwner[y * world.w + x] !== owner;
  if (path.tiles.slice(0, -1).some(others) || path.dirs.some((d, k) => crossesCompetitor(world, ...path.tiles[k], d, owner)))
    return { ok: false, error: 'You cannot cross a competitor’s track' };
  // track may end in a competitor's station: that starts a rate war over it, as in the original
  const [ex, ey] = path.tiles.at(-1);
  let target = null;
  if (others([ex, ey])) {
    target = g.stations[world.stationAt[ey * world.w + ex]];
    if (!target) return { ok: false, error: 'You cannot join a competitor’s track' };
    const war = warAt(g, target);
    // the challenger may link to the disputed station from another side too: it is still the one war
    if (war && war.owners[0] === owner) target = 'joined';
    else if (war) return { ok: false, error: `There is already a rate war over ${target.name}` };
    const ban = target !== 'joined' && warBan(g, target, owner);
    if (ban) return { ok: false, error: `Having lost the rate war over ${target.name}, ${owner === 0 ? 'you' : rivalOf(g, owner).name} may try again only after ${WAR_BAN_MONTHS} months: from ${banEnds(ban)}` };
    // no rate war between you and a railroad you control
    if (target !== 'joined' && owner === 0 && controlledBy(g, target.owner)) return { ok: false, error: `You control ${rivalOf(g, target.owner).name}: no rate war against yourself` };
    if (target !== 'joined' && target.owner === 0 && controlledBy(g, owner)) return { ok: false, error: `${rivalOf(g, owner).name} is under your control` };
  }
  if (!spend(g, trackCost(g, path), 'track', owner)) return { ok: false, error: 'Not enough cash' };
  // on the books: each new stretch at what it cost (stretches already there cost nothing)
  const build = climate(g).build;
  const fresh = path.dirs.map((d, k) => { const [x, y] = path.tiles[k]; return linked(world, x, y, d) ? null : [segmentSlot(world, x, y, d), Math.round(segmentCost(world, x, y, d) * build)]; });
  buildPath(world, path, owner);
  for (const f of fresh) if (f) world.trackValue[f[0]] = f[1];
  settleStations(g);
  g.trackVersion++;
  if (target && target !== 'joined') startRateWar(g, target, owner);
  return { ok: true, railhead: { x: ex, y: ey }, rateWar: !!target };
}

export function layStep(g, from, d) {
  const cost = segmentCost(g.world, from.x, from.y, d);
  if (cost === Infinity) return { ok: false, error: 'Cannot build there' };
  if (!canLeave(g.world, from.x, from.y, d)) return { ok: false, error: 'Too sharp a corner — trains turn at most 45° per mile' };
  const to = { x: from.x + DIRS[d][0], y: from.y + DIRS[d][1] };
  return layTrack(g, { tiles: [[from.x, from.y], [to.x, to.y]], dirs: [d], cost: (g.world.track[from.y * g.world.w + from.x] & (1 << d)) ? 0 : cost });
}

export function tearUp(g, x, y) {
  const i = y * g.world.w + x;
  if (g.world.stationAt[i] >= 0) return { ok: false, error: 'Stations cannot be demolished' };
  if (g.world.track[i] && g.world.trackOwner[i] !== 0) return { ok: false, error: 'That track is not yours' };
  if (!removeTrackAt(g.world, x, y)) return { ok: false, error: 'No track here' };
  g.trackVersion++;
  return { ok: true };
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

// How full a train's wagons are, per wagon type (in consist order) and in total.
export function loadByType(train) {
  const pct = (full, cars) => (cars ? Math.round((100 * full) / cars) : 0);
  const byType = new Map();
  train.cars.forEach((type, k) => {
    const t = byType.get(type) ?? { type, cars: 0, full: 0 };
    t.cars++;
    if (train.cargo[k]) t.full++;
    byType.set(type, t);
  });
  const types = [...byType.values()].map(t => ({ ...t, percent: pct(t.full, t.cars) }));
  const full = types.reduce((n, t) => n + t.full, 0);
  return { types, cars: train.cars.length, full, percent: pct(full, train.cars.length) };
}
