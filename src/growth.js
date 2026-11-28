// Towns grow into cities, and industries expand or shrink, with the traffic they get.
import { DIRS } from './dirs.js';
import { INDUSTRY, LEVEL_OUTPUT } from './economy.js';
import { isWater, T } from './world.js';
import { announce } from './company.js';

const CITY_SIZE_NAME = ['', 'village', 'town', 'city'];
const GROWTH_THRESHOLD = [0, 6, 14, 24]; // loads of passengers & mail a year
const sizeFor = tiles => (tiles <= 3 ? 1 : tiles <= 8 ? 2 : 3);
// A city spreads no further than this many squares (about twice the largest town at the start of a real map):
// unchecked, the best-served cities swallowed whole countries over the decades, and every square is drawn.
export const CITY_MAX_TILES = 20;

export function growIndustries(g) {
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

export function growCities(g) {
  for (const city of g.world.cities) {
    const need = GROWTH_THRESHOLD[city.size];
    const served = city.served ?? 0;
    city.served = 0;
    if (served < need || city.tiles.length >= CITY_MAX_TILES) continue;
    const tiles = growthSites(g, city, Math.min(served >= need * 2 ? 2 : 1, CITY_MAX_TILES - city.tiles.length));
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
