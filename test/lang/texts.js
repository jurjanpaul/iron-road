// The texts of a catalogue as one flat list, for the tests and for npm run translated.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

export const textsOf = (catalogue, prefix = '') => Object.assign({}, ...Object.entries(catalogue).map(([name, value]) =>
  (typeof value === 'object' ? textsOf(value, `${prefix}${name}.`) : { [`${prefix}${name}`]: value })));
// the facts a text is filled in with: its {gaps}, or what its function takes
export const gapsOf = text => (typeof text === 'function'
  ? (text.toString().match(/^\(?\{([^}]*)\}/)?.[1] ?? '').split(',').map(part => part.split(/[:=]/)[0].trim()).filter(Boolean)
  : [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1])).filter((name, k, all) => all.indexOf(name) === k).toSorted();
// a text as written, to tell whether it has changed
export const sourceOf = text => String(text);
// which version of an English chapter of the Help it is (a fingerprint), to tell whether it has changed
export const chapterMark = id => createHash('sha256').update(readFileSync(`help/chapters/${readdirSync('help/chapters').find(file => file.slice(3, -5) === id)}`)).digest('hex').slice(0, 12);
