// The code stays tidy: no file imports a name it never uses, and no source file exports what nothing uses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.m?js$/.test(p) ? [p] : []; });
const source = walk('src').filter(f => !f.endsWith('maps/outlines.js')); // (generated)
const files = [...source, ...walk('test'), ...walk('scripts'), 'build.mjs'];
const text = Object.fromEntries(files.map(f => [f, readFileSync(f, 'utf8')]));
const word = n => new RegExp(`(?<![\\w$])${n.replace(/\$/g, '\\$')}(?![\\w$])`, 'g');
const count = (t, n) => (t.match(word(n)) ?? []).length;

test('no unused imports', () => {
  const unused = [];
  for (const f of files) for (const m of text[f].matchAll(/^import \{([^}]+)\} from/gm))
    for (const part of m[1].split(',')) {
      const n = part.trim().split(/\s+as\s+/).pop();
      if (n && count(text[f], n) <= 1) unused.push(`${f}: ${n}`);
    }
  assert.deepEqual(unused, []);
});

test('no exports that nothing uses', () => {
  const dead = [];
  for (const f of source) for (const m of text[f].matchAll(/^export (?:async )?(?:function|const|let|class) (\w+)/gm)) {
    const n = m[1];
    if (count(text[f], n) <= 1 && !files.some(g => g !== f && count(text[g], n))) dead.push(`${f}: ${n}`);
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
  for (const f of source) text[f].split('\n').forEach((line, i) => {
    if (!loops.test(line)) return;
    const ok = allowed.some(a => { const [file, mark] = a.split(': '); return f === file && (!mark || line.includes(mark) || (mark === 'dissolveRival' && line.includes('s.gone = true'))); });
    if (!ok) found.push(`${f}:${i + 1}`);
  });
  assert.deepEqual(found, []);
});

// A square of the map is found in the world's arrays (terrain, track, stationAt…) by tileIndex (or tileIndexOf for a
// station, town or industry), and its x and y by tileXY: never by working out y × w + x again; in the unit tests too
// (not in code a browser test runs in the page, which cannot import them).
test('a square’s index only by tileIndex, tileIndexOf and tileXY (tileX, tileY)', () => {
  const allowed = new Set(['src/grid.js']); // (where they are)
  const by = [/\*\s*(?:[\w$]+\.)*w\s*\+/, /%\s*(?:[\w$]+\.)*w\b/, /Math\.floor\([^()]*\/\s*(?:[\w$]+\.)*w\)/, /\/\s*(?:[\w$]+\.)*w\)\s*\|\s*0/];
  const found = [...source, ...files.filter(f => f.endsWith('.test.js'))].filter(f => !allowed.has(f)).flatMap(f => text[f].split('\n').map((l, k) => [f, k + 1, l]))
    .filter(([, , l]) => !/^\s*\/\//.test(l) && by.some(re => re.test(l))).map(([f, k, l]) => `${f}:${k}: ${l.trim().slice(0, 100)}`);
  assert.deepEqual(found, []);
});
