// Notes which English each translation was made from (test/lang/<tag>-from.json), so that when the English changes the
// tests name the translations to look at again. After looking: npm run translated -- <names of the texts>. New texts
// need no names; those gone are dropped.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { LANGUAGES } from '../src/lang/index.js';
import { textsOf, sourceOf } from '../test/lang/texts.js';

const seen = new Set(process.argv.slice(2)), base = textsOf(LANGUAGES[0].catalogue);
for (const name of seen) if (!(name in base)) throw new Error(`no text “${name}”`);
for (const { tag, catalogue } of LANGUAGES.slice(1)) {
  const file = new URL(`../test/lang/${tag}-from.json`, import.meta.url), old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const from = Object.fromEntries(Object.keys(textsOf(catalogue)).filter(key => key in base).map(key => [key, seen.has(key) || !(key in old) ? sourceOf(base[key]) : old[key]]));
  writeFileSync(file, `${JSON.stringify(from, null, 1)}\n`);
  const left = Object.keys(from).filter(key => from[key] !== sourceOf(base[key]));
  console.log(`${tag}: ${Object.keys(from).length} texts${left.length ? `; still to look at: ${left.join(', ')}` : ', all from the English as it is now'}`);
}
