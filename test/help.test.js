// The help's chapters hold together: every link between them goes somewhere, every picture is there, every chapter is
// illustrated and linked to from elsewhere, and every dialog's ? opens a chapter (or section) that exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { helpChapters } from '../scripts/help-bundle.mjs';

const chapters = helpChapters();
const ids = new Set(chapters.map(chapter => chapter.id));
const exists = topic => { const [chapterId, sectionId] = topic.split('/'); const ch = chapters.find(chapter => chapter.id === chapterId); return !!ch && (!sectionId || ch.sections.some(section => section.id === sectionId)); };
const links = chapter => [...chapter.html.matchAll(/href="#([^"]+)"/g)].map(match => match[1]);

test('a book: an introduction first, chapters on every part of the game, the differences from the original, credits', () => {
  assert.equal(chapters[0].id, 'introduction');
  for (const id of ['getting-started', 'installing', 'screen', 'track', 'stations', 'trains', 'cargo', 'money', 'stock-market', 'rivals', 'news', 'maps',
    'saving', 'controls', 'tips', 'trouble', 'differences', 'known-issues', 'credits'])
    assert.ok(ids.has(id), `a chapter on ${id}`);
  // (the known issues are as many as there are: one will do)
  for (const chapter of chapters) assert.ok(chapter.title && chapter.sections.length >= (chapter.id === 'known-issues' ? 1 : 2), `${chapter.id}: a title and sections`);
});

test('every link goes somewhere, and every chapter is linked to from another', () => {
  for (const chapter of chapters) for (const link of links(chapter)) assert.ok(exists(link), `${chapter.id}: link to #${link}`);
  for (const chapter of chapters.slice(1)) assert.ok(chapters.some(other => other !== chapter && links(other).some(link => link.split('/')[0] === chapter.id)), `${chapter.id}: linked from elsewhere`);
  for (const chapter of chapters) assert.ok(links(chapter).length >= 4, `${chapter.id}: well linked (${links(chapter).length})`);
});

test('illustrated with screenshots, 30 or more, every one there and used', () => {
  const used = new Set();
  for (const chapter of chapters) {
    const imgs = [...chapter.html.matchAll(/<img [^>]*src="img\/([^"]+)"/g)].map(match => match[1]);
    assert.ok(imgs.length >= 1 || chapter.id === 'known-issues', `${chapter.id}: illustrated`); // (a list of issues needs no picture)
    for (const file of imgs) { assert.ok(existsSync(`help/img/${file}`), `help/img/${file}`); used.add(file); }
    for (const tag of chapter.html.match(/<img [^>]*>/g) ?? []) assert.match(tag, /alt="[^"]+"/, `${chapter.id}: every picture described (${tag.slice(0, 60)})`);
  }
  assert.ok(used.size >= 30, `${used.size} pictures`);
  for (const file of readdirSync('help/img')) assert.ok(used.has(file), `help/img/${file} is used`);
});

test('the differences from the original, with where to play it, and a link to the known issues', () => {
  const differences = chapters.find(chapter => chapter.id === 'differences').html;
  assert.match(differences, /href="#known-issues"/);
  assert.match(differences, /href="https:\/\/www\.myabandonware\.com\/game\/sid-meier-s-railroad-tycoon-zn\/play-zn"/);
});

test("every dialog's ? opens a chapter that exists", () => {
  const src = readdirSync('src/ui').map(file => readFileSync(`src/ui/${file}`, 'utf8')).join('\n') + readFileSync('src/ui.js', 'utf8');
  const topics = [...src.matchAll(/help: (?:existing \? )?'([a-z/-]+)'(?: : '([a-z/-]+)')?/g), ...src.matchAll(/'((?:stock-market|money)[a-z/-]*)'/g)]
    .flatMap(match => match.slice(1)).filter(Boolean);
  assert.ok(topics.length >= 10, `${topics.length} topics`);
  for (const topic of topics) assert.ok(exists(topic), `#${topic}`);
});

test('nothing too technical for players: no crash log', () => {
  for (const chapter of helpChapters()) assert.doesNotMatch(chapter.html, /crash log|crash-log/i, chapter.id);
});

test('a marked picture has a numbered marker for every line of the key below it, in order, and no more', () => {
  for (const chapter of chapters)
    for (const [, markers, key] of chapter.html.matchAll(/<div class="marked">([\s\S]*?)<\/div>[\s\S]*?<ol class="keyed">([\s\S]*?)<\/ol>/g)) {
      const numbers = [...markers.matchAll(/<i [^>]*>(\d+)<\/i>/g)].map(match => Number(match[1])), lines = key.match(/<li>/g) ?? [];
      assert.deepEqual(numbers, lines.map((_, k) => k + 1), `${chapter.id}: markers 1 to ${lines.length}`);
    }
});

test('the screen at a glance explains what needs explaining: not the game\'s own name', () => {
  const intro = chapters.find(chapter => chapter.id === 'introduction').html;
  assert.doesNotMatch(intro, /<li>The company’s name\.<\/li>/);
});

test('known issues: the one there is, and where to report any other', () => {
  const page = chapters.find(chapter => chapter.id === 'known-issues').html;
  assert.doesNotMatch(page, /still being built/);
  assert.match(page, /href="https:\/\/github\.com\/jurjanpaul\/iron-road\/issues"/);
});
