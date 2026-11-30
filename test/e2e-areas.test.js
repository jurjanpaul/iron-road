// The table of which browser tests cover which source files (test/e2e-areas.mjs) stays complete and
// correct: every source file is in it, and every test it names exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { AREAS, ALL, testsFor } from './e2e-areas.mjs';

const files = dir => readdirSync(dir).flatMap(f => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
const e2e = readdirSync('test/e2e').filter(f => f.endsWith('.mjs')).map(f => f.slice(0, -4));

test('every source file is in the table', () => {
  const missing = files('src').filter(f => !(f in AREAS));
  assert.deepEqual(missing, [], 'add these to test/e2e-areas.mjs');
});

test('every test the table names exists', () => {
  for (const [file, tests] of Object.entries(AREAS)) if (tests !== ALL) for (const t of tests) assert.ok(e2e.includes(t), `${file}: no test called ${t}`);
});

test('changes pick their tests: the title screen its own; a changed test itself; notes none', () => {
  const picked = files => testsFor(files, e2e).tests.toSorted();
  assert.deepEqual(picked(['src/title.js']), ['game-name', 'gb', 'netherlands', 'title', 'title-phone']);
  assert.deepEqual(picked(['test/e2e/news.mjs', 'src/climate.js']), ['costs', 'news']);
  assert.deepEqual(testsFor(['NOTES.md', 'test/vary.test.js'], e2e).tests, []);
});

test('a change at the heart of the game, or to a file not in the table, runs everything', () => {
  assert.equal(testsFor(['src/ui.js'], e2e).tests, ALL);
  assert.equal(testsFor(['src/brand-new.js'], e2e).tests, ALL);
});
