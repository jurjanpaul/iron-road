// How sharp the landscape is drawn: full resolution when it fits the device's memory, otherwise less
// (a phone or tablet runs out of memory with Europe at full resolution; Safari then simply reloads the page).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bakeScale, bakeBytes } from '../src/render/chunks.js';

const S = 32;
const sizes = { gb: [94, 165], us: [180, 178], eu: [293, 261] };

test('memory for the drawn map: four bytes a pixel', () => {
  assert.equal(bakeBytes(10, 10, S, 1), 10 * 10 * S * S * 4);
  assert.equal(bakeBytes(10, 10, S, 0.5), bakeBytes(10, 10, S, 1) / 4);
});

test('on a computer every map is drawn at full resolution', () => {
  for (const [w, h] of Object.values(sizes)) assert.equal(bakeScale({ w, h, S, limited: false }), 1);
});

test('on a phone the maps that fit stay sharp; Europe is drawn at half resolution', () => {
  assert.equal(bakeScale({ w: sizes.gb[0], h: sizes.gb[1], S, limited: true }), 1);
  assert.equal(bakeScale({ w: sizes.us[0], h: sizes.us[1], S, limited: true }), 1, 'the US map already works on a phone');
  const k = bakeScale({ w: sizes.eu[0], h: sizes.eu[1], S, limited: true });
  assert.equal(k, 0.5);
  assert.ok(bakeBytes(sizes.eu[0], sizes.eu[1], S, k) < 100e6, 'well within a phone’s means');
});

test('never coarser than a quarter', () => {
  assert.equal(bakeScale({ w: 2000, h: 2000, S, limited: true }), 0.25);
});
