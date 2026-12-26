// Both real maps keep their geography from game to game; town sizes and industries vary a little.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateGB } from '../src/maps/gb.js';
import { generateUS } from '../src/maps/us.js';
import { createGame } from '../src/game.js';
import { encodeGame, decodeGame } from '../src/save.js';

// (towns and industries by their names, as they were kept before they had titles)
const byName = thing => (thing?.title ? Object.fromEntries(Object.entries(thing).map(([key, value]) => (key === 'title' ? ['name', thing.name] : [key, value]))) : thing);
const fingerprint = world => {
  const hash = createHash('sha256');
  for (const [key, value] of Object.entries(world).sort(([a], [b]) => a.localeCompare(b))) hash.update(key + ':' + (ArrayBuffer.isView(value) ? Buffer.from(value.buffer).toString('base64') : JSON.stringify(Array.isArray(value) ? value.map(byName) : value)));
  return hash.digest('hex').slice(0, 16);
};
const towns = world => world.cities.map(city => `${city.name}:${city.size}:${city.tiles.length}`).join();
const industry = world => world.industries.map(industry => `${industry.type}@${industry.x},${industry.y}`).join();

// A save keeps only what differs from a fresh map, so the map a save was made on must come back exactly: a change
// to a map is a new save format (see save.js). Intended? Then put the new fingerprint here.
test('without variation, Great Britain is exactly the same map every time', () => {
  assert.equal(fingerprint(generateGB()), '434e42db5faa0bb6'); // (fingerprinted in key order since 29 November 2026)
});

for (const [name, generate] of [['Great Britain', generateGB], ['the eastern United States', generateUS]]) {
  test(`${name}: the same variation gives the same map`, () => {
    const first = generate({ vary: 'abc' }), second = generate({ vary: 'abc' });
    assert.equal(fingerprint(first), fingerprint(second));
  });

  test(`${name}: another game, the same land and towns; their sizes and the industries differ`, () => {
    const plain = generate(), games = ['a', 'b', 'c', 'd'].map(vary => generate({ vary }));
    for (const world of games) {
      assert.deepEqual(world.terrain, plain.terrain, 'the land');
      assert.deepEqual(world.river, plain.river, 'the rivers');
      assert.deepEqual(world.cities.map(city => [city.name, city.x, city.y]), games[0].cities.map(city => [city.name, city.x, city.y]), 'the towns, where they are, in every game');
      world.cities.forEach((city, k) => {
        const was = plain.cities[k].size;
        assert.ok(was === 3 ? city.size === 3 : Math.abs(city.size - was) <= 1, `${city.name}: size ${was} → ${city.size}`);
      });
    }
    assert.equal(new Set(games.map(towns)).size, 4, 'town sizes differ between games');
    assert.equal(new Set(games.map(industry)).size, 4, 'and so does the industry');
  });
}

test('the coalfields stay coalfields: in every game there is coal in the main ones', () => {
  const coalNear = (world, x, y, radius) => world.industries.some(industry => industry.type === 'coalmine' && Math.hypot(industry.x - x, industry.y - y) <= radius);
  for (const vary of ['a', 'b', 'c', 'd', 'e', 'f']) {
    const us = generateUS({ vary }), gb = generateGB({ vary });
    const pitt = us.cities.find(city => city.name === 'Pottsville'), merthyr = gb.cities.find(city => city.name === 'Merthyr Tydfil');
    assert.ok(coalNear(us, pitt.x, pitt.y, 4), `anthracite near Pottsville (${vary})`);
    assert.ok(coalNear(gb, merthyr.x, merthyr.y, 6), `South Wales coal (${vary})`);
  }
});

test('a game on a real map remembers its variation, and a save brings back the same map', async () => {
  const game = createGame({ map: 'us', vary: 'xyz' });
  assert.deepEqual(game.worldSpec, { map: 'us', vary: 'xyz' });
  assert.equal(towns(game.world), towns(generateUS({ vary: 'xyz' })));
  const back = await decodeGame(await encodeGame(game));
  assert.equal(fingerprint(back.world), fingerprint(game.world));
});

test('a seed without a map makes the small generated map, for tests', () => {
  const game = createGame({ seed: 'x' });
  assert.deepEqual(game.worldSpec, { map: 'us', seed: 'x', w: 144, h: 96 });
  assert.equal(game.world.economy, 'small');
  assert.equal(game.world.region, undefined);
});
