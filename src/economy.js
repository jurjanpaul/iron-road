import { inBounds, tileIndex } from './grid.js';
import { say } from './lang/index.js';

// Every kind of cargo; each map carries only those of its economy (ECONOMIES).
export const CARGO = {
  mail: { perTile: 520, color: 0x2f5d50 },
  passengers: { perTile: 400, color: 0x7a2a2a },
  livestock: { perTile: 330, color: 0x8a5a2b },
  coal: { perTile: 260, color: 0x2b2b2b },
  steel: { perTile: 380, color: 0x5d7286 },
  goods: { perTile: 450, color: 0x5b4a8a },
  food: { perTile: 420, color: 0x3f7a8c },
  wood: { perTile: 240, color: 0x7b5b34 },
  paper: { perTile: 360, color: 0xa89878 },
  cotton: { perTile: 300, color: 0xb8b09a },
  wool: { perTile: 300, color: 0x8f8470 },
  textiles: { perTile: 430, color: 0x9c3f6b },
  oil: { perTile: 280, color: 0x3d3226 },
  petroleum: { perTile: 360, color: 0xa0782a },
  hops: { perTile: 320, color: 0x6f8f3a },
  beer: { perTile: 400, color: 0xb0662a },
  salt: { perTile: 250, color: 0x9aa3a8 },
  chemicals: { perTile: 380, color: 0x4d8a7a },
  grain: { perTile: 270, color: 0xc29a3a },
  jenever: { perTile: 420, color: 0x6f8696 },
  peat: { perTile: 220, color: 0x5a4632 },
  grapes: { perTile: 330, color: 0x5c2a4d },
  wine: { perTile: 440, color: 0x7a1e34 },
  nitrate: { perTile: 290, color: 0xb8ae94 },
  fertiliser: { perTile: 320, color: 0x7a6a34 },
};
// (their names, and the industries': src/lang)
for (const [kind, cargo] of Object.entries(CARGO)) Object.defineProperty(cargo, 'name', { get: () => say(`goods.${kind}.name`) });
export const LEVEL_OUTPUT = [0, 1, 1.6, 2.2, 2.8];
export const CARGO_TYPES = Object.keys(CARGO);

// Monthly supply (in carloads): what a town brings whatever its extent (once for each town in a station's area), and
// what each of its squares adds. So a village is worth a station, and a city is worth a few villages, not a dozen.
const TOWN_SUPPLY = { passengers: 0.4, mail: 0.22 };
const CITY_SUPPLY = { passengers: 0.15, mail: 0.08 };
// What each industry is. A producer yields cargo every month (carloads, at its first level); some also grow on a cargo
// delivered to them (`grows`: farms on fertiliser, see convertDelivery). A mill takes cargo and makes another of it, as
// steel mills turn coal into steel; mills are listed after their suppliers, so a chain works within one area (salt into
// chemicals into goods). A port lands what its region carries (cotton, Chilean nitrate).
export const INDUSTRY = {
  coalmine: { kind: 'producer', yields: { coal: 2.5 } },
  cattlefarm: { kind: 'producer', yields: { livestock: 2 }, grows: 'fertiliser' },
  forest: { kind: 'producer', yields: { wood: 2 } },
  port: { kind: 'producer', yields: { cotton: 2.5, nitrate: 2 } },
  sheepfarm: { kind: 'producer', yields: { wool: 2 } },
  hopgarden: { kind: 'producer', yields: { hops: 2 }, grows: 'fertiliser' },
  saltworks: { kind: 'producer', yields: { salt: 2.5 } },
  grainfarm: { kind: 'producer', yields: { grain: 2 }, grows: 'fertiliser' },
  dairy: { kind: 'producer', yields: { food: 2 }, grows: 'fertiliser' },
  peatbog: { kind: 'producer', yields: { peat: 2.5 } },
  vineyard: { kind: 'producer', yields: { grapes: 2 }, grows: 'fertiliser' },
  oilwell: { kind: 'producer', yields: { oil: 3 } },
  steelmill: { kind: 'mill', takes: ['coal'], makes: 'steel' },
  chemicalworks: { kind: 'mill', takes: ['salt'], makes: 'chemicals' },
  fertiliserworks: { kind: 'mill', takes: ['chemicals', 'nitrate'], makes: 'fertiliser' },
  factory: { kind: 'mill', takes: ['steel', 'chemicals'], makes: 'goods' },
  stockyard: { kind: 'mill', takes: ['livestock'], makes: 'food' },
  papermill: { kind: 'mill', takes: ['wood'], makes: 'paper' },
  textilemill: { kind: 'mill', takes: ['cotton', 'wool'], makes: 'textiles' },
  refinery: { kind: 'mill', takes: ['oil'], makes: 'petroleum' },
  brewery: { kind: 'mill', takes: ['hops'], makes: 'beer' },
  distillery: { kind: 'mill', takes: ['grain'], makes: 'jenever' },
  winery: { kind: 'mill', takes: ['grapes'], makes: 'wine' },
};
export const isMill = type => INDUSTRY[type].kind === 'mill';
// what a producer yields a month (nothing, for a mill)
export const yieldsOf = type => INDUSTRY[type].yields ?? {};
// the cargo delivered to it that it uses: what a mill takes, or what a producer grows on
export const usesOf = type => INDUSTRY[type].takes ?? (INDUSTRY[type].grows ? [INDUSTRY[type].grows] : []);
// an industry's name, and its name for many of them: steel mills, factories, salt works
export const industryName = type => say(`industries.${type}.one`);
export const industryPlural = type => say(`industries.${type}.many`);

