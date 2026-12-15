// The title screen's picture: opening day on the line. A train in a painted valley in the morning, printed in sepia
// (the paper's inks), so the colour of the game itself comes as a surprise; the train standing, flags on its engine,
// its smoke rising; people from the town cheering at the fence. Engine, coach and people in one manner of drawing.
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
  const puffs = svg.match(/<g class="hero-smoke"[^>]*>.*?<\/g>/g) ?? [];
  assert.ok(puffs.length >= 10, `${puffs.length} puffs of smoke`);
  for (const puff of puffs) {
    assert.doesNotMatch(puff, /stroke=/, puff);
    assert.match(puff, /fill="url\(#hero-puff-shade\)".*fill="url\(#hero-puff-light\)"/, 'its shaded side under its lit one, both soft at the edge');
  }
  for (const name of ['shade', 'light']) assert.match(svg, new RegExp(`<radialGradient id="hero-puff-${name}">.*?stop-opacity="0"/></radialGradient>`), `${name}: fading out at its edge`);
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

test('engine and coach are drawn in one manner: both in fine ink outlines, the engine with its parts', () => {
  const svg = introArt();
  const nested = svg.match(/<svg x="[^"]+"[^>]*>.*?<\/svg>/gs) ?? [];
  assert.equal(nested.length, 2, 'the coach and the engine');
  const outlines = part => [...part.matchAll(/stroke-width="([\d.]+)" stroke-linejoin="round"/g)].map(match => +match[1]);
  for (const part of nested) {
    const widths = outlines(part);
    assert.ok(widths.length >= 100, `${widths.length} outlines`);
    assert.ok(Math.max(...widths) <= 0.8, `no heavy outlines (the game's own engine has them of 1 and more): ${Math.max(...widths)}`);
  }
  assert.doesNotMatch(svg, /class="(?:wheel|twheel|frame-plate|pilot|cab)\b/, 'not the game\'s own picture of the engine');
});

test('a quiet sky: no sun drawn, no rays', () => {
  assert.doesNotMatch(introArt(), /hero-rays/);
});

test('opening day: flags on the engine; onlookers waving, their dog\'s tail going; a windmill turning', () => {
  const svg = introArt();
  const count = name => (svg.match(new RegExp(`class="${name}"`, 'g')) ?? []).length;
  assert.equal(count('hero-flag'), 2, 'two flags on the buffer beam');
  assert.ok(count('hero-wave') >= 4, 'a hat, a handkerchief, a cap and a little flag waved');
  assert.equal(count('hero-tail'), 1);
  assert.equal(count('hero-sails'), 1);
});

test('every animation used has its keyframes, and all keyframes are used', () => {
  const svg = introArt(), css = svg.match(/<style>(.*?)<\/style>/s)[1];
  const defined = new Set([...css.matchAll(/@keyframes ([\w-]+)/g)].map(match => match[1]));
  const used = new Set([...css.matchAll(/animation(?:-name)?:[^;}]*?(hero-[\w-]+)/g)].map(match => match[1]));
  assert.ok(used.size >= 6, [...used].join(' '));
  assert.deepEqual([...used].sort(), [...defined].sort());
});

