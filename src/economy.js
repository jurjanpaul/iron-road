import { inBounds } from './world.js';

// Every kind of cargo; each map carries only those of its economy (ECONOMIES).
export const CARGO = {
  mail: { name: 'Mail', perTile: 520, color: 0x2f5d50 },
  passengers: { name: 'Passengers', perTile: 400, color: 0x7a2a2a },
  livestock: { name: 'Livestock', perTile: 330, color: 0x8a5a2b },
  coal: { name: 'Coal', perTile: 260, color: 0x2b2b2b },
  steel: { name: 'Steel', perTile: 380, color: 0x5d7286 },
  goods: { name: 'Goods', perTile: 450, color: 0x5b4a8a },
  food: { name: 'Food', perTile: 420, color: 0x3f7a8c },
  wood: { name: 'Wood', perTile: 240, color: 0x7b5b34 },
  paper: { name: 'Paper', perTile: 360, color: 0xa89878 },
  cotton: { name: 'Cotton', perTile: 300, color: 0xb8b09a },
  wool: { name: 'Wool', perTile: 300, color: 0x8f8470 },
  textiles: { name: 'Textiles', perTile: 430, color: 0x9c3f6b },
  oil: { name: 'Oil', perTile: 280, color: 0x3d3226 },
  petroleum: { name: 'Petroleum', perTile: 360, color: 0xa0782a },
  hops: { name: 'Hops', perTile: 320, color: 0x6f8f3a },
  beer: { name: 'Beer', perTile: 400, color: 0xb0662a },
  salt: { name: 'Salt', perTile: 250, color: 0x9aa3a8 },
  chemicals: { name: 'Chemicals', perTile: 380, color: 0x4d8a7a },
  grain: { name: 'Grain', perTile: 270, color: 0xc29a3a },
  jenever: { name: 'Jenever', perTile: 420, color: 0x6f8696 },
  peat: { name: 'Peat', perTile: 220, color: 0x5a4632 },
  grapes: { name: 'Grapes', perTile: 330, color: 0x5c2a4d },
  wine: { name: 'Wine', perTile: 440, color: 0x7a1e34 },
  nitrate: { name: 'Nitrate', perTile: 290, color: 0xb8ae94 },
  fertiliser: { name: 'Fertiliser', perTile: 320, color: 0x7a6a34 },
};
export const LEVEL_OUTPUT = [0, 1, 1.6, 2.2, 2.8];
export const CARGO_TYPES = Object.keys(CARGO);

// Monthly supply (in carloads) contributed by one tile.
const CITY_SUPPLY = { passengers: 0.55, mail: 0.3 };
// What each industry produces each month (supply), or takes (demand) and turns into another cargo (makes), as
// steel mills turn coal into steel; mills are listed after their suppliers, so a chain works within one area
// (salt into chemicals into goods). A port lands what its region carries (cotton, Chilean nitrate). Farms that
// `fertilise` accept fertiliser, which counts towards their growth (see convertDelivery).
export const INDUSTRY = {
  coalmine: { supply: { coal: 2.5 }, demand: [] },
  farm: { supply: { livestock: 2 }, demand: [], fertilise: true },
  forest: { supply: { wood: 2 }, demand: [] },
  harbour: { supply: { cotton: 2.5, nitrate: 2 }, demand: [] },
  sheepfarm: { supply: { wool: 2 }, demand: [] },
  hopgarden: { supply: { hops: 2 }, demand: [], fertilise: true },
  saltworks: { supply: { salt: 2.5 }, demand: [] },
  grainfarm: { supply: { grain: 2 }, demand: [], fertilise: true },
  dairy: { supply: { food: 2 }, demand: [], fertilise: true },
  peatbog: { supply: { peat: 2.5 }, demand: [] },
  vineyard: { supply: { grapes: 2 }, demand: [], fertilise: true },
  oilwell: { supply: { oil: 3 }, demand: [] },
  steelmill: { supply: {}, demand: ['coal'], makes: 'steel' },
  chemicalworks: { supply: {}, demand: ['salt'], makes: 'chemicals' },
  fertiliserworks: { supply: {}, demand: ['chemicals', 'nitrate'], makes: 'fertiliser' },
  factory: { supply: {}, demand: ['steel', 'chemicals'], makes: 'goods' },
  stockyard: { supply: {}, demand: ['livestock'], makes: 'food' },
  papermill: { supply: {}, demand: ['wood'], makes: 'paper' },
  textilemill: { supply: {}, demand: ['cotton', 'wool'], makes: 'textiles' },
  refinery: { supply: {}, demand: ['oil'], makes: 'petroleum' },
  brewery: { supply: {}, demand: ['hops'], makes: 'beer' },
  distillery: { supply: {}, demand: ['grain'], makes: 'jenever' },
  winery: { supply: {}, demand: ['grapes'], makes: 'wine' },
};

