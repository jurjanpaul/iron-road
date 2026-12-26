// Suggested company names on the title screen: random, in the style of the period and the country.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestCompany } from '../src/names.js';
import { speak } from '../src/lang/index.js';

// a repeatable stand-in for Math.random
const seq = seed => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

test('suggestions vary', () => {
  for (const map of ['gb', 'us', 'eu']) {
    const random = seq(7), names = new Set(Array.from({ length: 40 }, () => suggestCompany(map, random)));
    assert.ok(names.size >= 25, `${map}: ${names.size} different names out of 40`);
  }
});

test('a British company is a Railway, an American one a Railroad or Rail Road, a European one a Railway or a Company', () => {
  const random = seq(11);
  for (let i = 0; i < 50; i++) {
    assert.match(suggestCompany('gb', random), /Railway$/);
    assert.match(suggestCompany('us', random), /Rail ?[Rr]oad$/);
    assert.match(suggestCompany('eu', random), /Railway$|Railways$|Company$/);
  }
});

test('Europe has no language of its own: its names are in the one spoken; the other maps keep theirs', () => {
  const random = seq(5), some = map => Array.from({ length: 60 }, () => suggestCompany(map, random));
  speak('nl');
  try {
    for (const name of some('eu')) assert.match(name, /[Ss]poorweg(en|-Maatschappij)?$/, name);
    for (const name of some('gb')) assert.match(name, /Railway$/, name);
    for (const name of some('us')) assert.match(name, /Rail ?[Rr]oad$/, name);
  } finally { speak('en'); }
  for (const name of some('nl')) assert.match(name, /Spoorweg/, name); // (in English too)
});

test('names fit the name box and never join a place to itself', () => {
  for (const tag of ['nl', 'en']) { speak(tag); fit(); } // (English last: it stays spoken)
});
function fit() {
  const random = seq(3);
  for (let i = 0; i < 300; i++) for (const map of ['gb', 'us', 'eu']) {
    const name = suggestCompany(map, random);
    assert.ok(name.length <= 40, name);
    const match = name.match(/^(.+?) & (.+?) /);
    if (match) assert.notEqual(match[1], match[2], name);
  }
}
