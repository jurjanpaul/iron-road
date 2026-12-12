import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateGB, latLonToTile, GB_CITIES } from '../src/maps/gb.js';
import { T } from '../src/world.js';
import { createGame, availableLocos } from '../src/game.js';
import { tileIndex, tileIndexOf, tileXY } from '../src/grid.js';

const world = generateGB();
const at = (lat, lon) => { const { x, y } = latLonToTile(lat, lon); return world.terrain[tileIndex(world, x, y)]; };
const near = (lat, lon, radius, pred) => {
  const { x, y } = latLonToTile(lat, lon);
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) if (pred(x + dx, y + dy, tileIndex(world, x + dx, y + dy))) return true;
  return false;
};
const water = terrain => terrain === T.OCEAN || terrain === T.LAKE;
const high = terrain => terrain === T.HILLS || terrain === T.MOUNTAINS;

test('Great Britain: a tall map of about 6 km squares', () => {
  assert.ok(world.w >= 85 && world.w <= 100, `width ${world.w}`);
  assert.ok(world.h >= 155 && world.h <= 175, `height ${world.h}`);
  assert.equal(world.region, 'gb');
});

test('coastline: land and sea where they really are', () => {
  for (const [name, lat, lon] of [['London', 51.51, -0.13], ['Birmingham', 52.49, -1.89], ['Isle of Wight', 50.67, -1.3], ['Anglesey', 53.27, -4.35], ['Highlands', 57.2, -4.5], ['Belfast hills', 54.65, -6.1]])
    assert.ok(!water(at(lat, lon)), `${name} should be land`);
  for (const [name, lat, lon] of [['North Sea', 54.5, 1.2], ['Irish Sea', 53.9, -4.8], ['Bristol Channel', 51.3, -3.9], ['English Channel', 50.3, -1.5], ['Moray Firth', 57.8, -3.2], ['the Wash', 52.95, 0.3]])
    assert.ok(water(at(lat, lon)), `${name} should be water`);
});

test('topography: the real uplands and lowlands', () => {
  assert.equal(at(56.8, -5.0), T.MOUNTAINS, 'Ben Nevis');
  assert.equal(at(57.08, -3.65), T.MOUNTAINS, 'Cairngorms');
  assert.ok(high(at(53.07, -3.95)), 'Snowdonia');
  assert.ok(high(at(54.48, -3.1)), 'Lake District');
  assert.ok(high(at(54.25, -2.15)), 'Pennines');
  assert.ok(high(at(50.58, -3.92)), 'Dartmoor');
  assert.ok(high(at(51.88, -3.45)), 'Brecon Beacons');
  for (const [name, lat, lon] of [['Fens', 52.5, 0.05], ['London', 51.51, -0.13], ['Vale of York', 54.0, -1.3], ['Norfolk', 52.7, 1.0]])
    assert.ok(!high(at(lat, lon)), `${name} should be low-lying`);
});

test('rivers: the Thames, Severn and Trent flow to the sea', () => {
  assert.ok(near(51.47, -0.97, 1, (x, y, i) => world.river[i]), 'Thames at Reading');
  assert.ok(near(52.19, -2.22, 1, (x, y, i) => world.river[i]), 'Severn at Worcester');
  assert.ok(near(52.94, -1.13, 1, (x, y, i) => world.river[i]), 'Trent at Nottingham');
  for (const course of world.rivers) {
    for (let k = 1; k < course.length; k++) {
      const from = course[k - 1], to = course[k];
      const [ax, ay] = tileXY(world, from), [bx, by] = tileXY(world, to);
      assert.equal(Math.abs(ax - bx) + Math.abs(ay - by), 1, 'steps are 4-adjacent');
    }
  }
});

test('towns: the real places, on land, at true distances', () => {
  assert.ok(world.cities.length >= 45, `${world.cities.length} towns`);
  assert.equal(new Set(world.cities.map(city => city.name)).size, world.cities.length);
  for (const city of world.cities) assert.ok(!water(world.terrain[tileIndexOf(world, city)]), `${city.name} on land`);
  const city = name => world.cities.find(city => city.name === name);
  for (const name of ['London', 'Manchester', 'Glasgow', 'Edinburgh', 'Cardiff', 'Belfast']) assert.ok(city(name), name);
  assert.equal(city('London').size, 3);
  const distance = Math.hypot(city('Glasgow').x - city('Edinburgh').x, city('Glasgow').y - city('Edinburgh').y);
  assert.ok(distance > 10 && distance < 14, `Glasgow–Edinburgh ${distance.toFixed(1)} squares (~71 km)`);
  assert.equal(GB_CITIES.length, world.cities.length);
});

test('industry: coal in the real coalfields, ironworks beside them', () => {
  const coalNear = (lat, lon) => near(lat, lon, 2, (x, y, i) => world.industryAt[i] >= 0 && world.industries[world.industryAt[i]].type === 'coalmine');
  assert.ok(coalNear(51.7, -3.45), 'South Wales');
  assert.ok(coalNear(54.85, -1.6), 'Durham & Northumberland');
  assert.ok(coalNear(53.55, -1.45), 'Yorkshire');
  assert.ok(coalNear(55.8, -4.0), 'Lanarkshire');
  assert.ok(world.industries.filter(industry => industry.type === 'steelmill').length >= 6);
  assert.ok(world.industries.filter(industry => industry.type === 'cattlefarm').length >= 15);
});

test('British scenario: own locomotives, pounds sterling, its own newspaper', () => {
  const game = createGame({ map: 'gb' });
  assert.equal(game.world.region, 'gb');
  assert.equal(game.scenario.currency, '£');
  assert.equal(availableLocos(game)[0].name, 'Locomotion No. 1');
  assert.match(game.scenario.gazette, /Railway Times/);
  const us = createGame({ seed: 'x' });
  assert.equal(us.scenario.currency, '$');
  assert.equal(availableLocos(us)[0].name, 'Grasshopper');
});
