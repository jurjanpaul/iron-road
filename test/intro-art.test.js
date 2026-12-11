// The title screen's picture: the game's own train in a painted valley, printed in sepia (the paper's inks), so the
// colour of the game itself comes as a surprise; soft steam; the engine running.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { introArt } from '../src/intro-art.js';

const rgb = hex => (hex.length === 4 ? [...hex.slice(1)].map(c => c + c) : [hex.slice(1, 3), hex.slice(3, 5), hex.slice(5, 7)]).map(h => parseInt(h, 16));
const colours = svg => [
  ...[...svg.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g)].map(m => [m[0], rgb(m[0])]),
  ...[...svg.matchAll(/rgba?\(([^)]+)\)/g)].map(m => [m[0], m[1].split(',').slice(0, 3).map(Number)]),
];

test('the picture is a sepia print: every colour a warm tone of the paper\'s inks, nothing coloured', () => {
  const found = colours(introArt());
  assert.ok(found.length > 50, `${found.length} colours`);
  const off = found.filter(([, [r, g, b]]) => !(r >= g && g >= b && r - b <= 110)).map(([text]) => text);
  assert.deepEqual([...new Set(off)], [], 'colours off the sepia ramp');
});

test('the engine runs, its steam soft: no outlined puffs', () => {
  const svg = introArt();
  assert.ok((svg.match(/animation:/g) ?? []).length >= 10, 'wheels, rods and steam moving');
  const puffs = svg.match(/<circle class="steam"[^>]*>/g) ?? [];
  assert.ok(puffs.length >= 4, 'puffs of steam');
  for (const puff of puffs) assert.doesNotMatch(puff, /stroke=/, puff);
});

test('one picture with one description; its parts hidden from screen readers', () => {
  const svg = introArt();
  assert.equal((svg.match(/role="img"/g) ?? []).length, 1);
  assert.match(svg, /^<svg[^>]* aria-label="[^"]+"/);
  assert.equal((svg.match(/<svg/g) ?? []).length - 1, (svg.match(/aria-hidden="true"/g) ?? []).length);
});
