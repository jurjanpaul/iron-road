// Europe in 1900: a real map like the others, at 12 km a square, from Ireland and Lisbon to Moscow
// and from Sicily and the Peloponnese to Trondheim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateEU, latLonToTile, EU_CITIES } from '../src/maps/eu.js';
import { T } from '../src/world.js';
import { tileIndex, tileIndexOf } from '../src/grid.js';

const world = generateEU();
const at = (lat, lon) => { const { x, y } = latLonToTile(lat, lon); return world.terrain[tileIndex(world, x, y)]; };
const near = (lat, lon, radius, pred) => {
  const { x, y } = latLonToTile(lat, lon);
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) if (pred(tileIndex(world, x + dx, y + dy))) return true;
  return false;
};
const water = terrain => terrain === T.OCEAN || terrain === T.LAKE;
const high = terrain => terrain === T.HILLS || terrain === T.MOUNTAINS;
const city = name => world.cities.find(city => city.name === name);
const dist = (from, to) => Math.hypot(city(from).x - city(to).x, city(from).y - city(to).y);

test('Europe: an extra large map of about 12 km squares', () => {
  assert.ok(world.w >= 270 && world.w <= 310, `width ${world.w}`);
  assert.ok(world.h >= 245 && world.h <= 275, `height ${world.h}`);
  assert.equal(world.region, 'eu');
});

test('coasts, seas and lakes where they really are', () => {
  for (const [name, lat, lon] of [['Paris', 48.86, 2.35], ['Berlin', 52.52, 13.4], ['Madrid', 40.42, -3.7], ['Vienna', 48.21, 16.37], ['Warsaw', 52.23, 21.01],
    ['Moscow', 55.76, 37.62], ['Rome', 41.9, 12.5], ['Dublin', 53.35, -6.3], ['Lyon', 45.76, 4.84], ['Kiev', 50.45, 30.52], ['Sicily', 37.6, 14.1], ['Jutland', 56.2, 9.2]])
    assert.ok(!water(at(lat, lon)), `${name} should be land`);
  for (const [name, lat, lon] of [['Bay of Biscay', 45.5, -4.0], ['North Sea', 55.5, 3.0], ['Baltic', 56.0, 18.5], ['Mediterranean', 39.0, 5.0], ['Adriatic', 43.0, 15.5],
    ['Black Sea', 43.0, 33.0], ['Tyrrhenian Sea', 40.0, 12.0], ['Gulf of Bothnia', 62.0, 20.0], ['Aegean', 38.5, 25.0], ['Irish Sea', 53.8, -5.0]])
    assert.equal(at(lat, lon), T.OCEAN, `${name} should be sea`);
  for (const [name, lat, lon] of [['Lake Ladoga', 60.8, 31.5], ['Lake Onega', 61.7, 35.5], ['Vänern', 59.0, 13.3], ['Lake Peipus', 58.7, 27.5]])
    assert.equal(at(lat, lon), T.LAKE, `${name} should be a lake`);
});

test('mountains: the Alps, Pyrenees, Carpathians, the Scandinavian range; the great plains low', () => {
  assert.equal(at(46.5, 8.3), T.MOUNTAINS, 'the Bernese Alps');
  assert.equal(at(47.05, 12.0), T.MOUNTAINS, 'the Tyrol');
  assert.equal(at(42.65, 0.6), T.MOUNTAINS, 'the Pyrenees');
  assert.equal(at(61.6, 8.3), T.MOUNTAINS, 'Jotunheimen');
  assert.ok(high(at(47.9, 24.5)), 'the Carpathians');
  assert.ok(high(at(42.3, 13.4)), 'the Apennines');
  assert.ok(high(at(43.8, 17.5)), 'the Dinaric Alps');
  assert.ok(high(at(45.2, 2.9)), 'the Massif Central');
  for (const [name, lat, lon] of [['the North German Plain', 52.6, 10.2], ['the Great Hungarian Plain', 47.0, 20.2], ['the Paris basin', 48.5, 2.5],
    ['the Po valley', 45.1, 10.0], ['Ukraine', 49.5, 32.0], ['the Netherlands', 51.9, 5.3], ['around Moscow', 55.5, 37.0]])
    assert.ok(!high(at(lat, lon)), `${name} should be low-lying`);
});

test('rivers: the Rhine, the Danube, the Elbe, the Vistula', () => {
  assert.ok(near(50.94, 6.96, 1, i => world.river[i]), 'the Rhine at Cologne');
  assert.ok(near(47.6, 19.05, 1, i => world.river[i]), 'the Danube at Budapest');
  assert.ok(near(52.13, 11.65, 1, i => world.river[i]), 'the Elbe at Magdeburg');
  assert.ok(near(52.23, 21.03, 1, i => world.river[i]), 'the Vistula at Warsaw');
});

test('the cities of 1900, on land, at true distances', () => {
  assert.ok(world.cities.length >= 140, `${world.cities.length} towns`);
  assert.equal(new Set(world.cities.map(city => city.name)).size, world.cities.length);
  assert.equal(EU_CITIES.length, world.cities.length, 'every town found a site');
  for (const city of world.cities) assert.ok(!water(world.terrain[tileIndexOf(world, city)]), `${city.name} on land`);
  for (const name of ['London', 'Paris', 'Berlin', 'Vienna', 'St. Petersburg', 'Moscow', 'Constantinople']) assert.equal(city(name)?.size, 3, name);
  const londonParis = dist('London', 'Paris');
  assert.ok(londonParis > 26 && londonParis < 32, `London–Paris ${londonParis.toFixed(1)} squares (~344 km)`);
  const berlinVienna = dist('Berlin', 'Vienna');
  assert.ok(berlinVienna > 40 && berlinVienna < 48, `Berlin–Vienna ${berlinVienna.toFixed(1)} squares (~523 km)`);
});

test('industry: the Ruhr, Silesia, the Donbas, the Black Country; ironworks and farms', () => {
  const coalNear = (lat, lon) => near(lat, lon, 2, i => world.industryAt[i] >= 0 && world.industries[world.industryAt[i]].type === 'coalmine');
  assert.ok(coalNear(51.5, 7.2), 'the Ruhr');
  assert.ok(coalNear(50.3, 18.9), 'Upper Silesia');
  assert.ok(coalNear(48.0, 37.8), 'the Donbas');
  assert.ok(coalNear(50.42, 4.4), 'Charleroi');
  assert.ok(world.industries.filter(industry => industry.type === 'steelmill').length >= 20);
  assert.ok(world.industries.filter(industry => industry.type === 'cattlefarm').length >= 120);
});
