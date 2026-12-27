// The table of which browser tests cover which source files (test/e2e-areas.mjs) stays complete and
// correct: every source file is in it, and every test it names exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { AREAS, ALL, testsFor } from './e2e-areas.mjs';

const files = dir => readdirSync(dir).flatMap(name => (statSync(join(dir, name)).isDirectory() ? files(join(dir, name)) : [join(dir, name)]));
const e2e = readdirSync('test/e2e').filter(name => name.endsWith('.mjs')).map(name => name.slice(0, -4));

test('every source file is in the table', () => {
  const missing = files('src').filter(file => !(file in AREAS));
  assert.deepEqual(missing, [], 'add these to test/e2e-areas.mjs');
});

test('every test the table names exists', () => {
  for (const [file, tests] of Object.entries(AREAS)) if (tests !== ALL) for (const test of tests) assert.ok(e2e.includes(test), `${file}: no test called ${test}`);
});

test('changes pick their tests: the title screen its own, and the tours of the English; a changed test itself; notes none', () => {
  const picked = files => testsFor(files, e2e).tests.toSorted();
  assert.deepEqual(picked(['src/title.js']), ['dutch', 'dutch-business', 'english', 'english-business', 'english-maps', 'game-name', 'gb', 'language-choice', 'languages', 'netherlands', 'title', 'title-phone', 'words', 'words-business']);
  assert.deepEqual(picked(['test/e2e/news.mjs', 'src/climate.js']), ['costs', 'dutch', 'dutch-business', 'english', 'english-business', 'english-maps', 'news', 'words', 'words-business']);
  assert.deepEqual(testsFor(['NOTES.md', 'test/vary.test.js'], e2e).tests, []);
});

test('a change at the heart of the game, or to a file not in the table, runs everything', () => {
  assert.equal(testsFor(['src/ui.js'], e2e).tests, ALL);
  assert.equal(testsFor(['src/brand-new.js'], e2e).tests, ALL);
});