// Each map's economy: the wagons there are, its industries, and what towns buy besides passengers and mail (from
// towns of size 2 on, and more from cities, size 3). Each real map has its region's; `small` is the small generated
// map's, for tests (and of any map made by hand, in tests, that names none).
export const ECONOMIES = {
  small: {
    cars: ['passengers', 'mail', 'livestock', 'coal', 'steel'],
    industries: ['coalmine', 'cattlefarm', 'steelmill'],
    towns: { 2: ['livestock'], 3: ['steel'] },
  },
  us: {
    cars: ['passengers', 'mail', 'livestock', 'food', 'coal', 'steel', 'goods', 'wood', 'paper', 'cotton', 'textiles', 'oil', 'petroleum'],
    industries: ['coalmine', 'cattlefarm', 'forest', 'port', 'oilwell', 'steelmill', 'factory', 'stockyard', 'papermill', 'textilemill', 'refinery'],
    towns: { 2: ['food', 'textiles'], 3: ['goods', 'paper', 'petroleum'] },
  },
  gb: {
    cars: ['passengers', 'mail', 'livestock', 'coal', 'steel', 'goods', 'wool', 'cotton', 'textiles', 'hops', 'beer', 'salt', 'chemicals', 'nitrate', 'fertiliser'],
    industries: ['coalmine', 'cattlefarm', 'sheepfarm', 'port', 'hopgarden', 'saltworks', 'steelmill', 'chemicalworks', 'fertiliserworks', 'factory', 'textilemill', 'brewery'],
    towns: { 2: ['livestock', 'beer', 'textiles'], 3: ['goods'] },
  },
  nl: {
    cars: ['passengers', 'mail', 'livestock', 'coal', 'steel', 'goods', 'grain', 'jenever', 'food', 'cotton', 'wool', 'textiles', 'peat', 'nitrate', 'fertiliser'],
    industries: ['coalmine', 'cattlefarm', 'grainfarm', 'dairy', 'port', 'sheepfarm', 'peatbog', 'steelmill', 'fertiliserworks', 'factory', 'textilemill', 'distillery'],
    towns: { 2: ['livestock', 'food', 'jenever', 'peat', 'textiles'], 3: ['goods'] },
  },
  eu: {
    cars: ['passengers', 'mail', 'livestock', 'coal', 'steel', 'goods', 'grapes', 'wine', 'hops', 'beer', 'wool', 'textiles', 'salt', 'chemicals', 'nitrate', 'fertiliser'],
    industries: ['coalmine', 'cattlefarm', 'vineyard', 'hopgarden', 'sheepfarm', 'port', 'saltworks', 'steelmill', 'chemicalworks', 'fertiliserworks', 'factory', 'winery', 'brewery', 'textilemill'],
    towns: { 2: ['livestock', 'wine', 'beer', 'textiles'], 3: ['goods'] },
  },
};
export const economyOf = world => ECONOMIES[world.economy ?? 'small'];
// what a town of this size buys, besides passengers and mail
export const townBuys = (eco, size) => [...(size >= 2 ? eco.towns[2] : []), ...(size >= 3 ? eco.towns[3] : [])];

