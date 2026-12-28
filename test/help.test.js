// The help's chapters hold together: every link between them goes somewhere, every picture is there, every chapter is
// illustrated and linked to from elsewhere, and every dialog's ? opens a chapter (or section) that exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { helpChapters, HELP } from '../scripts/help-bundle.mjs';
import { LANGUAGES } from '../src/lang/index.js';
import { textsOf, chapterMark } from './lang/texts.js';

// (the English book; those in the other languages match it: at the end)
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

// ---------- the other languages ----------
test('a Help in every language the game speaks', () => assert.deepEqual(HELP.map(({ tag, dir }) => [tag, helpChapters(dir).length]), LANGUAGES.map(({ tag }) => [tag, chapters.length])));

// a chapter's marks: its tags, but for what is in words (a picture's description) and its size, in no order (a sentence
// in another language has its links elsewhere), nor its plain paragraphs (a long one may be cut in two)
const marks = html => (html.match(/<[^>]+>/g) ?? []).filter(tag => !/^<\/?p>$/.test(tag)).map(tag => tag.replace(/ alt="[^"]*"| (?:width|height)="\d+"/g, '').replace('"../img/', '"img/').replace(/\s+/g, ' ')).toSorted();
for (const { tag, dir } of HELP.filter(({ tag }) => tag !== 'en')) {
  const book = helpChapters(dir);
  test(`${tag}: the same chapters and sections, in the same order, each with the same links, pictures and tables`, () => {
    assert.deepEqual(book.map(({ id, sections }) => [id, sections.map(section => section.id)]), chapters.map(({ id, sections }) => [id, sections.map(section => section.id)]));
    book.forEach((chapter, k) => assert.deepEqual(marks(chapter.html), marks(chapters[k].html), chapter.id));
  });
  test(`${tag}: the pictures there are of the game in that language; the drawings, without words, are shared`, () => {
    const own = readdirSync(`${dir}/img`), shared = readdirSync('help/img').filter(file => !own.includes(file));
    assert.ok(own.length >= 40, `${own.length} of its own`);
    assert.deepEqual(own.filter(file => !existsSync(`help/img/${file}`)), [], 'as in English');
    for (const file of shared) assert.match(file, /^(wagon-|works-|app-icon)/, `${file}: with words in it?`);
    for (const chapter of book) for (const [, path] of chapter.html.matchAll(/<img src="([^"]+)" width="\d+" height="\d+"/g)) assert.ok(existsSync(`${dir}/${path}`), path);
  });
  test(`${tag}: no chapter made from English that has changed since`, () => {
    const from = JSON.parse(readFileSync(new URL(`./lang/${tag}-help-from.json`, import.meta.url), 'utf8'));
    assert.deepEqual(chapters.filter(({ id }) => from[id] !== chapterMark(id)).map(({ id }) => `help/${id}`), [], `look at these again in ${dir}/chapters, then: npm run translated -- <their names>`);
  });
  test(`${tag}: what the game says is quoted as it says it: a button named in bold in English is there by its own name`, () => {
    const [english, own] = [textsOf(LANGUAGES[0].catalogue), textsOf(LANGUAGES.find(language => language.tag === tag).catalogue)], names = new Map();
    for (const [key, text] of Object.entries(english)) if (typeof text === 'string' && /^\p{Lu}/u.test(text) && !key.startsWith('goods.')) names.set(text, [...(names.get(text) ?? []), own[key]]);
    const bold = html => [...html.replace(/&amp;/g, '&').matchAll(/<b>([^<]+)<\/b>/g)].map(match => match[1].replace(/\s+/g, ' '));
    // (but the chapter on installing: what it names are the buttons of browsers)
    const missing = chapters.flatMap(({ id, html }, k) => { if (id === 'installing') return []; const there = bold(book[k].html).map(text => text.toLowerCase()); return bold(html).filter(text => names.has(text) && !names.get(text).some(name => there.includes(name.toLowerCase()))).map(text => `${id}: ${text} (${[...new Set(names.get(text))].join(' / ')})`); });
    assert.deepEqual(missing, []);
  });
}

test('the arrow of the next stop keeps its distance (the space right after a code only ends it)', () => {
  assert.match(readFileSync('src/style.css', 'utf8'), /content: "▶\\FE0E {2}"/);
});

test('no sign that an iPhone would show as an emoji is typed by the style sheet', () => {
  const typed = [...readFileSync('src/style.css', 'utf8').matchAll(/content: (["'])(.*?)\1/g)].map(([, , text]) => text).filter(text => /\p{Emoji}/u.test(text.replace(/[\d#*]/g, '')) && !/\\FE0E/.test(text));
  assert.deepEqual(typed, []);
});
