// Stations: placing, naming, upgrading and improving them; what waits there and what it pays when delivered; who
// may call; what each has earned (mainStation); what mills make of what is delivered (coal into steel...).
import { catchment, revenueFor, INDUSTRY, isMill, yieldsOf, usesOf } from './economy.js';
import { hasTrack } from './track.js';
import { stationAngle } from './trackshape.js';
import { isWater, NO_OWNER, YOU } from './world.js';
import { fmtDate, spend, openStations } from './company.js';
import { distance, nearest, tileIndex, tileIndexOf } from './grid.js';
import { STATION_TYPES, IMPROVEMENTS } from './rules.js';

const LOAD_DAYS = 2;
const WAITING_CAP = 16;
// Share of waiting cargo still at the station after a month without storage.
const MONTHLY_KEEP = {
  passengers: 0.8, mail: 0.85, livestock: 0.8, coal: 0.95, steel: 0.95,
  food: 0.7, grapes: 0.7, hops: 0.85, beer: 0.85, // fresh, perishable
  wine: 0.95, jenever: 0.95, goods: 0.95, textiles: 0.95, paper: 0.95, cotton: 0.95, wool: 0.95, wood: 0.95, salt: 0.95,
  chemicals: 0.95, oil: 0.95, petroleum: 0.95, peat: 0.95, grain: 0.9, nitrate: 0.95, fertiliser: 0.95,
};

export const hasImp = (s, id) => s.improvements.includes(id);
const keeps = (s, type) => s.improvements.some(id => IMPROVEMENTS[id].keeps?.includes(type));
export const capFor = (s, type) => WAITING_CAP * (keeps(s, type) && !['mail', 'passengers'].includes(type) ? 2 : 1);
export const loadDays = (g, s) => LOAD_DAYS * (hasImp(s, 'yard') ? 0.5 : 1);
function stationName(g, x, y, type) {
  const { world } = g;
  const near = nearest(world.cities, { x, y });
  const base = near ? near.name : 'Prairie';
  const close = near && distance(near, { x, y }) <= 5;
  const used = n => openStations(g).some(s => s.name === n);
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
  const dist = distance(from, station);
  const bonus = station.improvements.reduce((b, id) => b + (IMPROVEMENTS[id].bonus?.[load.type] ?? 0), 0);
  return Math.round((revenueFor(load.type, dist, g.day - load.loadedDay, g.date.year + g.date.month / 12, g.startYear) * (1 + bonus)) / 10) * 10;
}

// Credit the towns and industries around a station for traffic, so they can grow.
export function credit(g, station, type) {
  const { world } = g;
  if (type === 'passengers' || type === 'mail') {
    station.cities.forEach(id => (world.cities[id].served = (world.cities[id].served ?? 0) + 1 / station.cities.length));
    return;
  }
  const sources = station.industries.map(id => world.industries[id]).filter(i => yieldsOf(i.type)[type]);
  sources.forEach(i => (i.carried += 1 / sources.length));
}

// A competitor's station whose area covers (x, y): no one may open a depot there.
export const competitorAreaAt = (g, x, y, owner) =>
  openStations(g).find(s => s.owner !== owner && Math.max(Math.abs(s.x - x), Math.abs(s.y - y)) <= s.radius) ?? null;

const hasStations = (g, owner) => openStations(g).some(s => s.owner === owner);

// Why `owner` may not open a station at (x, y), or null if it may: the one rule for the game, the Station tool and
// the rivals. A railroad's first station can go anywhere; later ones only on its own track. With onTrack false, that
// last rule is left out (a good site to lay a line to).
export function stationProblem(g, x, y, owner = YOU, { onTrack = true } = {}) {
  const { world } = g;
  const i = tileIndex(world, x, y);
  if (x < 0 || y < 0 || x >= world.w || y >= world.h) return 'Off the map';
  if (isWater(world.terrain[i])) return 'Cannot build on water';
  if (world.stationAt[i] >= 0) return 'There is already a station here';
  if (world.industryAt[i] >= 0) return 'An industry occupies this site';
  if (onTrack && hasStations(g, owner) && !hasTrack(world, x, y, owner)) return 'Stations must be built on your track';
  if (world.trackOwner[i] !== NO_OWNER && world.trackOwner[i] !== owner) return 'Stations must be built on your track';
  const theirs = competitorAreaAt(g, x, y, owner);
  if (theirs) return `Inside the area of ${theirs.name}, a competitor’s station`;
  if (openStations(g).some(s => Math.max(Math.abs(s.x - x), Math.abs(s.y - y)) < 3)) return 'Too close to another station';
  return null;
}

