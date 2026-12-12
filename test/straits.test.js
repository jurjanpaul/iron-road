// No train across the sea: an island's land squares never touch the mainland's (or another island's), not even
// diagonally, and named straits within one coastline (the Bosporus, the Dardanelles) are open water; where a railway
// crossed by the map's start (Anglesey, by the Britannia Bridge, in 1900) the land stays joined. New games only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateReal, mapFrame } from '../src/maps/real.js';
import { EU } from '../src/maps/eu.js';
import { GB } from '../src/maps/gb.js';
import { US } from '../src/maps/us.js';
import { NL } from '../src/maps/nl.js';
import { isWater } from '../src/world.js';
import { tileIndex, tileIndexOf, tileXY } from '../src/grid.js';

const now = generateReal(EU);
const frame = mapFrame(EU);
const square = ([lat, lon]) => frame.latLonToTile(lat, lon);
const town = (world, name) => world.cities.find(city => city.name === name);
// can track get from a to b over land (squares side by side or diagonal)?
function reach(world, from, to) {
  const seen = new Uint8Array(world.w * world.h), start = tileIndexOf(world, from), goal = tileIndexOf(world, to), todo = [start];
  if (isWater(world.terrain[start]) || isWater(world.terrain[goal])) return false;
  seen[start] = 1;
  while (todo.length) {
    const i = todo.pop();
    if (i === goal) return true;
    const [x, y] = tileXY(world, i);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy, j = tileIndex(world, nx, ny);
      if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h || seen[j] || isWater(world.terrain[j])) continue;
      seen[j] = 1; todo.push(j);
    }
  }
  return false;
}

test('Sicily: no track to the mainland (the Strait of Messina)', () => {
  assert.equal(reach(now, town(now, 'Palermo'), town(now, 'Naples')), false);
  assert.equal(reach(now, town(now, 'Catania'), town(now, 'Naples')), false);
  assert.ok(reach(now, town(now, 'Palermo'), town(now, 'Catania')), 'across Sicily, yes');
});

test('nor from Zealand to Jutland, nor across the Bosporus', () => {
  assert.equal(reach(now, town(now, 'Copenhagen'), town(now, 'Hamburg')), false);
  assert.equal(reach(now, town(now, 'Constantinople'), square([40.19, 29.06])), false, 'Asia Minor (Bursa)');
  assert.ok(reach(now, town(now, 'Constantinople'), town(now, 'Adrianople')), 'Thrace, yes');
});

test('Anglesey stays joined to Wales (a railway bridge since 1850)', () => {
  assert.ok(reach(now, square([53.28, -4.4]), town(now, 'London')));
});

test('no island touches other land, anywhere (but Anglesey)', () => {
  for (const [name, def] of [['Europe', EU], ['Great Britain', GB], ['the US', US], ['the Netherlands', NL]]) {
    const world = generateReal(def);
    assert.ok(Array.isArray(world.coastOf), `${name}: each land square's coast is known`);
    for (let y = 0; y < world.h; y++) for (let x = 0; x < world.w; x++) {
      const i = tileIndex(world, x, y);
      if (isWater(world.terrain[i])) continue;
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        const nx = x + dx, ny = y + dy, j = tileIndex(world, nx, ny);
        if (nx < 0 || nx >= world.w || ny >= world.h || isWater(world.terrain[j])) continue;
        assert.equal(world.coastOf[i], world.coastOf[j], `${name}: ${x},${y} and ${nx},${ny} are on different coasts`);
      }
    }
    for (const city of world.cities) assert.ok(!isWater(world.terrain[tileIndexOf(world, city)]), `${name}: ${city.name} on land`);
  }
});
