import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunkLayout, CHUNK_TILES } from '../src/render/chunks.js';
import { tileRng } from '../src/rng.js';

test('chunk layout covers the map exactly, each piece small enough for iOS', () => {
  for (const [w, h] of [[144, 96], [90, 163], [10, 7]]) {
    const TILE = 32;
    const rects = chunkLayout(w, h);
    let area = 0;
    for (const chunk of rects) {
      assert.ok(chunk.tw <= CHUNK_TILES && chunk.th <= CHUNK_TILES);
      assert.ok(chunk.tw * TILE * chunk.th * TILE <= 16_000_000, 'below the iOS canvas area limit');
      assert.ok(chunk.tx + chunk.tw <= w && chunk.ty + chunk.th <= h);
      area += chunk.tw * chunk.th;
    }
    assert.equal(area, w * h, 'no gaps, no overlaps');
  }
});

test('per-tile randomness is deterministic and varies between tiles', () => {
  const first = tileRng('seed', 3, 4, 1), second = tileRng('seed', 3, 4, 1);
  const seqA = [first(), first(), first()], seqB = [second(), second(), second()];
  assert.deepEqual(seqA, seqB);
  assert.ok(seqA.every(value => value >= 0 && value < 1));
  assert.notEqual(tileRng('seed', 3, 5, 1)(), seqA[0]);
  assert.notEqual(tileRng('other', 3, 4, 1)(), seqA[0]);
});
