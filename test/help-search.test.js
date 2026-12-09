// Searching the help: each section is found by its words (a typo forgiven where nothing is found as typed, the last word typed
// matched as a beginning), a section with the whole phrase first; each result with a short snippet, its words marked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { helpChapters } from '../scripts/help-bundle.mjs';
import { helpSections, createHelpSearch } from '../src/ui/help-search.js';

const book = { chapters: helpChapters() };
const search = createHelpSearch(book);
const ids = q => search(q).map(r => r.id);

test('a section for each part of a chapter: its opening and each heading, as plain text', () => {
  const sections = helpSections(book);
  for (const c of book.chapters) {
    assert.ok(sections.some(s => s.id === c.id && s.title === c.title), `${c.id}: its opening`);
    for (const s of c.sections) assert.ok(sections.some(x => x.id === `${c.id}/${s.id}` && x.title === s.title && x.chapter === c.title), `${c.id}/${s.id}`);
  }
  for (const s of sections) {
    assert.doesNotMatch(s.text, /<|&amp;|&lt;|&gt;/, `${s.id}: no markup left`);
    assert.doesNotMatch(s.text, /\( | \)| ,| \.(?!\.)/, `${s.id}: no space where a tag was taken out (${s.text.match(/.{0,20}(\( | \)| ,| \.).{0,20}/)?.[0]})`);
  }
  const rate = sections.find(s => s.id === 'rivals/rate-wars');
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
  const r = search('engine shop');
  assert.ok(r.length > 3);
  for (const x of r.slice(0, 3)) assert.match(x.text, /engine shop/i, `${x.id}: has the phrase`);
  for (const x of search('shop')) assert.match(`${x.title} ${x.text}`, /\bshop/i, `${x.id}: "shop", not "stop" or "show"`);
});

test('a stuck train: what to do about it', () => {
  assert.ok(ids('stuck').slice(0, 2).includes('trouble/trains'), ids('stuck').join(', '));
});

test('a snippet: short, escaped, starting near the first match, its words marked', () => {
  const [r] = search('rate war');
  assert.ok(r.snippet.replace(/<\/?mark>/g, '').length <= 180, r.snippet);
  assert.match(r.snippet, /<mark>rate<\/mark> <mark>war<\/mark>/i);
  assert.doesNotMatch(r.snippet.replace(/<\/?mark>/g, ''), /<|>/, 'nothing else as markup');
  const amp = search('route & cars')[0];
  assert.ok(amp, 'a search with an ampersand');
  assert.doesNotMatch(amp.snippet.replace(/<\/?mark>/g, '').replace(/&amp;/g, ''), /&(?!\w+;)/, 'the ampersand escaped');
  assert.deepEqual(search(''), []);
  assert.deepEqual(search('   '), []);
});
