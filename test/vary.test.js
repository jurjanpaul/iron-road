// Both real maps keep their geography from game to game; town sizes and industries vary a little.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateGB } from '../src/maps/gb.js';
import { generateUS } from '../src/maps/us.js';
import { createGame } from '../src/game.js';
import { encodeGame, decodeGame } from '../src/save.js';

const fingerprint = w => {
  const h = createHash('sha256');
  for (const [k, v] of Object.entries(w).sort(([a], [b]) => a.localeCompare(b))) h.update(k + ':' + (ArrayBuffer.isView(v) ? Buffer.from(v.buffer).toString('base64') : JSON.stringify(v)));
  return h.digest('hex').slice(0, 16);
};
const towns = w => w.cities.map(c => `${c.name}:${c.size}:${c.tiles.length}`).join();
const industry = w => w.industries.map(i => `${i.type}@${i.x},${i.y}`).join();

// A save keeps only what differs from a fresh map, so the map a save was made on must come back exactly: a change
// to a map is a new save format (see save.js). Intended? Then put the new fingerprint here.
test('without variation, Great Britain is exactly the same map every time', () => {
  assert.equal(fingerprint(generateGB()), '434e42db5faa0bb6'); // (fingerprinted in key order since 29 November 2026)
});

for (const [name, generate] of [['Great Britain', generateGB], ['the eastern United States', generateUS]]) {
  test(`${name}: the same variation gives the same map`, () => {
    const a = generate({ vary: 'abc' }), b = generate({ vary: 'abc' });
    assert.equal(fingerprint(a), fingerprint(b));
  });

  test(`${name}: another game, the same land and towns; their sizes and the industries differ`, () => {
    const plain = generate(), games = ['a', 'b', 'c', 'd'].map(vary => generate({ vary }));
    for (const g of games) {
      assert.deepEqual(g.terrain, plain.terrain, 'the land');
      assert.deepEqual(g.river, plain.river, 'the rivers');
      assert.deepEqual(g.cities.map(c => [c.name, c.x, c.y]), games[0].cities.map(c => [c.name, c.x, c.y]), 'the towns, where they are, in every game');
      g.cities.forEach((c, k) => {
        const was = plain.cities[k].size;
        assert.ok(was === 3 ? c.size === 3 : Math.abs(c.size - was) <= 1, `${c.name}: size ${was} → ${c.size}`);
      });
    }
    assert.equal(new Set(games.map(towns)).size, 4, 'town sizes differ between games');
    assert.equal(new Set(games.map(industry)).size, 4, 'and so does the industry');
  });
}

test('the coalfields stay coalfields: in every game there is coal in the main ones', () => {
  const coalNear = (w, x, y, r) => w.industries.some(i => i.type === 'coalmine' && Math.hypot(i.x - x, i.y - y) <= r);
  for (const vary of ['a', 'b', 'c', 'd', 'e', 'f']) {
    const us = generateUS({ vary }), gb = generateGB({ vary });
    const pitt = us.cities.find(c => c.name === 'Pottsville'), merthyr = gb.cities.find(c => c.name === 'Merthyr Tydfil');
    assert.ok(coalNear(us, pitt.x, pitt.y, 4), `anthracite near Pottsville (${vary})`);
    assert.ok(coalNear(gb, merthyr.x, merthyr.y, 6), `South Wales coal (${vary})`);
  }
});

test('a game on a real map remembers its variation, and a save brings back the same map', async () => {
  const g = createGame({ map: 'us', vary: 'xyz' });
  assert.deepEqual(g.worldSpec, { map: 'us', vary: 'xyz' });
  assert.equal(towns(g.world), towns(generateUS({ vary: 'xyz' })));
  const back = await decodeGame(await encodeGame(g));
  assert.equal(fingerprint(back.world), fingerprint(g.world));
});

test('a seed without a map makes the small generated map, for tests', () => {
  const g = createGame({ seed: 'x' });
  assert.deepEqual(g.worldSpec, { map: 'us', seed: 'x', w: 144, h: 96 });
  assert.equal(g.world.economy, 'small');
  assert.equal(g.world.region, undefined);
});