test('what an animation moves has no transform of its own (the animation would replace it: it is placed by a group around it)', () => {
  const svg = introArt();
  for (const tag of svg.match(/<[a-z]+ class="hero-(?:flag|wave|tail|sails|smoke|wisp)[^>]*>/g)) assert.doesNotMatch(tag, / transform="/, tag);
});

test('only what is in the picture is drawn: one coach', () => {
  assert.equal((introArt().match(/>FIRST CLASS</g) ?? []).length, 1);
});

test('the magnate\'s hands are each one shape: the only lines in them lie between the fingers (and their nails)', () => {
  const hands = introArt().match(/<g data-hand="">.*?<\/g>/g) ?? [];
  assert.equal(hands.length, 2);
  for (const hand of hands) {
    const lines = hand.match(/<path d="[^"]+" fill="none"[^>]*>/g) ?? [];
    assert.equal(lines.length, 1, 'one set of lines in a hand');
    assert.equal(lines[0].match(/M/g).length, 3, 'three lines: between four fingers');
    const shapes = hand.match(/<path d="[^"]+" fill="#[0-9a-f]{6}"[^>]*>/g);
    assert.equal(shapes.filter(shape => !shape.includes('stroke=')).length * 2, shapes.length, 'its parts: under one outline, their own edges not drawn');
  }
});

test('the magnate\'s hands are of a size: the nearer one, with the notes, a little the larger', () => {
  // (the height of the four fingers, one above the other, as shown: the lapel hand's knuckles 4.2 apart and 4.6 high,
  // at 0.84; the notes hand's fingers 12 high together, at 1.25)
  const scales = [...introArt().matchAll(/scale\(([\d.]+)\) translate\([^)]+\)">(?:<path[^>]*>)*<g data-hand="">/g)].map(found => Number(found[1]));
  assert.equal(scales.length, 2);
  const [notes, lapel] = [12 * Math.max(...scales), (3 * 4.2 + 4.6) * Math.min(...scales)];
  assert.ok(notes > lapel && notes < lapel * 1.1, `${notes} against ${lapel}`);
});

test('an arm is an arm: an upper arm from the shoulder, a forearm, the point of an elbow: under one outline', () => {
  // (the man, the woman, the girl; the conductor, the waver in the coach; the driver; the magnate's two)
  const svg = introArt(), arms = svg.match(/<g data-limb="">.*?<\/g>/g) ?? [];
  assert.equal(arms.length, 8);
  for (const arm of arms) {
    const [outlined, filled] = [arm.match(/<path d="[^"]+Z" fill="(#[0-9a-f]{6})" stroke="\1" stroke-width="[\d.]+" stroke-linejoin="round"\/>/g) ?? [], arm.match(/<path d="[^"]+Z" fill="(#[0-9a-f]{6})" stroke="\1" stroke-width="[\d.]+"\/>/g) ?? []];
    assert.deepEqual([outlined.length, filled.length], [3, 3], 'three parts, outlined together and then filled');
    assert.match(outlined[0], / A[\d.]+ [\d.]+ 0 0 0 | C[-\d. ]+ Z/, 'the upper arm is round over the shoulder, or set into a coat by a seam');
  }
  assert.doesNotMatch(svg, /stroke-width="[\d.]+" stroke-linecap="round" stroke-linejoin="round"\/><path d="M[^"]+Q[^"]+" fill="none"/, 'no arm drawn as one bent stroke');
});

test('the boy\'s shirt and its sleeves are one garment: his shoulders are not shapes of their own', () => {
  const [shirt] = introArt().match(/<g data-shirt="">.*?<\/g>/) ?? [];
  assert.ok(shirt);
  const [outlined, filled] = [shirt.match(/<path d="[^"]+Z" fill="(#[0-9a-f]{6})" stroke="\1" stroke-width="[\d.]+" stroke-linejoin="round"\/>/g) ?? [], shirt.match(/<path d="[^"]+Z" fill="(#[0-9a-f]{6})" stroke="\1" stroke-width="[\d.]+"\/>/g) ?? []];
  assert.deepEqual([outlined.length, filled.length], [7, 7], 'the shirt and two arms of three parts each: outlined together and then filled');
});

test('what reaches out of a coach window is before the coach: drawn after all its windows', () => {
  const svg = introArt(), lastPane = svg.lastIndexOf('<clipPath id="hero-first-pane-'), handkerchief = svg.search(/rotate\(37\) scale\([\d.]+\)"><path/);
  assert.ok(lastPane > 0 && handkerchief > lastPane, 'the waver\'s handkerchief comes after the last window');
});

test('the men in the cab are seen through its windows: cut off by them, to below the sill', () => {
  const svg = introArt();
  for (const k of [0, 1]) {
    const seen = svg.match(new RegExp(`<clipPath id="hero-cab-pane-${k}"><path d="M[\\d.]+ ([\\d.]+) [^"]+"/></clipPath><g clip-path="url\\(#hero-cab-pane-${k}\\)">(.*?)</g>`));
    assert.ok(seen, `a man in window ${k}`);
    const [, sill, man] = seen, foot = Math.max(...[...man.matchAll(/M[-\d.]+ ([-\d.]+) C/g)].map(found => Number(found[1])));
    assert.ok(foot > Number(sill), `his coat goes down past the sill (${foot} against ${sill})`);
  }
});

test('the waver in the coach waves her arm, her handkerchief flutters; the magnate\'s moustache flutters', () => {
  const svg = introArt(), waver = svg.match(/<g class="hero-wave"[^>]*><g data-limb="">/g) ?? [];
  assert.equal(waver.length, 1, 'her arm, swung from the shoulder');
  assert.match(svg, /<path class="hero-wave" style="animation-duration:0\.4s" d="M-0\.2 0\.2/, 'her handkerchief');
  assert.equal((svg.match(/<g class="hero-tache">/g) ?? []).length, 2, 'each half of the moustache');
});

test('the magnate shows off his notes: the bundles and his hand rock from his wrist, his cuff stays on his arm', () => {
  const [, x, y, side] = introArt().match(/<g class="hero-show"><rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="\3" fill="none"\/>/) ?? [];
  assert.ok(side, 'an empty square sets the middle of what turns');
  const wrist = [Number(x) + side / 2, Number(y) + side / 2];
  assert.ok(wrist[0] > 60 && wrist[0] < 80 && wrist[1] > -85 && wrist[1] < -65, `the middle at his wrist (${wrist})`);
});

test('every bank note in his hand is printed: two banded bundles, no blank sheets', () => {
  const svg = introArt(), notes = svg.match(/<g transform="translate\(55 -72\) rotate\([-\d.]+\) translate\([-\d.]+ 0\)">.*?<\/g>/g) ?? [];
  const tops = notes.filter(note => note.includes('>100</text>')), turns = new Set(notes.map(note => note.match(/rotate\(([-\d.]+)\)/)[1]));
  assert.equal(tops.length, 2, 'two bundles, each with its top note printed');
  assert.equal(turns.size, 2, 'every note lies in one of the two bundles');
});

test('the train\'s wheels rest on the rail: they reach below its top, and the near rail is drawn over them', () => {
  const svg = introArt(), railTop = 238;
  const nested = [...svg.matchAll(/<svg x="[-\d.]+" y="([-\d.]+)" width="[\d.]+" height="([\d.]+)"/g)].map(([, y, h]) => Number(y) + Number(h) * 70 / 80);
  assert.equal(nested.length, 2, 'engine and coach');
  for (const wheels of nested) assert.ok(wheels > railTop + 1 && wheels < railTop + 2, `the wheels' bottom just below the rail's top (${wheels})`);
  const lastTrain = svg.lastIndexOf('<svg x="'), rail = svg.indexOf(`<rect x="0" y="${railTop}" width="560"`);
  assert.ok(rail > lastTrain, 'the near rail after the train');
});

test('the birds fly: two flocks gliding to and fro, each bird beating its wings in its own time', () => {
  const svg = introArt(), flocks = svg.match(/<g class="hero-flock"[^>]*>(.*?)<\/g>/g) ?? [];
  assert.equal(flocks.length, 2);
  const beats = [...svg.matchAll(/<path data-bird="" d="[^"]+"><animate attributeName="d" values="[^"]+" dur="([\d.]+)s" begin="(-?[\d.]+)s" repeatCount="indefinite"/g)].map(([, pace, start]) => `${pace}/${start}`);
  assert.equal(beats.length, 6, 'six birds');
  assert.equal(new Set(beats).size, 6, 'none in step with another in its flock');
});

test('the birds fly each at its own angle', () => {
  const tilts = [...introArt().matchAll(/<g transform="rotate\((-?[\d.]+) [-\d.]+ [-\d.]+\)">(?:<animateTransform[^>]*\/>)?<path data-bird=""/g)].map(found => Number(found[1]));
  assert.equal(tilts.length, 6);
  assert.equal(new Set(tilts).size, 6, 'no two alike');
  assert.ok(tilts.some(tilt => tilt < 0) && tilts.some(tilt => tilt > 0), 'some one way, some the other');
});

test('each bird banks slowly about its own angle, at its own pace', () => {
  const banks = [...introArt().matchAll(/<animateTransform attributeName="transform" type="rotate" values="([^"]+)" dur="([\d.]+)s"/g)];
  assert.equal(banks.length, 6);
  assert.equal(new Set(banks.map(([, , pace]) => pace)).size, 6, 'each at its own pace');
  for (const [, values, pace] of banks) {
    const angles = values.split(';').map(value => Number(value.split(' ')[0]));
    assert.ok(Number(pace) >= 6, 'slowly');
    assert.ok(Math.max(...angles) - Math.min(...angles) < 16, 'gently');
    assert.equal(angles[0], angles.at(-1), 'round again without a jump');
  }
});

test('every id in the picture is its own', () => {
  const ids = [...introArt().matchAll(/ id="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
});
