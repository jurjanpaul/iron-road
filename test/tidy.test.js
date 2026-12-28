// The code stays tidy: every name used is defined somewhere, none is defined for nothing, and no source file exports what
// nothing uses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ESLint } from 'eslint';

const walk = dir => readdirSync(dir).flatMap(name => { const path = join(dir, name); return statSync(path).isDirectory() ? walk(path) : /\.m?js$/.test(path) ? [path] : []; });
const source = walk('src').filter(file => !file.endsWith('maps/outlines.js')); // (generated)
const files = [...source, ...walk('test'), ...walk('scripts'), 'build.mjs'];
const text = Object.fromEntries(files.map(file => [file, readFileSync(file, 'utf8')]));
const word = name => new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`, 'g');
const count = (content, name) => (content.match(word(name)) ?? []).length;

test('no name that is nowhere defined, and none that is never used (eslint.config.mjs)', async () => {
  const results = await new ESLint().lintFiles(['src', 'test', 'scripts', '*.mjs']);
  assert.ok(results.length > 300, `all the code looked at (${results.length} files)`);
  assert.deepEqual(results.flatMap(({ filePath, messages }) => messages.map(({ line, message }) => `${relative('.', filePath)}:${line}: ${message}`)), []);
});

test('no exports that nothing uses', () => {
  const dead = [];
  for (const file of source) for (const match of text[file].matchAll(/^export (?:async )?(?:function|const|let|class) (\w+)/gm)) {
    const name = match[1];
    if (count(text[file], name) <= 1 && !files.some(other => other !== file && count(text[other], name))) dead.push(`${file}: ${name}`);
  }
  assert.deepEqual(dead, []);
});

// A dissolved railroad's stations stay in the list (stations are numbered by their place in it) but are gone: code that
// goes through all stations uses openStations, which leaves them out. Only these few look at the gone ones too.
test('going through all stations: only the ones still standing (openStations)', () => {
  const allowed = [
    'src/company.js', // (openStations itself)
    'src/render/places.js', // (takes a gone station off the map)
    'src/rivals.js: dissolveRival', // (makes them gone)
    'src/ui.js: sig', // (a change check)
  ];
  const loops = /\b(?:g|game)\.stations\.(?:filter|some|find|forEach|reduce|map|every|findIndex)\(|\bof (?:g|game)\.stations\b/;
  const found = [];
  for (const sourceFile of source) text[sourceFile].split('\n').forEach((line, i) => {
    if (!loops.test(line)) return;
    const ok = allowed.some(entry => { const [file, mark] = entry.split(': '); return sourceFile === file && (!mark || line.includes(mark) || (mark === 'dissolveRival' && line.includes('s.gone = true'))); });
    if (!ok) found.push(`${sourceFile}:${i + 1}`);
  });
  assert.deepEqual(found, []);
});

// A square of the map is found in the world's arrays (terrain, track, stationAt…) by tileIndex (or tileIndexOf for a
// station, town or industry), and its x and y by tileXY: never by working out y × w + x again; in the unit tests too
// (not in code a browser test runs in the page, which cannot import them).
test('a square’s index only by tileIndex, tileIndexOf and tileXY (tileX, tileY)', () => {
  const allowed = new Set(['src/grid.js']); // (where they are)
  const by = [/\*\s*(?:[\w$]+\.)*w\s*\+/, /%\s*(?:[\w$]+\.)*w\b/, /Math\.floor\([^()]*\/\s*(?:[\w$]+\.)*w\)/, /\/\s*(?:[\w$]+\.)*w\)\s*\|\s*0/];
  const found = [...source, ...files.filter(file => file.endsWith('.test.js'))].filter(file => !allowed.has(file)).flatMap(file => text[file].split('\n').map((line, k) => [file, k + 1, line]))
    .filter(([, , line]) => !/^\s*\/\//.test(line) && by.some(re => re.test(line))).map(([file, k, line]) => `${file}:${k}: ${line.trim().slice(0, 100)}`);
  assert.deepEqual(found, []);
});
