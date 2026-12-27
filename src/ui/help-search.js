// Searching the help (MiniSearch), and marking the words found, in results and on the page: each section a document (a chapter's opening and each of its headings), its title
// counting most. Every word typed must be found; the last one as a beginning, so results come while typing. Words found
// as typed are taken as meant; only when nothing is found are typos forgiven (so "shop" never finds "stop", but
// "rait war" finds rate wars). With more than one word, sections with the whole phrase come first. In a language that
// writes words together (`compounds`: Dutch), a word is found at the end of a longer one too: "werkplaats" finds
// locomotiefwerkplaats (at its beginning, only while it is typed).
import MiniSearch from 'minisearch';

const BLOCK = /<\/?(?:p|li|ul|ol|h[1-6]|div|figure|figcaption|table|thead|tbody|tr|td|th|dl|dt|dd|br|nav|section|aside|header)\b[^>]*>/gi;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = text => text.replace(/&(#x?[0-9a-f]+|\w+);/gi, (match, entity) => entity[0] === '#'
  ? String.fromCodePoint(entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : +entity.slice(1)) : ENTITIES[entity.toLowerCase()] ?? match);
// (block elements part words; inline ones, such as links, are taken out without a trace)
const plain = html => decode(html.replace(/<!--[\s\S]*?-->/g, ' ').replace(BLOCK, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

// The book's sections: [{ id ('trains' for a chapter's opening, 'trains/buying'), chapter, title, text }]
export function helpSections(book) {
  return book.chapters.flatMap(chapter => {
    const parts = chapter.html.split(/<h2 id="help-[^"]+"[^>]*>[\s\S]*?<\/h2>/);
    const opening = { id: chapter.id, chapter: chapter.title, title: chapter.title, text: plain(parts[0].replace(/<h1[^>]*>[\s\S]*?<\/h1>/, '')) };
    return [opening, ...chapter.sections.map((section, k) => ({ id: `${chapter.id}/${section.id}`, chapter: chapter.title, title: section.title, text: plain(parts[k + 1] ?? '') }))];
  });
}

const esc = text => text.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const WORD = /([\p{L}\p{N}]+)/u; // (as the index splits words: "engine's" is "engine" and "s")
// the ends of a long word that may be words themselves: of locomotiefwerkplaats, …werkplaats, erkplaats, …, laats
const SHORTEST = 5, BEFORE = 3; // (letters: of such an end, and of what comes before it)
const endsOf = term => Array.from({ length: Math.max(0, term.length - SHORTEST - BEFORE + 1) }, (_, k) => term.slice(BEFORE + k));
// a word found: one of the terms matched, as the index has them (or, in a language that writes words together, ending in one)
const isFound = (word, terms, compounds = false) => terms.includes(word.toLowerCase()) || (compounds && endsOf(word.toLowerCase()).some(end => terms.includes(end)));
const word = (term, compounds = false) => new RegExp(`(?<![\\p{L}\\p{N}])${compounds && term.length >= SHORTEST ? `(?:\\p{L}{${BEFORE},})?` : ''}${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u');

// Some 150 characters of the text from just before the phrase searched for, or else the first word found, as HTML
// with the words found (the terms matched, as the index has them) marked.
export function snippet(text, terms, length = 150, phrase = null, compounds = false) {
  const lower = text.toLowerCase();
  const at = phrase ? lower.indexOf(phrase) : -1;
  const first = at >= 0 ? at : Math.min(...terms.map(term => lower.search(word(term, compounds))).filter(i => i >= 0), Infinity);
  let from = first === Infinity ? 0 : Math.max(0, first - 40);
  if (from) from = text.indexOf(' ', from) + 1 || from; // (from a word's beginning)
  let to = Math.min(text.length, from + length);
  if (to < text.length) to = text.lastIndexOf(' ', to) > from ? text.lastIndexOf(' ', to) : to;
  const part = text.slice(from, to).split(WORD).map((piece, k) => (k % 2 && isFound(piece, terms, compounds) ? `<mark>${esc(piece)}</mark>` : esc(piece))).join('');
  return `${from ? '…' : ''}${part}${to < text.length ? '…' : ''}`;
}

// search(query) -> [{ id, chapter, title, text, terms, snippet }], best first
export function createHelpSearch(book, { compounds = false } = {}) {
  const processTerm = term => { const lower = term.toLowerCase(); return compounds ? [lower, ...endsOf(lower)] : lower; };
  const miniSearch = new MiniSearch({ fields: ['title', 'text'], storeFields: ['chapter', 'title', 'text'], processTerm, searchOptions: { processTerm: term => term.toLowerCase() } });
  miniSearch.addAll(helpSections(book));
  const options = fuzzy => ({ boost: { title: 3 }, combineWith: 'AND', prefix: (term, i, all) => i === all.length - 1, fuzzy: fuzzy ? 0.2 : false });
  return query => {
    const normalized = query.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!normalized) return [];
    let results = miniSearch.search(normalized, options(false));
    if (!results.length) results = miniSearch.search(normalized, options(true));
    const phrase = normalized.includes(' ') && normalized.replace(/[^\p{L}\p{N} ]/gu, '').trim();
    const has = result => phrase && `${result.title} ${result.text}`.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').includes(phrase);
    return results.map(result => ({ ...result, score: result.score * (has(result) ? 3 : 1) })).sort((a, b) => b.score - a.score)
      .map(result => ({ id: result.id, chapter: result.chapter, title: result.title, text: result.text, terms: result.terms, snippet: snippet(result.text, result.terms, 150, phrase || null, compounds) }));
  };
}

// On the page: the words found, marked in the section opened (or a chapter's opening) for a few seconds.
export function markFound(page, chapter, sid, terms, { compounds = false } = {}) {
  const start = sid ? page.querySelector(`#help-${chapter}-${sid}`) : page.firstElementChild;
  if (!start) return;
  const marks = [];
  for (let element = sid ? start.nextElementSibling : start; element && element.tagName !== 'H2' && !element.matches('.help-pager'); element = element.nextElementSibling) {
    const walk = document.createTreeWalker(element, NodeFilter.SHOW_TEXT), nodes = [];
    while (walk.nextNode()) nodes.push(walk.currentNode);
    for (const node of nodes) {
      const parts = node.data.split(WORD);
      if (!parts.some((piece, k) => k % 2 && isFound(piece, terms, compounds))) continue;
      const frag = document.createDocumentFragment();
      parts.forEach((piece, k) => {
        if (k % 2 && isFound(piece, terms, compounds)) { const mark = document.createElement('mark'); mark.className = 'found'; mark.textContent = piece; frag.append(mark); marks.push(mark); }
        else if (piece) frag.append(piece);
      });
      node.replaceWith(frag);
    }
  }
  setTimeout(() => { for (const mark of marks) if (mark.isConnected) mark.replaceWith(mark.textContent); }, 4000);
}
