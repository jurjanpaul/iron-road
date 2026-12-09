// The help's chapters hold together: every link between them goes somewhere, every picture is there, every chapter is
// illustrated and linked to from elsewhere, and every dialog's ? opens a chapter (or section) that exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { helpChapters } from '../scripts/help-bundle.mjs';

const chapters = helpChapters();
const ids = new Set(chapters.map(c => c.id));
const exists = topic => { const [c, s] = topic.split('/'); const ch = chapters.find(x => x.id === c); return !!ch && (!s || ch.sections.some(x => x.id === s)); };
const links = c => [...c.html.matchAll(/href="#([^"]+)"/g)].map(m => m[1]);

test('a book: an introduction first, chapters on every part of the game, the differences from the original, credits', () => {
  assert.equal(chapters[0].id, 'introduction');
  for (const id of ['getting-started', 'installing', 'screen', 'track', 'stations', 'trains', 'cargo', 'money', 'stock-market', 'rivals', 'news', 'maps',
    'saving', 'controls', 'tips', 'trouble', 'differences', 'known-issues', 'credits'])
    assert.ok(ids.has(id), `a chapter on ${id}`);
  // (the known issues are as many as there are: one will do)
  for (const c of chapters) assert.ok(c.title && c.sections.length >= (c.id === 'known-issues' ? 1 : 2), `${c.id}: a title and sections`);
});

test('every link goes somewhere, and every chapter is linked to from another', () => {
  for (const c of chapters) for (const l of links(c)) assert.ok(exists(l), `${c.id}: link to #${l}`);
  for (const c of chapters.slice(1)) assert.ok(chapters.some(o => o !== c && links(o).some(l => l.split('/')[0] === c.id)), `${c.id}: linked from elsewhere`);
  for (const c of chapters) assert.ok(links(c).length >= 4, `${c.id}: well linked (${links(c).length})`);
});

test('illustrated with screenshots, 30 or more, every one there and used', () => {
  const used = new Set();
  for (const c of chapters) {
    const imgs = [...c.html.matchAll(/<img [^>]*src="img\/([^"]+)"/g)].map(m => m[1]);
    assert.ok(imgs.length >= 1 || c.id === 'known-issues', `${c.id}: illustrated`); // (a list of issues needs no picture)
    for (const f of imgs) { assert.ok(existsSync(`help/img/${f}`), `help/img/${f}`); used.add(f); }
    for (const tag of c.html.match(/<img [^>]*>/g) ?? []) assert.match(tag, /alt="[^"]+"/, `${c.id}: every picture described (${tag.slice(0, 60)})`);
  }
  assert.ok(used.size >= 30, `${used.size} pictures`);
  for (const f of readdirSync('help/img')) assert.ok(used.has(f), `help/img/${f} is used`);
});

test('the differences from the original, with where to play it, and a link to the known issues', () => {
  const d = chapters.find(c => c.id === 'differences').html;
  assert.match(d, /href="#known-issues"/);
  assert.match(d, /href="https:\/\/www\.myabandonware\.com\/game\/sid-meier-s-railroad-tycoon-zn\/play-zn"/);
});

test("every dialog's ? opens a chapter that exists", () => {
  const src = readdirSync('src/ui').map(f => readFileSync(`src/ui/${f}`, 'utf8')).join('\n') + readFileSync('src/ui.js', 'utf8');
  const topics = [...src.matchAll(/help: (?:existing \? )?'([a-z/-]+)'(?: : '([a-z/-]+)')?/g), ...src.matchAll(/'((?:stock-market|money)[a-z/-]*)'/g)]
    .flatMap(m => m.slice(1)).filter(Boolean);
  assert.ok(topics.length >= 10, `${topics.length} topics`);
  for (const t of topics) assert.ok(exists(t), `#${t}`);
});

test('nothing too technical for players: no crash log', () => {
  for (const c of helpChapters()) assert.doesNotMatch(c.html, /crash log|crash-log/i, c.id);
});
