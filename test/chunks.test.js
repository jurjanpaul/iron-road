import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunkLayout, CHUNK_TILES } from '../src/render/chunks.js';
import { tileRng } from '../src/rng.js';

test('chunk layout covers the map exactly, each piece small enough for iOS', () => {
  for (const [w, h] of [[144, 96], [90, 163], [10, 7]]) {
    const S = 32;
    const rects = chunkLayout(w, h);
    let area = 0;
    for (const r of rects) {
      assert.ok(r.tw <= CHUNK_TILES && r.th <= CHUNK_TILES);
      assert.ok(r.tw * S * r.th * S <= 16_000_000, 'below the iOS canvas area limit');
      assert.ok(r.tx + r.tw <= w && r.ty + r.th <= h);
      area += r.tw * r.th;
    }
    assert.equal(area, w * h, 'no gaps, no overlaps');
  }
});

test('per-tile randomness is deterministic and varies between tiles', () => {
  const a = tileRng('seed', 3, 4, 1), b = tileRng('seed', 3, 4, 1);
  const seqA = [a(), a(), a()], seqB = [b(), b(), b()];
  assert.deepEqual(seqA, seqB);
  assert.ok(seqA.every(v => v >= 0 && v < 1));
  assert.notEqual(tileRng('seed', 3, 5, 1)(), seqA[0]);
  assert.notEqual(tileRng('other', 3, 4, 1)(), seqA[0]);
});