export const canPlaceStation = (g, x, y, owner = 0) => !stationProblem(g, x, y, owner, { onTrack: false });

export function placeStation(g, x, y, owner = YOU) {
  const { world } = g;
  const type = 'depot'; // every station starts small; upgrade it later
  const spec = STATION_TYPES[type];
  const i = tileIndex(world, x, y);
  const why = stationProblem(g, x, y, owner);
  if (why) return { ok: false, error: why };
  const first = !hasStations(g, owner); // a railroad's first station comes with an engine shop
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

// May `owner`'s trains call at station s? Its own, or one it is fighting a rate war for as the challenger.
export const callable = (g, s, owner = 0) => !!s && (s.owner === owner || g.rateWars.some(w => w.stations[1] === s.id && w.owners[0] === owner));

// The engine shop where a train for this first stop is built: the one nearest to it along your track.
// Stations still without a direction take that of the track now through them.
export function settleStations(g) {
  const { world } = g;
  for (const s of openStations(g)) {
    const bits = world.track[tileIndexOf(world, s)];
    if (s.angle == null && bits) s.angle = stationAngle(bits);
  }
}

// A company's main station: the one that has earned it the most; before anything is earned, its oldest.
// None for a company without stations. (Company names link to it.)
export function mainStation(g, owner) {
  let best = null;
  for (const s of openStations(g)) if (s.owner === owner && (!best || (s.earned ?? 0) > (best.earned ?? 0))) best = s;
  return best;
}

// the nearest of these industries to the station; of equally near ones, the oldest
const nearestIndustry = (list, s) => list.reduce((a, b) => (distance(b, s) < distance(a, s) || (distance(b, s) === distance(a, s) && b.id < a.id) ? b : a));

// What becomes of a load delivered to a station whose area has an industry that uses it. A mill turns each load into a
// load of what it makes (coal into steel, hops into beer), waiting at the station, and the load counts towards the
// growth of the mill nearest the station. Where different kinds of mill take it (chemicals: factories and fertiliser
// works), each kind gets an equal share of the load, both of what is made and of the growth, its nearest mill the
// share of its kind. A producer that grows on it (a farm, on fertiliser) is the nearest one's,
// counting towards its growth (growIndustries). Whether there was such an industry.
export function convertDelivery(g, station, type) {
  const users = station.industries.map(id => g.world.industries[id]).filter(i => usesOf(i.type).includes(type));
  const mills = users.filter(i => isMill(i.type));
  if (mills.length) {
    const kinds = [...new Set(mills.map(m => m.type))], share = 1 / kinds.length;
    for (const kind of kinds) {
      nearestIndustry(mills.filter(m => m.type === kind), station).carried += share;
      const made = INDUSTRY[kind].makes;
      station.waiting[made] = Math.min(capFor(station, made), (station.waiting[made] ?? 0) + share);
    }
    return true;
  }
  if (!users.length) return false;
  const grower = nearestIndustry(users, station);
  grower.fed = (grower.fed ?? 0) + 1;
  return true;
}

export const stationUpkeep = s => STATION_TYPES[s.type].upkeep + s.improvements.reduce((n, id) => n + (IMPROVEMENTS[id].upkeep ?? 0), 0);

// a month at every station: what waits there spoils a little (unless an improvement keeps it), and the month's
// supply arrives, up to what the platform holds (`more`: good times bring more cargo)
export function stationsMonthly(g, more) {
  for (const s of openStations(g)) {
    // (a dissolved railroad's)
    for (const k of Object.keys(s.waiting)) if (!keeps(s, k)) s.waiting[k] *= MONTHLY_KEEP[k] ?? 0.9;
    for (const [k, v] of Object.entries(s.supply)) s.waiting[k] = Math.min(capFor(s, k), (s.waiting[k] ?? 0) + v * more);
  }
}
