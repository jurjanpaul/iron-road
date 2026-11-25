// Suggested company names on the title screen: random, in the style of the period and the country.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestCompany } from '../src/names.js';

// a repeatable stand-in for Math.random
const seq = seed => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

test('suggestions vary', () => {
  for (const map of ['gb', 'us', 'eu']) {
    const r = seq(7), names = new Set(Array.from({ length: 40 }, () => suggestCompany(map, r)));
    assert.ok(names.size >= 25, `${map}: ${names.size} different names out of 40`);
  }
});

test('a British company is a Railway, an American one a Railroad or Rail Road, a European one a Railway or a Company', () => {
  const r = seq(11);
  for (let i = 0; i < 50; i++) {
    assert.match(suggestCompany('gb', r), /Railway$/);
    assert.match(suggestCompany('us', r), /Rail ?[Rr]oad$/);
    assert.match(suggestCompany('eu', r), /Railway$|Railways$|Company$/);
  }
});

test('names fit the name box and never join a place to itself', () => {
  const r = seq(3);
  for (let i = 0; i < 300; i++) for (const map of ['gb', 'us', 'eu']) {
    const name = suggestCompany(map, r);
    assert.ok(name.length <= 40, name);
    const m = name.match(/^(.+?) & (.+?) /);
    if (m) assert.notEqual(m[1], m[2], name);
  }
});
