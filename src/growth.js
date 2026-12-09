// Towns grow into cities, and industries expand or shrink, with the traffic they get.
import { DIRS } from './dirs.js';
import { LEVEL_OUTPUT, isMill, yieldsOf } from './economy.js';
import { isWater, T } from './world.js';
import { aroundFirst, tileIndex, tileIndexOf, tileXY } from './grid.js';
import { announce, openStations } from './company.js';
import { refreshStation } from './stations.js';

const CITY_SIZE_NAME = ['', 'village', 'town', 'city'];
const GROWTH_THRESHOLD = [0, 6, 14, 24]; // loads of passengers & mail a year
const sizeFor = tiles => (tiles <= 3 ? 1 : tiles <= 8 ? 2 : 3);
// A city spreads no further than this many squares (about twice the largest town at the start of a real map):
// unchecked, the best-served cities swallowed whole countries over the decades, and every square is drawn.
export const CITY_MAX_TILES = 20;

export function growIndustries(g) {
  for (const ind of g.world.industries) {
    const yearly = Object.values(yieldsOf(ind.type)).reduce((a, b) => a + b, 0) * 12 * LEVEL_OUTPUT[ind.level];
    // (a farm also thrives on twelve loads a year of what it grows on, fertiliser: see convertDelivery)
    const thriving = (isMill(ind.type) ? ind.carried >= 12 : ind.carried >= yearly * 0.5) || (ind.fed ?? 0) >= 12;
    if (thriving && ind.level < 4) {
      ind.level++; ind.idle = 0;
      announce(g, `${ind.name} expands`, `Output rises to level ${ind.level} thanks to reliable rail service.`, 'growth');
    } else if (ind.carried < 1) {
      ind.idle++;
      if (ind.idle >= 2 && ind.level > 1) { ind.level--; ind.idle = 0; announce(g, `${ind.name} cuts back`, 'Without rail service, output declines.', 'growth'); }
    } else ind.idle = 0;
    ind.carried = 0;
    if (ind.fed) ind.fed = 0;
  }
}

// Industries that open in a later year (oil, struck in Pennsylvania in 1859) come onto the map at the start of that
// year, on their own square or, if a town, a station or track has taken it meanwhile, the nearest free one; the news
// tells of it, and stations around them now count them. Those opened.
const OPENING_NEWS = {
  oilwell: ['Oil struck in Pennsylvania!', n => `${n} wells are drilled, and refineries open to make petroleum of their crude: new freight for the railroads.`],
};
export function openIndustries(g) {
  const { world } = g, opened = [];
  const free = i => !isWater(world.terrain[i]) && world.cityAt[i] < 0 && world.industryAt[i] < 0 && world.stationAt[i] < 0 && !world.track[i] && !world.river[i];
  for (const ind of world.industries) {
    if (!ind.opens || ind.opens > g.date.year || world.industryAt[tileIndexOf(world, ind)] === ind.id) continue;
    const site = aroundFirst(world, ind.x, ind.y, free, { to: 4 });
    if (!site) continue;
    Object.assign(ind, site);
    world.industryAt[tileIndexOf(world, site)] = ind.id;
    opened.push(ind);
  }
  if (!opened.length) return opened;
  for (const s of openStations(g)) if (opened.some(i => Math.max(Math.abs(i.x - s.x), Math.abs(i.y - s.y)) <= s.radius)) refreshStation(g, s);
  for (const [type, [headline, body]] of Object.entries(OPENING_NEWS)) {
    const n = opened.filter(i => i.type === type).length;
    if (n) announce(g, headline, body(n), 'growth');
  }
  for (const i of opened) g.events.push({ kind: 'industry', id: i.id });
  return opened;
}

function growthSites(g, city, n) {
  const { world } = g;
  const taken = new Set(city.tiles.map(([x, y]) => tileIndex(world, x, y)));
  const cands = new Map();
  for (const [x, y] of city.tiles) for (const [dx, dy] of DIRS) {
    const nx = x + dx, ny = y + dy, i = tileIndex(world, nx, ny);
    if (nx < 1 || ny < 1 || nx >= world.w - 1 || ny >= world.h - 1 || taken.has(i)) continue;
    if (isWater(world.terrain[i]) || world.river[i] || world.terrain[i] === T.MOUNTAINS) continue;
    if (world.cityAt[i] >= 0 || world.industryAt[i] >= 0 || world.stationAt[i] >= 0 || world.track[i]) continue;
    cands.set(i, Math.hypot(nx - city.x, ny - city.y) + (i % 7) * 0.01);
  }
  return [...cands.entries()].sort((a, b) => a[1] - b[1]).slice(0, n).map(([i]) => tileXY(world, i));
}

export function growCities(g) {
  for (const city of g.world.cities) {
    const need = GROWTH_THRESHOLD[city.size];
    const served = city.served ?? 0;
    city.served = 0;
    if (served < need || city.tiles.length >= CITY_MAX_TILES) continue;
    const tiles = growthSites(g, city, Math.min(served >= need * 2 ? 2 : 1, CITY_MAX_TILES - city.tiles.length));
    if (!tiles.length) continue;
    for (const [x, y] of tiles) { g.world.cityAt[tileIndex(g.world, x, y)] = city.id; city.tiles.push([x, y]); }
    g.events.push({ kind: 'town', cityId: city.id, tiles });
    const size = Math.max(city.size, sizeFor(city.tiles.length));
    if (size > city.size) {
      city.size = size;
      announce(g, `${city.name} grows into a ${CITY_SIZE_NAME[size]}!`, 'The railway has put the town on the map.', 'growth', { front: size === CITY_SIZE_NAME.length - 1 }); // (a city: front-page news)
    }
  }
}
