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
