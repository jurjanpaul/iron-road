// The languages: how a text is found and filled in (src/lang/language.js), which language is spoken (src/lang/index.js),
// and that the catalogues match: every text in each language, from the same facts, and none made from English that has
// changed since.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLanguage } from '../src/lang/language.js';
import { LANGUAGES, languageIn, addressIn, helpFolder, manifestFile, speak, pretend, say, sayHTML, spoken, english } from '../src/lang/index.js';
import { textsOf, gapsOf, sourceOf } from './lang/texts.js';
import placesNL from '../src/lang/places-nl.js';
import { createGame } from '../src/game.js';

const tiny = createLanguage('nl', 'nl-NL', {
  station: { taken: 'Hier staat al een station', at: '{town} heeft {count} stations' },
  cars: ({ count }, { plural }) => plural(count, { one: 'nieuwe wagon', other: 'nieuwe wagons' }),
  loads: ({ rate }, { decimal }) => `${decimal(rate)} ladingen`,
  carries: ({ kinds }, { and, upper }) => upper(`${and(kinds)} aan boord`),
}, { fallback: createLanguage('en', 'en-GB', { only: 'Only in English', station: { taken: 'A station is here already' } }), moneyGap: '\u00a0' });

test('a text by its name: plain, with gaps, or made by a function', () => {
  assert.equal(tiny.say('station.taken'), 'Hier staat al een station');
  assert.equal(tiny.say('station.at', { town: 'Delft', count: 2 }), 'Delft heeft 2 stations');
  assert.equal(tiny.say('cars', { count: 1 }), '1 nieuwe wagon');
  assert.equal(tiny.say('cars', { count: 1200 }), '1.200 nieuwe wagons');
  assert.equal(tiny.say('loads', { rate: 2 }), '2,0 ladingen');
  assert.equal(tiny.say('carries', { kinds: ['kolen', 'staal', 'vee'] }), 'Kolen, staal en vee aan boord');
});

test('not translated yet: in English; no such text, or a fact left out: a mistake, and it says so', () => {
  assert.equal(tiny.say('only'), 'Only in English');
  assert.throws(() => tiny.say('station.nowhere'), /no text “station.nowhere”/);
  assert.throws(() => tiny.say('station'), /no text “station”/);
  assert.throws(() => tiny.say('station.at', { town: 'Delft' }), /“station.at”: no count given/);
});

test('where each language keeps its Help and its manifest: English at the root, as it always was, and the pretend one there too', () => {
  assert.deepEqual(['en', 'nl', 'xx'].map(helpFolder), ['help', 'help/nl', 'help']);
  assert.deepEqual(['en', 'nl', 'xx'].map(manifestFile), ['site.webmanifest', 'site.nl.webmanifest', 'site.webmanifest']);
});

test('what sets a language apart is said where it is listed: Dutch writes words together, English does not', () => {
  assert.deepEqual(LANGUAGES.map(({ tag, language }) => [tag, language.compounds]), [['en', false], ['nl', true]]);
});

test('as HTML, what is filled in is escaped, whoever typed it; the text’s own marks are not', () => {
  const page = createLanguage('en', 'en-GB', { by: 'Built by <b>{company}</b>', both: ({ list }, { and }) => `<i>${and(list)}</i>`, link: 'To {place}' });
  assert.equal(page.html('by', { company: '<script>&"' }), 'Built by <b>&lt;script&gt;&amp;&quot;</b>');
  assert.equal(page.html('both', { list: ['A & B', '<C>'] }), '<i>A &amp; B and &lt;C&gt;</i>');
  assert.equal(page.html('link', { place: { html: '<a>York</a>' } }), 'To <a>York</a>', 'but for what is HTML already');
  assert.equal(page.say('by', { company: 'A & B' }), 'Built by <b>A & B</b>', 'as plain text nothing is');
});

test('money as each language writes it', () => {
  assert.equal(english.money(1234567.4, '£'), '£1,234,567');
  assert.equal(english.money(-50, '$'), '−$50');
  assert.equal(tiny.money(1234567.4, '£'), '£\u00a01.234.567');
  assert.equal(tiny.money(-50, 'ƒ'), '−ƒ\u00a050');
  assert.equal(english.price(1234.5, '£'), '£1,234.50', 'to the penny');
  assert.equal(tiny.price(5, '£'), '£\u00a05,00');
});

test('the language from the address: ?lang=nl; absent or unknown, English', () => {
  for (const [search, tag] of [['', 'en'], ['?lang=nl', 'nl'], ['?test&lang=NL', 'nl'], ['?lang=nl-BE', 'nl'], ['?lang=en', 'en'], ['?lang=xx', 'en'], ['?lang=', 'en'], ['?lang=constructor', 'en']]) assert.equal(languageIn(search), tag, search);
});

