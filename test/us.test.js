// The eastern United States: a real map, built like Great Britain's, from Maine to Georgia and
// from Lake Michigan to the Atlantic (with the Canadas along the St. Lawrence).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateUS, latLonToTile, US_CITIES } from '../src/maps/us.js';
import { T } from '../src/world.js';
import { createGame, availableLocos } from '../src/game.js';
import { tileIndex, tileIndexOf, tileXY } from '../src/grid.js';

const world = generateUS();
const at = (lat, lon) => { const { x, y } = latLonToTile(lat, lon); return world.terrain[tileIndex(world, x, y)]; };
const near = (lat, lon, radius, pred) => {
  const { x, y } = latLonToTile(lat, lon);
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) if (pred(x + dx, y + dy, tileIndex(world, x + dx, y + dy))) return true;
  return false;
};
const water = terrain => terrain === T.OCEAN || terrain === T.LAKE;
const high = terrain => terrain === T.HILLS || terrain === T.MOUNTAINS;
const city = name => world.cities.find(city => city.name === name);
const dist = (from, to) => Math.hypot(city(from).x - city(to).x, city(from).y - city(to).y);

test('the eastern United States: a map of about 11 km squares', () => {
  assert.ok(world.w >= 165 && world.w <= 195, `width ${world.w}`);
  assert.ok(world.h >= 165 && world.h <= 195, `height ${world.h}`);
  assert.equal(world.region, 'us');
});

test('coastline and the Great Lakes: land and water where they really are', () => {
  for (const [name, lat, lon] of [['Philadelphia', 39.95, -75.17], ['Pittsburgh', 40.44, -80.0], ['Atlanta', 33.75, -84.39], ['Albany', 42.65, -73.76],
    ['Columbus', 39.96, -83.0], ['the Eastern Townships', 45.4, -72.0], ['Long Island', 40.8, -73.0], ['Cape Cod', 41.7, -70.3], ['the Delmarva', 38.7, -75.5]])
    assert.ok(!water(at(lat, lon)), `${name} should be land`);
  for (const [name, lat, lon] of [['Atlantic', 38.0, -70.0], ['Gulf of Maine', 43.0, -68.5], ['Chesapeake Bay', 37.9, -76.15], ['Gulf of Mexico', 30.1, -86.0]])
    assert.equal(at(lat, lon), T.OCEAN, `${name} should be sea`);
  for (const [name, lat, lon] of [['Lake Erie', 42.2, -81.2], ['Lake Ontario', 43.6, -77.8], ['Lake Michigan', 43.0, -87.0], ['Lake Huron', 44.5, -82.5], ['Lake Champlain', 44.6, -73.3]])
    assert.equal(at(lat, lon), T.LAKE, `${name} should be a lake`);
});

test('topography: the Appalachians and the mountains of New England and New York', () => {
  assert.equal(at(35.6, -83.5), T.MOUNTAINS, 'Great Smokies');
  assert.equal(at(44.27, -71.3), T.MOUNTAINS, 'White Mountains');
  assert.equal(at(44.1, -74.0), T.MOUNTAINS, 'Adirondacks');
  assert.ok(high(at(37.6, -79.7)), 'Blue Ridge, Virginia');
  assert.ok(high(at(40.6, -78.0)), 'Allegheny Front');
  assert.ok(high(at(42.15, -74.3)), 'Catskills');
  assert.ok(high(at(43.6, -72.9)), 'Green Mountains');
  for (const [name, lat, lon] of [['Tidewater Virginia', 37.2, -76.8], ['Carolina coastal plain', 35.3, -77.6], ['Ohio', 40.0, -83.2], ['Long Island', 40.8, -73.0], ['Georgia coast', 31.8, -81.6]])
    assert.ok(!high(at(lat, lon)), `${name} should be low-lying`);
});

test('rivers: the Hudson, the Ohio, the Susquehanna and the Potomac', () => {
  assert.ok(near(42.4, -73.8, 1, (x, y, i) => world.river[i]), 'Hudson below Albany');
  assert.ok(near(39.1, -84.5, 1, (x, y, i) => world.river[i]), 'Ohio at Cincinnati');
  assert.ok(near(40.27, -76.88, 1, (x, y, i) => world.river[i]), 'Susquehanna at Harrisburg');
  assert.ok(near(39.4, -77.8, 2, (x, y, i) => world.river[i]), 'Potomac above Washington');
  for (const course of world.rivers)
    for (let k = 1; k < course.length; k++) {
      const from = course[k - 1], to = course[k];
      const [ax, ay] = tileXY(world, from), [bx, by] = tileXY(world, to);
      assert.equal(Math.abs(ax - bx) + Math.abs(ay - by), 1, 'steps are 4-adjacent');
    }
});

test('towns of 1830: the real places, on land, at true distances', () => {
  assert.ok(world.cities.length >= 70, `${world.cities.length} towns`);
  assert.equal(new Set(world.cities.map(city => city.name)).size, world.cities.length);
  assert.equal(US_CITIES.length, world.cities.length, 'every town found a site');
  for (const city of world.cities) assert.ok(!water(world.terrain[tileIndexOf(world, city)]), `${city.name} on land`);
  for (const name of ['New York', 'Philadelphia', 'Baltimore', 'Boston']) assert.equal(city(name)?.size, 3, name);
  for (const name of ['Charleston', 'Pittsburgh', 'Albany', 'Richmond', 'Cincinnati', 'Washington', 'Montreal', 'Savannah', 'Chicago']) assert.ok(city(name), name);
  assert.equal(city('Atlanta'), undefined, 'no Atlanta yet in 1830 (founded 1837, as Terminus)');
  const newYorkPhiladelphia = dist('New York', 'Philadelphia');
  assert.ok(newYorkPhiladelphia > 10 && newYorkPhiladelphia < 14, `New York–Philadelphia ${newYorkPhiladelphia.toFixed(1)} squares (~130 km)`);
  const bostonAlbany = dist('Boston', 'Albany');
  assert.ok(bostonAlbany > 20 && bostonAlbany < 26, `Boston–Albany ${bostonAlbany.toFixed(1)} squares (~240 km)`);
});

test('industry: coal in the anthracite and Pittsburgh fields, ironworks, farms', () => {
  const coalNear = (lat, lon) => near(lat, lon, 2, (x, y, i) => world.industryAt[i] >= 0 && world.industries[world.industryAt[i]].type === 'coalmine');
  assert.ok(coalNear(40.69, -76.2), 'Pottsville (anthracite)');
  assert.ok(coalNear(40.4, -79.95), 'Pittsburgh');
  assert.ok(coalNear(38.35, -81.63), 'the Kanawha');
  assert.ok(world.industries.filter(industry => industry.type === 'steelmill').length >= 8);
  assert.ok(world.industries.filter(industry => industry.type === 'cattlefarm').length >= 30);
});

test('the American scenario: the real map, dollars, its own locomotives', () => {
  const game = createGame({ map: 'us' });
  assert.equal(game.world.region, 'us');
  assert.ok(game.world.cities.some(city => city.name === 'Philadelphia'));
  assert.equal(game.scenario.currency, '$');
  assert.equal(availableLocos(game)[0].name, 'Grasshopper');
});
