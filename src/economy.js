import { inBounds } from './world.js';

export const CARGO = {
  mail: { name: 'Mail', perTile: 520, color: 0x2f5d50 },
  passengers: { name: 'Passengers', perTile: 400, color: 0x7a2a2a },
  livestock: { name: 'Livestock', perTile: 330, color: 0x8a5a2b },
  coal: { name: 'Coal', perTile: 260, color: 0x2b2b2b },
  steel: { name: 'Steel', perTile: 380, color: 0x5d7286 },
};
export const LEVEL_OUTPUT = [0, 1, 1.6, 2.2, 2.8];
export const CARGO_TYPES = Object.keys(CARGO);

// Monthly supply (in carloads) contributed by one tile.
const CITY_SUPPLY = { passengers: 0.55, mail: 0.3 };
export const INDUSTRY = {
  coalmine: { supply: { coal: 2.5 }, demand: [] },
  farm: { supply: { livestock: 2 }, demand: [] },
  steelmill: { supply: {}, demand: ['coal'] },
};

export function catchment(world, cx, cy, r) {
  const supply = {}, demand = new Set(), cities = new Set(), industries = [];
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
      if (city.size >= 2) demand.add('livestock');
      if (city.size >= 3) demand.add('steel');
    }
    const ind = world.industryAt[i];
    if (ind >= 0) {
      const spec = INDUSTRY[world.industries[ind].type];
      industries.push(world.industries[ind]);
      for (const [k, v] of Object.entries(spec.supply)) add(k, v * LEVEL_OUTPUT[world.industries[ind].level ?? 1]);
      spec.demand.forEach(d => demand.add(d));
    }
  }
  // Steel mills first use coal mined within the same area, up to their capacity.
  let coal = supply.coal ?? 0;
  for (const mill of industries.filter(i => i.type === 'steelmill')) {
    const used = Math.min(coal, millCapacity(mill));
    if (used <= 0) continue;
    coal -= used;
    add('steel', used);
  }
  if (supply.coal != null) { if (coal > 1e-9) supply.coal = coal; else delete supply.coal; }
  return { supply, demand, cities, industries };
}

// Loads of local coal a mill can use each month.
export const millCapacity = mill => 2 * LEVEL_OUTPUT[mill.level ?? 1];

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
