// Notes which English each translation was made from (test/lang/<tag>-from.json), so that when the English changes the
// tests name the translations to look at again. After looking: npm run translated -- <names of the texts>. New texts
// need no names; those gone are dropped. The chapters of the Help likewise (test/lang/<tag>-help-from.json), named as
// help/trains.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { LANGUAGES } from '../src/lang/index.js';
import { textsOf, sourceOf, chapterMark } from '../test/lang/texts.js';
import { helpChapters } from './help-bundle.mjs';

const seen = new Set(process.argv.slice(2)), base = textsOf(LANGUAGES[0].catalogue);
const chapters = Object.fromEntries(helpChapters().map(({ id }) => [`help/${id}`, chapterMark(id)]));
for (const name of seen) if (!(name in base) && !(name in chapters)) throw new Error(`no text “${name}”`);
for (const { tag, catalogue } of LANGUAGES.slice(1)) {
  const file = new URL(`../test/lang/${tag}-from.json`, import.meta.url), old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const from = Object.fromEntries(Object.keys(textsOf(catalogue)).filter(key => key in base).map(key => [key, seen.has(key) || !(key in old) ? sourceOf(base[key]) : old[key]]));
  writeFileSync(file, `${JSON.stringify(from, null, 1)}\n`);
  const left = Object.keys(from).filter(key => from[key] !== sourceOf(base[key]));
  console.log(`${tag}: ${Object.keys(from).length} texts${left.length ? `; still to look at: ${left.join(', ')}` : ', all from the English as it is now'}`);
  const helpFile = new URL(`../test/lang/${tag}-help-from.json`, import.meta.url), oldHelp = existsSync(helpFile) ? JSON.parse(readFileSync(helpFile, 'utf8')) : {};
  const helpFrom = Object.fromEntries(Object.entries(chapters).map(([name, mark]) => [name.slice(5), seen.has(name) ? mark : oldHelp[name.slice(5)] ?? mark]));
  writeFileSync(helpFile, `${JSON.stringify(helpFrom, null, 1)}\n`);
  const helpLeft = Object.entries(chapters).filter(([name, mark]) => helpFrom[name.slice(5)] !== mark).map(([name]) => name);
  if (helpLeft.length) console.log(`${tag}: chapters of the Help still to look at: ${helpLeft.join(', ')}`);
}
