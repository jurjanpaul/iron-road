// The texts of a catalogue as one flat list, for the tests and for npm run translated.
export const textsOf = (catalogue, prefix = '') => Object.assign({}, ...Object.entries(catalogue).map(([name, value]) =>
  (typeof value === 'object' ? textsOf(value, `${prefix}${name}.`) : { [`${prefix}${name}`]: value })));
// the facts a text is filled in with: its {gaps}, or what its function takes
export const gapsOf = text => (typeof text === 'function'
  ? (text.toString().match(/^\(?\{([^}]*)\}/)?.[1] ?? '').split(',').map(part => part.split(/[:=]/)[0].trim()).filter(Boolean)
  : [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1])).filter((name, k, all) => all.indexOf(name) === k).toSorted();
// a text as written, to tell whether it has changed
export const sourceOf = text => String(text);