export function catchment(world, cx, cy, radius) {
  const supply = {}, demand = new Set(), cities = new Set(), industries = [];
  const eco = economyOf(world), carried = new Set(eco.cars);
  const add = (kind, amount) => { supply[kind] = (supply[kind] ?? 0) + amount; };
  for (let y = cy - radius; y <= cy + radius; y++) for (let x = cx - radius; x <= cx + radius; x++) {
    if (!inBounds(world, x, y)) continue;
    const i = tileIndex(world, x, y);
    const cityId = world.cityAt[i];
    if (cityId >= 0) {
      const city = world.cities[cityId];
      if (!cities.has(cityId)) for (const [kind, amount] of Object.entries(TOWN_SUPPLY)) add(kind, amount);
      cities.add(cityId);
      for (const [kind, amount] of Object.entries(CITY_SUPPLY)) add(kind, amount * (0.6 + 0.2 * city.size));
      demand.add('passengers'); demand.add('mail');
      townBuys(eco, city.size).forEach(kind => demand.add(kind));
    }
    const industryId = world.industryAt[i];
    if (industryId >= 0) {
      industries.push(world.industries[industryId]);
      const { type, level } = world.industries[industryId];
      for (const [kind, amount] of Object.entries(yieldsOf(type))) if (carried.has(kind)) add(kind, amount * LEVEL_OUTPUT[level ?? 1]);
      usesOf(type).forEach(kind => carried.has(kind) && demand.add(kind));
    }
  }
  // Mills first use what is mined or grown within the same area, up to their capacity, in the order of INDUSTRY
  // (so salt made into chemicals here can be made into goods here too).
  const mills = industries.filter(ind => isMill(ind.type)).sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
  for (const mill of mills) {
    const spec = INDUSTRY[mill.type];
    let room = converterCapacity(mill), used = 0;
    for (const kind of spec.takes) {
      const take = Math.min(room, supply[kind] ?? 0);
      if (take <= 0) continue;
      supply[kind] -= take; room -= take; used += take;
      if (supply[kind] <= 1e-9) delete supply[kind];
    }
    if (used > 0) add(spec.makes, used);
  }
  return { supply, demand, cities, industries };
}
const ORDER = Object.keys(INDUSTRY);

// Loads of local input (coal for a steel mill, hops for a brewery) a mill can use each month.
export const converterCapacity = mill => 2 * LEVEL_OUTPUT[mill.level ?? 1];
export const millCapacity = converterCapacity;

// Freight rates fall as the decades pass from the map's first year, as in the original (whose divisor is
// YEAR − (1170 + FIRST/3)): from 1830, half the rates by 1880 and a third by 1930; from 1900, more slowly.
const START_YEAR = 1830;
// The level of all fares. With running costs as in the original, a good line should pay for itself in a few years,
// not in months: money has to be the thing a railroad is short of. (Found by letting robot players of several skills
// play hundreds of games on every map: scripts/balance, and NOTES.md, Balance.)
const RATE_SCALE = 0.175;
export const rateFactor = (year, first = START_YEAR) => { const base = 1170 + first / 3; return (first - base) / (year - base); };

// Fares taper, as railway rates do: the first ten squares of a journey pay 60% more a square than the rest. So the
// short lines a new railroad can afford are worth building, and long hauls pay well but not in proportion.
const TAPER = { squares: 10, extra: 0.6 };
export const fareDistance = squares => squares + TAPER.extra * Math.min(squares, TAPER.squares);

// Pays by distance (tapering); prompt delivery earns a premium, slow delivery decays to 20%. `level`: the map's own
// fare level (scenario.fares: maps that begin with better engines pay less).
export function revenueFor(cargo, distTiles, transitDays, year = START_YEAR, first = START_YEAR, level = 1) {
  const expected = Math.max(1, distTiles * 1.5);
  const factor = Math.max(0.2, 1.5 - 0.5 * (transitDays / expected));
  return Math.round((CARGO[cargo].perTile * RATE_SCALE * level * fareDistance(distTiles) * factor * rateFactor(year, first)) / 10) * 10;
}
// What a load of `cargo` pays in this game now, carried `squares` (as the crow flies) in `days`.
export const fareIn = (game, cargo, squares, days) =>
  revenueFor(cargo, squares, days, game.date.year + game.date.month / 12, game.startYear, game.scenario?.fares ?? 1);