// Each map's economy: the wagons there are, its industries, and what towns buy besides passengers and mail (from
// towns of size 2 on, and more from cities, size 3). `classic`: the first economy, kept by games saved before
// December 2026 and the generated map; the real maps' since then are their region's, as in the original.
export const ECONOMIES = {
  classic: {
    cars: ['passengers', 'mail', 'livestock', 'coal', 'steel'],
    industries: ['coalmine', 'farm', 'steelmill'],
    towns: { 2: ['livestock'], 3: ['steel'] },
  },
  us: {
    cars: ['passengers', 'mail', 'livestock', 'food', 'coal', 'steel', 'goods', 'wood', 'paper', 'cotton', 'textiles', 'oil', 'petroleum'],
    industries: ['coalmine', 'farm', 'forest', 'harbour', 'oilwell', 'steelmill', 'factory', 'stockyard', 'papermill', 'textilemill', 'refinery'],
    towns: { 2: ['food', 'textiles'], 3: ['goods', 'paper', 'petroleum'] },
  },
  gb: {
    cars: ['passengers', 'mail', 'livestock', 'coal', 'steel', 'goods', 'wool', 'cotton', 'textiles', 'hops', 'beer', 'salt', 'chemicals', 'nitrate', 'fertiliser'],
    industries: ['coalmine', 'farm', 'sheepfarm', 'harbour', 'hopgarden', 'saltworks', 'steelmill', 'chemicalworks', 'fertiliserworks', 'factory', 'textilemill', 'brewery'],
    towns: { 2: ['livestock', 'beer', 'textiles'], 3: ['goods'] },
  },
  nl: {
    cars: ['passengers', 'mail', 'livestock', 'coal', 'steel', 'goods', 'grain', 'jenever', 'food', 'cotton', 'wool', 'textiles', 'peat', 'nitrate', 'fertiliser'],
    industries: ['coalmine', 'farm', 'grainfarm', 'dairy', 'harbour', 'sheepfarm', 'peatbog', 'steelmill', 'fertiliserworks', 'factory', 'textilemill', 'distillery'],
    towns: { 2: ['livestock', 'food', 'jenever', 'peat', 'textiles'], 3: ['goods'] },
  },
  eu: {
    cars: ['passengers', 'mail', 'livestock', 'coal', 'steel', 'goods', 'grapes', 'wine', 'hops', 'beer', 'wool', 'textiles', 'salt', 'chemicals', 'nitrate', 'fertiliser'],
    industries: ['coalmine', 'farm', 'vineyard', 'hopgarden', 'sheepfarm', 'harbour', 'saltworks', 'steelmill', 'chemicalworks', 'fertiliserworks', 'factory', 'winery', 'brewery', 'textilemill'],
    towns: { 2: ['livestock', 'wine', 'beer', 'textiles'], 3: ['goods'] },
  },
};
export const economyOf = world => ECONOMIES[world.economy ?? 'classic'];
// what a town of this size buys, besides passengers and mail
export const townBuys = (eco, size) => [...(size >= 2 ? eco.towns[2] : []), ...(size >= 3 ? eco.towns[3] : [])];

export function catchment(world, cx, cy, r) {
  const supply = {}, demand = new Set(), cities = new Set(), industries = [];
  const eco = economyOf(world), carried = new Set(eco.cars);
  const add = (k, v) => { supply[k] = (supply[k] ?? 0) + v; };
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    if (!inBounds(world, x, y)) continue;
    const i = y * world.w + x;
    const c = world.cityAt[i];
    if (c >= 0) {
      const city = world.cities[c];
      cities.add(c);
      for (const [k, v] of Object.entries(CITY_SUPPLY)) add(k, v * (0.6 + 0.2 * city.size));
      demand.add('passengers'); demand.add('mail');
      townBuys(eco, city.size).forEach(k => demand.add(k));
    }
    const ind = world.industryAt[i];
    if (ind >= 0) {
      const spec = INDUSTRY[world.industries[ind].type];
      industries.push(world.industries[ind]);
      for (const [k, v] of Object.entries(spec.supply)) if (carried.has(k)) add(k, v * LEVEL_OUTPUT[world.industries[ind].level ?? 1]);
      spec.demand.forEach(d => carried.has(d) && demand.add(d));
      if (spec.fertilise && carried.has('fertiliser')) demand.add('fertiliser');
    }
  }
  // Mills first use what is mined or grown within the same area, up to their capacity, in the order of INDUSTRY
  // (so salt made into chemicals here can be made into goods here too).
  const mills = industries.filter(i => INDUSTRY[i.type].makes).sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
  for (const mill of mills) {
    const spec = INDUSTRY[mill.type];
    let room = converterCapacity(mill), used = 0;
    for (const k of spec.demand) {
      const take = Math.min(room, supply[k] ?? 0);
      if (take <= 0) continue;
      supply[k] -= take; room -= take; used += take;
      if (supply[k] <= 1e-9) delete supply[k];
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
export const START_YEAR = 1830;
// With running costs as in the original, a good train should pay for itself in a year or two, not months.
export const RATE_SCALE = 0.3;
export const rateFactor = (year, first = START_YEAR) => { const base = 1170 + first / 3; return (first - base) / (year - base); };

// Pays by distance; prompt delivery earns a premium, slow delivery decays to 20%.
export function revenueFor(cargo, distTiles, transitDays, year = START_YEAR, first = START_YEAR) {
  const expected = Math.max(1, distTiles * 1.5);
  const factor = Math.max(0.2, 1.5 - 0.5 * (transitDays / expected));
  return Math.round((CARGO[cargo].perTile * RATE_SCALE * distTiles * factor * rateFactor(year, first)) / 10) * 10;
}
