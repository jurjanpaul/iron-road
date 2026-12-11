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

export function growIndustries(game) {
  for (const industry of game.world.industries) {
    const yearly = Object.values(yieldsOf(industry.type)).reduce((a, b) => a + b, 0) * 12 * LEVEL_OUTPUT[industry.level];
    // (a farm also thrives on twelve loads a year of what it grows on, fertiliser: see convertDelivery)
    const thriving = (isMill(industry.type) ? industry.carried >= 12 : industry.carried >= yearly * 0.5) || (industry.fed ?? 0) >= 12;
    if (thriving && industry.level < 4) {
      industry.level++; industry.idle = 0;
      announce(game, `${industry.name} expands`, `Output rises to level ${industry.level} thanks to reliable rail service.`, 'growth');
    } else if (industry.carried < 1) {
      industry.idle++;
      if (industry.idle >= 2 && industry.level > 1) { industry.level--; industry.idle = 0; announce(game, `${industry.name} cuts back`, 'Without rail service, output declines.', 'growth'); }
    } else industry.idle = 0;
    industry.carried = 0;
    if (industry.fed) industry.fed = 0;
  }
}

// Industries that open in a later year (oil, struck in Pennsylvania in 1859) come onto the map at the start of that
// year, on their own square or, if a town, a station or track has taken it meanwhile, the nearest free one; the news
// tells of it, and stations around them now count them. Those opened.
const OPENING_NEWS = {
  oilwell: ['Oil struck in Pennsylvania!', count => `${count} wells are drilled, and refineries open to make petroleum of their crude: new freight for the railroads.`],
};
export function openIndustries(game) {
  const { world } = game, opened = [];
  const free = i => !isWater(world.terrain[i]) && world.cityAt[i] < 0 && world.industryAt[i] < 0 && world.stationAt[i] < 0 && !world.track[i] && !world.river[i];
  for (const industry of world.industries) {
    if (!industry.opens || industry.opens > game.date.year || world.industryAt[tileIndexOf(world, industry)] === industry.id) continue;
    const site = aroundFirst(world, industry.x, industry.y, free, { to: 4 });
    if (!site) continue;
    Object.assign(industry, site);
    world.industryAt[tileIndexOf(world, site)] = industry.id;
    opened.push(industry);
  }
  if (!opened.length) return opened;
  for (const station of openStations(game)) if (opened.some(industry => Math.max(Math.abs(industry.x - station.x), Math.abs(industry.y - station.y)) <= station.radius)) refreshStation(game, station);
  for (const [type, [headline, body]] of Object.entries(OPENING_NEWS)) {
    const count = opened.filter(industry => industry.type === type).length;
    if (count) announce(game, headline, body(count), 'growth');
  }
  for (const industry of opened) game.events.push({ kind: 'industry', id: industry.id });
  return opened;
}

function growthSites(game, city, count) {
  const { world } = game;
  const taken = new Set(city.tiles.map(([x, y]) => tileIndex(world, x, y)));
  const cands = new Map();
  for (const [x, y] of city.tiles) for (const [dx, dy] of DIRS) {
    const nx = x + dx, ny = y + dy, i = tileIndex(world, nx, ny);
    if (nx < 1 || ny < 1 || nx >= world.w - 1 || ny >= world.h - 1 || taken.has(i)) continue;
    if (isWater(world.terrain[i]) || world.river[i] || world.terrain[i] === T.MOUNTAINS) continue;
    if (world.cityAt[i] >= 0 || world.industryAt[i] >= 0 || world.stationAt[i] >= 0 || world.track[i]) continue;
    cands.set(i, Math.hypot(nx - city.x, ny - city.y) + (i % 7) * 0.01);
  }
  return [...cands.entries()].sort((a, b) => a[1] - b[1]).slice(0, count).map(([i]) => tileXY(world, i));
}

export function growCities(game) {
  for (const city of game.world.cities) {
    const need = GROWTH_THRESHOLD[city.size];
    const served = city.served ?? 0;
    city.served = 0;
    if (served < need || city.tiles.length >= CITY_MAX_TILES) continue;
    const tiles = growthSites(game, city, Math.min(served >= need * 2 ? 2 : 1, CITY_MAX_TILES - city.tiles.length));
    if (!tiles.length) continue;
    for (const [x, y] of tiles) { game.world.cityAt[tileIndex(game.world, x, y)] = city.id; city.tiles.push([x, y]); }
    game.events.push({ kind: 'town', cityId: city.id, tiles });
    const size = Math.max(city.size, sizeFor(city.tiles.length));
    if (size > city.size) {
      city.size = size;
      announce(game, `${city.name} grows into a ${CITY_SIZE_NAME[size]}!`, 'The railway has put the town on the map.', 'growth', { front: size === CITY_SIZE_NAME.length - 1 }); // (a city: front-page news)
    }
  }
}
