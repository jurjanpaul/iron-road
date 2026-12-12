// Sharp pieces of a coarsely drawn landscape (see bakeScale): painted at full resolution where the view is
// close enough for the coarse one to look blurry, a few at a time, the least recently seen freed first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsSharp, inView, planSharp, SHARP_MAX } from '../src/render/sharpen.js';

test('sharp pieces are wanted only when a drawn pixel is stretched over more than one screen pixel', () => {
  assert.equal(needsSharp({ z: 1, dpr: 2, k: 1 }), false, 'drawn at full resolution: never');
  assert.equal(needsSharp({ z: 0.2, dpr: 2, k: 0.5 }), false, 'zoomed out: the coarse picture is sharp enough');
  assert.equal(needsSharp({ z: 0.5, dpr: 2, k: 0.5 }), true);
  assert.equal(needsSharp({ z: 1, dpr: 1, k: 0.5 }), true);
});

test('the pieces in view, nearest the middle first', () => {
  const chunks = [];
  for (let ty = 0; ty < 4; ty++) for (let tx = 0; tx < 4; tx++) chunks.push({ tx: tx * 32, ty: ty * 32, tw: 32, th: 32 });
  const TILE = 32, piece = 32 * TILE;
  // a view over the middle four pieces, a little off to the lower right
  const seen = inView(chunks, { x: piece * 1.3, y: piece * 1.3, w: piece * 1.6, h: piece * 1.6 }, TILE);
  assert.deepEqual(seen.map(chunk => [chunk.tx / 32, chunk.ty / 32]).sort(), [[1, 1], [1, 2], [2, 1], [2, 2]]);
  assert.deepEqual([seen[0].tx / 32, seen[0].ty / 32], [2, 2], 'the one under the middle of the view first');
});

test('paint the first wanted piece not yet sharp; nothing to free while under the cap', () => {
  const plan = planSharp({ wanted: ['a', 'b', 'c'], have: new Map([['a', 5]]), now: 10 });
  assert.equal(plan.next, 'b');
  assert.deepEqual(plan.evict, []);
});

test('over the cap, the least recently seen pieces go, never one in view', () => {
  const have = new Map();
  for (let i = 0; i < SHARP_MAX; i++) have.set(`old${i}`, i);
  const plan = planSharp({ wanted: ['new', 'old3'], have, now: 100 });
  assert.equal(plan.next, 'new');
  assert.deepEqual(plan.evict, ['old0'], 'room for one more: the oldest goes');
  assert.equal(have.get('old3'), 100, 'a piece in view counts as just seen');
});

test('more pieces in view than the cap: only the nearest the middle are sharpened', () => {
  const wanted = Array.from({ length: SHARP_MAX + 5 }, (_, i) => `p${i}`);
  const have = new Map(wanted.slice(0, SHARP_MAX).map((id, i) => [id, i]));
  const plan = planSharp({ wanted, have, now: 50 });
  assert.equal(plan.next, null, 'the cap is reached with the nearest ones');
  assert.deepEqual(plan.evict, []);
});

test('the cap keeps memory in bounds: 12 sharp pieces of 1024×1024 pixels are about 50 MB', () => {
  assert.equal(SHARP_MAX, 12);
  assert.ok(SHARP_MAX * 1024 * 1024 * 4 < 52e6);
});
