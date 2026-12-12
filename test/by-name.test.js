// Lists of towns and stations are alphabetical, with a Dutch name's "'s-" prefix ignored: 's-Gravenhage under G,
// 's-Hertogenbosch under H.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byName } from '../src/ui/common.js';

const sorted = names => names.map(name => ({ name })).sort(byName).map(entry => entry.name);

test("the 's- prefix is ignored", () => {
  assert.deepEqual(sorted(['Haarlem', "'s-Hertogenbosch", 'Groningen', "'s-Gravenhage", 'Amsterdam', 'Gouda', 'Hoorn']),
    ['Amsterdam', 'Gouda', "'s-Gravenhage", 'Groningen', 'Haarlem', "'s-Hertogenbosch", 'Hoorn']);
});

test('with a curly apostrophe too, and other names as before', () => {
  assert.deepEqual(sorted(['Haarlem', '’s-Hertogenbosch', 'Heerlen']), ['Haarlem', 'Heerlen', '’s-Hertogenbosch']);
  assert.deepEqual(sorted(['Shrewsbury', 'Sheffield', 'Schiedam']), ['Schiedam', 'Sheffield', 'Shrewsbury']);
});
