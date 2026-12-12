import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARGO_TYPES, CARGO } from '../src/economy.js';
import { carArt } from '../src/render/carart.js';

test('every kind of wagon has its own side view, at the scale of the engine pictures', () => {
  const svgs = CARGO_TYPES.map(cargo => carArt(cargo, false));
  for (const svg of svgs) assert.match(svg, /^<svg[^>]*viewBox="0 0 \d+ 80"/);
  assert.equal(new Set(svgs).size, CARGO_TYPES.length, 'all different');
});

test('a full wagon shows its load; an empty one does not', () => {
  for (const cargo of CARGO_TYPES) {
    const empty = carArt(cargo, false), full = carArt(cargo, true);
    assert.doesNotMatch(empty, /class="load"/, `${cargo} empty`);
    assert.match(full, /class="load"/, `${cargo} full`);
    assert.match(full, new RegExp(`aria-label="${CARGO[cargo].name}, loaded"`));
    assert.match(empty, new RegExp(`aria-label="${CARGO[cargo].name}, empty"`));
  }
});

import { trainArt } from '../src/render/carart.js';
import { LOCOS_EU } from '../src/game.js';

test('a whole train in one picture: the wagons coupled on behind the engine, the first one next to it', () => {
  const svg = trainArt(LOCOS_EU[0], [{ type: 'mail', load: null }, { type: 'coal', load: { type: 'coal' } }]);
  assert.match(svg, /^<svg[^>]*viewBox="0 0 [\d.]+ 80"/);
  const labels = [...svg.matchAll(/<svg [^>]*aria-label="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(labels.slice(1), ['Coal, loaded', 'Mail, empty', `${LOCOS_EU[0].name}, ${LOCOS_EU[0].wheels}`], 'last wagon on the left, the engine on the right, facing on');
  assert.match(labels[0], /S 3 with Mail and Coal/);
});
