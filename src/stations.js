// Stations: placing, naming, upgrading and improving them; what waits there and what it pays when delivered; who
// may call; what each has earned (mainStation); what mills make of what is delivered (coal into steel...).
import { catchment, revenueFor, INDUSTRY, isMill, yieldsOf, usesOf } from './economy.js';
import { hasTrack } from './track.js';
import { stationAngle } from './trackshape.js';
import { isWater, NO_OWNER, YOU } from './world.js';
import { thisMonth, spend, openStations } from './company.js';
import { named, titleOf, inWords } from './titles.js';
import { english } from './lang/index.js';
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

export const hasImp = (station, id) => station.improvements.includes(id);
const keeps = (station, type) => station.improvements.some(id => IMPROVEMENTS[id].keeps?.includes(type));
export const capFor = (station, type) => WAITING_CAP * (keeps(station, type) && !['mail', 'passengers'].includes(type) ? 2 : 1);
export const loadDays = (game, station) => LOAD_DAYS * (hasImp(station, 'yard') ? 0.5 : 1);
// How a new station is called, as a title (titles.js): after the nearest town, no two alike (compared by their English
// names, so that a game goes the same way in every language).
function stationTitle(game, x, y, type) {
  const near = nearest(game.world.cities, { x, y }), town = near ? near.title.town : null;
  const close = near && distance(near, { x, y }) <= 5;
  const names = new Set(openStations(game).map(station => inWords(titleOf(station), english)));
  const forms = close ? ['plain', type, 'junction', 'east', 'west'] : ['crossing', 'siding', 'summit', 'falls'];
  const form = forms.find(form => !names.has(inWords({ station: town, form }, english)));
  return form ? { station: town, form } : { station: town, form: 'number', no: game.stations.length + 1 };
}

const UPGRADE = { depot: 'station', station: 'terminal' };
export const nextStationType = station => UPGRADE[station.type] ?? null;

export function upgradeStation(game, id) {
  const station = game.stations[id];
  const next = station && nextStationType(station);
  if (!next) return { ok: false, error: `${station?.name ?? 'It'} is already a Terminal` };
  const cost = STATION_TYPES[next].cost - STATION_TYPES[station.type].cost;
  if (!spend(game, cost, 'stations', station.owner)) return { ok: false, error: 'Not enough cash' };
  station.cost = (station.cost ?? 0) + cost;
  station.type = next;
  station.radius = STATION_TYPES[next].radius;
  refreshStation(game, station);
  return { ok: true, station };
}

export function refreshStation(game, station) {
  const area = catchment(game.world, station.x, station.y, station.radius);
  station.supply = area.supply; station.demand = area.demand;
  station.cities = [...area.cities]; station.industries = area.industries.map(ind => ind.id);
}

export function buyImprovement(game, stationId, id) {
  const station = game.stations[stationId], imp = IMPROVEMENTS[id];
  if (!station || !imp) return { ok: false, error: 'Unknown improvement' };
  if (hasImp(station, id)) return { ok: false, error: `${station.name} already has a ${imp.name}` };
  if (!spend(game, imp.cost, 'stations')) return { ok: false, error: 'Not enough cash' };
  station.cost = (station.cost ?? 0) + imp.cost;
  station.improvements.push(id);
  return { ok: true };
}

export function deliveryRevenue(game, station, load) {
  const from = game.stations[load.from];
  const dist = distance(from, station);
  const bonus = station.improvements.reduce((sum, id) => sum + (IMPROVEMENTS[id].bonus?.[load.type] ?? 0), 0);
  return Math.round((revenueFor(load.type, dist, game.day - load.loadedDay, game.date.year + game.date.month / 12, game.startYear) * (1 + bonus)) / 10) * 10;
}

// Credit the towns and industries around a station for traffic, so they can grow.
export function credit(game, station, type) {
  const { world } = game;
  if (type === 'passengers' || type === 'mail') {
    station.cities.forEach(id => (world.cities[id].served = (world.cities[id].served ?? 0) + 1 / station.cities.length));
    return;
  }
  const sources = station.industries.map(id => world.industries[id]).filter(ind => yieldsOf(ind.type)[type]);
  sources.forEach(ind => (ind.carried += 1 / sources.length));
}

// A competitor's station whose area covers (x, y): no one may open a depot there.
export const competitorAreaAt = (game, x, y, owner) =>
  openStations(game).find(station => station.owner !== owner && Math.max(Math.abs(station.x - x), Math.abs(station.y - y)) <= station.radius) ?? null;

const hasStations = (game, owner) => openStations(game).some(station => station.owner === owner);

