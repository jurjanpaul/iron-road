// Searching the help: each section is found by its words (a typo forgiven where nothing is found as typed, the last word typed
// matched as a beginning), a section with the whole phrase first; each result with a short snippet, its words marked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { helpChapters } from '../scripts/help-bundle.mjs';
import { helpSections, createHelpSearch } from '../src/ui/help-search.js';

const book = { chapters: helpChapters() };
const search = createHelpSearch(book);
const ids = query => search(query).map(result => result.id);

test('a section for each part of a chapter: its opening and each heading, as plain text', () => {
  const sections = helpSections(book);
  for (const chapter of book.chapters) {
    assert.ok(sections.some(entry => entry.id === chapter.id && entry.title === chapter.title), `${chapter.id}: its opening`);
    for (const section of chapter.sections) assert.ok(sections.some(entry => entry.id === `${chapter.id}/${section.id}` && entry.title === section.title && entry.chapter === chapter.title), `${chapter.id}/${section.id}`);
  }
  for (const section of sections) {
    assert.doesNotMatch(section.text, /<|&amp;|&lt;|&gt;/, `${section.id}: no markup left`);
    assert.doesNotMatch(section.text, /\( | \)| ,| \.(?!\.)/, `${section.id}: no space where a tag was taken out (${section.text.match(/.{0,20}(\( | \)| ,| \.).{0,20}/)?.[0]})`);
  }
  const rate = sections.find(entry => entry.id === 'rivals/rate-wars');
  assert.match(rate.text, /^Where two railroads want the same town/, 'the text under the heading, without the heading');
});

test('the section that is about it first, also with a typo', () => {
  assert.equal(ids('rate war')[0], 'rivals/rate-wars');
  assert.equal(ids('rait war')[0], 'rivals/rate-wars', 'a typo forgiven, where nothing is found as typed');
  assert.equal(ids('tender')[0], 'stock-market/tender');
  assert.equal(ids('bonds')[0], 'money/bonds');
  assert.equal(ids('curves')[0], 'track/curves');
});

test('the last word as it is being typed', () => {
  assert.equal(ids('rate wa')[0], 'rivals/rate-wars');
  assert.ok(ids('splitt').length === 0 || ids('splitt')[0] === 'stock-market/splits');
  assert.equal(ids('spli')[0], 'stock-market/splits');
});

test('the whole phrase first; a word found as typed is not stretched to others', () => {
  const results = search('engine shop');
  assert.ok(results.length > 3);
  for (const result of results.slice(0, 3)) assert.match(result.text, /engine shop/i, `${result.id}: has the phrase`);
  for (const result of search('shop')) assert.match(`${result.title} ${result.text}`, /\bshop/i, `${result.id}: "shop", not "stop" or "show"`);
});

test('a stuck train: what to do about it', () => {
  assert.ok(ids('stuck').slice(0, 2).includes('trouble/trains'), ids('stuck').join(', '));
});

test('a snippet: short, escaped, starting near the first match, its words marked', () => {
  const [first] = search('rate war');
  assert.ok(first.snippet.replace(/<\/?mark>/g, '').length <= 180, first.snippet);
  assert.match(first.snippet, /<mark>rate<\/mark> <mark>war<\/mark>/i);
  assert.doesNotMatch(first.snippet.replace(/<\/?mark>/g, ''), /<|>/, 'nothing else as markup');
  const amp = search('route & cars')[0];
  assert.ok(amp, 'a search with an ampersand');
  assert.doesNotMatch(amp.snippet.replace(/<\/?mark>/g, '').replace(/&amp;/g, ''), /&(?!\w+;)/, 'the ampersand escaped');
  assert.deepEqual(search(''), []);
  assert.deepEqual(search('   '), []);
});

// ---------- in Dutch, which writes words as one that English writes as two ----------
const dutch = createHelpSearch({ chapters: helpChapters('help/nl') }, { compounds: true }), idsNL = query => dutch(query).map(result => result.id);

test('Dutch: the section that is about it first, also with a typo, or while typing', () => {
  assert.equal(idsNL('tarievenoorlog')[0], 'rivals/rate-wars');
  assert.equal(idsNL('tarivenoorlog')[0], 'rivals/rate-wars');
  assert.equal(idsNL('tarieveno')[0], 'rivals/rate-wars');
  assert.equal(idsNL('obligaties')[0], 'money/bonds');
  assert.equal(idsNL('bochten')[0], 'track/curves');
  assert.equal(idsNL('spoed')[0], 'cargo/priority');
  assert.ok(idsNL('staat vast').includes('trouble/trains'));
});

test('Dutch: a word is found at the end of a longer one too, and the whole word marked', () => {
  const shops = dutch('werkplaats');
  assert.ok(shops.length > 5, `${shops.length} sections`);
  assert.ok(shops.some(result => /<mark>locomotiefwerkplaats<\/mark>/i.test(result.snippet)), shops.map(result => result.snippet).join('\n'));
  assert.ok(idsNL('oorlog').includes('rivals/rate-wars'));
  assert.ok(!dutch('erk').some(result => /<mark>\w*werk<\/mark>/.test(result.snippet)), 'but not a mere few letters');
});
