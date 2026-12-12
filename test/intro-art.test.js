// The title screen's picture: the game's own train in a painted valley, printed in sepia (the paper's inks), so the
// colour of the game itself comes as a surprise; the train standing, its smoke rising.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { introArt } from '../src/intro-art.js';

const rgb = hex => (hex.length === 4 ? [...hex.slice(1)].map(digit => digit + digit) : [hex.slice(1, 3), hex.slice(3, 5), hex.slice(5, 7)]).map(pair => parseInt(pair, 16));
const colours = svg => [
  ...[...svg.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g)].map(match => [match[0], rgb(match[0])]),
  ...[...svg.matchAll(/rgba?\(([^)]+)\)/g)].map(match => [match[0], match[1].split(',').slice(0, 3).map(Number)]),
];

test('the picture is a sepia print: every colour a warm tone of the paper\'s inks, nothing coloured', () => {
  const found = colours(introArt());
  assert.ok(found.length > 50, `${found.length} colours`);
  const off = found.filter(([, [red, green, blue]]) => !(red >= green && green >= blue && red - blue <= 110)).map(([text]) => text);
  assert.deepEqual([...new Set(off)], [], 'colours off the sepia ramp');
});

test('the train stands: no wheels turning, no rods moving', () => {
  const svg = introArt();
  for (const k of ['lw-spin', 'lw-rod', 'lw-main', 'lw-head']) assert.doesNotMatch(svg, new RegExp(`animation:[^;"]*${k}`), k);
});

test('its smoke rises from the chimney, puff after puff, soft: no outlines', () => {
  const svg = introArt();
  const puffs = svg.match(/<circle class="hero-smoke"[^>]*>/g) ?? [];
  assert.ok(puffs.length >= 10, `${puffs.length} puffs of smoke`);
  for (const puff of puffs) assert.doesNotMatch(puff, /stroke=/, puff);
  assert.match(svg, /@keyframes hero-smoke\b/);
  const delays = new Set(puffs.map(puff => puff.match(/animation-delay:\s*(-?[\d.]+s)/)?.[1]));
  assert.equal(delays.size, puffs.length, 'each puff at its own moment');
});

test('one picture with one description; its parts hidden from screen readers', () => {
  const svg = introArt();
  assert.equal((svg.match(/role="img"/g) ?? []).length, 1);
  assert.match(svg, /^<svg[^>]* aria-label="[^"]+"/);
  assert.equal((svg.match(/<svg/g) ?? []).length - 1, (svg.match(/aria-hidden="true"/g) ?? []).length);
});