// Why `owner` may not open a station at (x, y), or null if it may: the one rule for the game, the Station tool and
// the rivals. A railroad's first station can go anywhere; later ones only on its own track. With onTrack false, that
// last rule is left out (a good site to lay a line to).
export function stationProblem(game, x, y, owner = YOU, { onTrack = true } = {}) {
  const { world } = game;
  const i = tileIndex(world, x, y);
  if (x < 0 || y < 0 || x >= world.w || y >= world.h) return 'Off the map';
  if (isWater(world.terrain[i])) return 'Cannot build on water';
  if (world.stationAt[i] >= 0) return 'There is already a station here';
  if (world.industryAt[i] >= 0) return 'An industry occupies this site';
  if (onTrack && hasStations(game, owner) && !hasTrack(world, x, y, owner)) return 'Stations must be built on your track';
  if (world.trackOwner[i] !== NO_OWNER && world.trackOwner[i] !== owner) return 'Stations must be built on your track';
  const theirs = competitorAreaAt(game, x, y, owner);
  if (theirs) return `Inside the area of ${theirs.name}, a competitor’s station`;
  if (openStations(game).some(station => Math.max(Math.abs(station.x - x), Math.abs(station.y - y)) < 3)) return 'Too close to another station';
  return null;
}

export const canPlaceStation = (game, x, y, owner = 0) => !stationProblem(game, x, y, owner, { onTrack: false });

export function placeStation(game, x, y, owner = YOU) {
  const { world } = game;
  const type = 'depot'; // every station starts small; upgrade it later
  const spec = STATION_TYPES[type];
  const i = tileIndex(world, x, y);
  const why = stationProblem(game, x, y, owner);
  if (why) return { ok: false, error: why };
  const first = !hasStations(game, owner); // a railroad's first station comes with an engine shop
  if (!spend(game, spec.cost, 'stations', owner)) return { ok: false, error: 'Not enough cash' };
  const station = named({
    id: game.stations.length, title: stationTitle(game, x, y, type), type, x, y, radius: spec.radius,
    waiting: {}, visited: false, built: thisMonth(game), improvements: first ? ['engineshop'] : [], owner, traffic: 0,
    cost: spec.cost, // on the books: what was paid for it, upgrades and improvements included (a first engine shop is free)
    // fixed for good: later track never turns the building. A first station on bare ground (null)
    // takes the direction of the first track laid from it.
    angle: world.track[i] ? stationAngle(world.track[i]) : null,
  });
  world.trackOwner[i] = owner;
  refreshStation(game, station);
  for (const kind of Object.keys(station.supply)) station.waiting[kind] = Math.min(2, station.supply[kind]);
  world.stationAt[i] = station.id;
  game.stations.push(station);
  return { ok: true, station };
}

// May `owner`'s trains call at station? Its own, or one it is fighting a rate war for as the challenger.
export const callable = (game, station, owner = 0) => !!station && (station.owner === owner || game.rateWars.some(war => war.stations[1] === station.id && war.owners[0] === owner));

// The engine shop where a train for this first stop is built: the one nearest to it along your track.
// Stations still without a direction take that of the track now through them.
export function settleStations(game) {
  const { world } = game;
  for (const station of openStations(game)) {
    const bits = world.track[tileIndexOf(world, station)];
    if (station.angle == null && bits) station.angle = stationAngle(bits);
  }
}

// A company's main station: the one that has earned it the most; before anything is earned, its oldest.
// None for a company without stations. (Company names link to it.)
export function mainStation(game, owner) {
  let best = null;
  for (const station of openStations(game)) if (station.owner === owner && (!best || (station.earned ?? 0) > (best.earned ?? 0))) best = station;
  return best;
}

// the nearest of these industries to the station; of equally near ones, the oldest
const nearestIndustry = (list, station) => list.reduce((best, ind) => (distance(ind, station) < distance(best, station) || (distance(ind, station) === distance(best, station) && ind.id < best.id) ? ind : best));

// What becomes of a load delivered to a station whose area has an industry that uses it. A mill turns each load into a
// load of what it makes (coal into steel, hops into beer), waiting at the station, and the load counts towards the
// growth of the mill nearest the station. Where different kinds of mill take it (chemicals: factories and fertiliser
// works), each kind gets an equal share of the load, both of what is made and of the growth, its nearest mill the
// share of its kind. A producer that grows on it (a farm, on fertiliser) is the nearest one's,
// counting towards its growth (growIndustries). Whether there was such an industry.
export function convertDelivery(game, station, type) {
  const users = station.industries.map(id => game.world.industries[id]).filter(ind => usesOf(ind.type).includes(type));
  const mills = users.filter(ind => isMill(ind.type));
  if (mills.length) {
    const kinds = [...new Set(mills.map(mill => mill.type))], share = 1 / kinds.length;
    for (const kind of kinds) {
      nearestIndustry(mills.filter(mill => mill.type === kind), station).carried += share;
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

export const stationUpkeep = station => STATION_TYPES[station.type].upkeep + station.improvements.reduce((sum, id) => sum + (IMPROVEMENTS[id].upkeep ?? 0), 0);

// a month at every station: what waits there spoils a little (unless an improvement keeps it), and the month's
// supply arrives, up to what the platform holds (`more`: good times bring more cargo)
export function stationsMonthly(game, more) {
  for (const station of openStations(game)) {
    // (a dissolved railroad's)
    for (const kind of Object.keys(station.waiting)) if (!keeps(station, kind)) station.waiting[kind] *= MONTHLY_KEEP[kind] ?? 0.9;
    for (const [kind, amount] of Object.entries(station.supply)) station.waiting[kind] = Math.min(capFor(station, kind), (station.waiting[kind] ?? 0) + amount * more);
  }
}