test('the address in another language: the rest of it kept; English has none in it', () => {
  assert.equal(addressIn('nl', 'https://iron-road.jurjan-paul.nl/'), 'https://iron-road.jurjan-paul.nl/?lang=nl');
  assert.equal(addressIn('nl', 'file:///x/index.html?test&lang=en#top'), 'file:///x/index.html?test=&lang=nl#top');
  assert.equal(addressIn('en', 'https://iron-road.jurjan-paul.nl/?lang=nl'), 'https://iron-road.jurjan-paul.nl/');
  assert.equal(addressIn('en', 'https://iron-road.jurjan-paul.nl/?test&lang=nl-BE'), 'https://iron-road.jurjan-paul.nl/?test=');
  for (const { tag } of LANGUAGES) assert.equal(languageIn(new URL(addressIn(tag, 'https://x.nl/?lang=nl')).search), tag);
});

test('one language is spoken at a time, English to begin with', () => {
  assert.equal(spoken().tag, 'en');
  try {
    speak('nl');
    assert.equal(spoken().tag, 'nl');
    assert.equal(say('maps.gb.name'), 'Groot-Brittannië');
    assert.equal(english.say('maps.gb.name'), 'Great Britain');
    assert.match(sayHTML('title.lead', { capital: '£1' }), /<b data-capital>£1<\/b>/);
  } finally { speak('en'); }
  assert.equal(say('maps.gb.name'), 'Great Britain');
});

test('the pretend language marks every text, however it is made', () => {
  try {
    pretend();
    assert.equal(say('maps.gb.name'), '⟦Great Britain⟧');
    assert.equal(say('saves.newer', { version: '9' }), '⟦Saved by a newer version (9) of the game⟧');
  } finally { speak('en'); }
});

for (const { tag, catalogue } of LANGUAGES.filter(({ tag }) => tag !== 'en')) {
  const base = textsOf(LANGUAGES[0].catalogue), texts = textsOf(catalogue);
  test(`${tag}: every text there is in English, and no other`, () => {
    assert.deepEqual(Object.keys(texts).filter(key => !(key in base)), [], 'not in English');
    assert.deepEqual(Object.keys(base).filter(key => !(key in texts)), [], `not in ${tag}`);
  });
  test(`${tag}: from the same facts as the English, and the same marks in the text`, () => {
    for (const key of Object.keys(texts)) {
      assert.deepEqual(gapsOf(texts[key]), gapsOf(base[key]), key);
      const marks = text => (typeof text === 'string' ? (text.match(/<[^>]+>/g) ?? []).toSorted() : null);
      if (marks(texts[key]) && marks(base[key])) assert.deepEqual(marks(texts[key]), marks(base[key]), key);
    }
  });
  test(`${tag}: no text made from English that has changed since`, () => {
    const from = JSON.parse(readFileSync(new URL(`./lang/${tag}-from.json`, import.meta.url), 'utf8'));
    const old = Object.keys(texts).filter(key => from[key] !== sourceOf(base[key])).map(key => `${key}: from “${from[key] ?? 'nothing noted'}”, now “${sourceOf(base[key])}”`);
    assert.deepEqual(old, [], `look at these again in src/lang/${tag}.js, then: npm run translated -- <their names>`);
    assert.deepEqual(Object.keys(from).filter(key => !(key in base)), [], 'gone from the English: npm run translated');
  });
}

test('a heading and the note beside it are two texts, each a sentence or a name by itself', () => {
  for (const { tag, catalogue } of LANGUAGES) assert.deepEqual(Object.entries(textsOf(catalogue)).filter(([, text]) => /<small/.test(sourceOf(text))).map(([key]) => key), [], tag);
});

test('the towns with a Dutch name are each on a map, by the name the maps have', () => {
  const towns = new Set(['gb', 'us', 'eu', 'nl'].flatMap(map => { const { world } = createGame({ map, vary: 'names' }); return [...world.cities, ...world.industries].map(thing => thing.title.town); }));
  const sources = ['eu', 'nl', 'gb', 'us'].map(map => readFileSync(new URL(`../src/maps/${map}.js`, import.meta.url), 'utf8')).join('\n'); // (some only in some games)
  assert.deepEqual(Object.keys(placesNL).filter(town => !towns.has(town) && !sources.includes(`'${town}'`)), []);
});

test('the page itself, before any script runs, is in English as the catalogue has it', () => {
  const page = readFileSync(new URL('../src/template.html', import.meta.url), 'utf8');
  assert.equal(page.match(/<title>(.*)<\/title>/)[1], english.say('page.title'));
  assert.match(page, /<html lang="en">/);
});
