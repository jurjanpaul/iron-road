// How sharp the landscape is drawn: full resolution when it fits the device's memory, otherwise less
// (a phone or tablet runs out of memory with Europe at full resolution; Safari then simply reloads the page).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bakeScale, bakeBytes } from '../src/render/chunks.js';

const TILE = 32;
const sizes = { gb: [94, 165], us: [180, 178], eu: [293, 261], nl: [135, 158], nlSaved: [168, 172] };

test('memory for the drawn map: four bytes a pixel', () => {
  assert.equal(bakeBytes(10, 10, TILE, 1), 10 * 10 * TILE * TILE * 4);
  assert.equal(bakeBytes(10, 10, TILE, 0.5), bakeBytes(10, 10, TILE, 1) / 4);
});

test('on a computer every map is drawn at full resolution', () => {
  for (const [w, h] of Object.values(sizes)) assert.equal(bakeScale({ w, h, S: TILE, limited: false }), 1);
});

test('on a phone the maps that fit stay sharp, counting the smaller copies kept for zooming out (a third more)', () => {
  assert.equal(bakeScale({ w: sizes.gb[0], h: sizes.gb[1], S: TILE, limited: true }), 1, 'Great Britain: 85 MB');
  assert.equal(bakeScale({ w: sizes.us[0], h: sizes.us[1], S: TILE, limited: true }), 0.75, 'the US: 175 MB at full size, too much');
  assert.equal(bakeScale({ w: sizes.nl[0], h: sizes.nl[1], S: TILE, limited: true }), 1, 'the Netherlands: 116 MB');
  assert.equal(bakeScale({ w: sizes.nlSaved[0], h: sizes.nlSaved[1], S: TILE, limited: true }), 0.75, 'the Netherlands of saved games: 158 MB at full size, too much');
  for (const [w, h] of Object.values(sizes)) assert.ok(bakeBytes(w, h, TILE, bakeScale({ w, h, S: TILE, limited: true })) * 4 / 3 <= 150e6);
  const k = bakeScale({ w: sizes.eu[0], h: sizes.eu[1], S: TILE, limited: true });
  assert.equal(k, 0.5);
  assert.ok(bakeBytes(sizes.eu[0], sizes.eu[1], TILE, k) < 100e6, 'well within a phone’s means');
});

test('never coarser than a quarter', () => {
  assert.equal(bakeScale({ w: 2000, h: 2000, S: TILE, limited: true }), 0.25);
});
