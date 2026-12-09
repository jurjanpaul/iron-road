// Searching the help (MiniSearch), and marking the words found, in results and on the page: each section a document (a chapter's opening and each of its headings), its title
// counting most. Every word typed must be found; the last one as a beginning, so results come while typing. Words found
// as typed are taken as meant; only when nothing is found are typos forgiven (so "shop" never finds "stop", but
// "rait war" finds rate wars). With more than one word, sections with the whole phrase come first.
import MiniSearch from 'minisearch';

const BLOCK = /<\/?(?:p|li|ul|ol|h[1-6]|div|figure|figcaption|table|thead|tbody|tr|td|th|dl|dt|dd|br|nav|section|aside|header)\b[^>]*>/gi;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#'
  ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITIES[e.toLowerCase()] ?? m);
// (block elements part words; inline ones, such as links, are taken out without a trace)
const plain = html => decode(html.replace(/<!--[\s\S]*?-->/g, ' ').replace(BLOCK, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

// The book's sections: [{ id ('trains' for a chapter's opening, 'trains/buying'), chapter, title, text }]
export function helpSections(book) {
  return book.chapters.flatMap(c => {
    const parts = c.html.split(/<h2 id="help-[^"]+"[^>]*>[\s\S]*?<\/h2>/);
    const opening = { id: c.id, chapter: c.title, title: c.title, text: plain(parts[0].replace(/<h1[^>]*>[\s\S]*?<\/h1>/, '')) };
    return [opening, ...c.sections.map((s, k) => ({ id: `${c.id}/${s.id}`, chapter: c.title, title: s.title, text: plain(parts[k + 1] ?? '') }))];
  });
}

const esc = s => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const WORD = /([\p{L}\p{N}]+)/u; // (as the index splits words: "engine's" is "engine" and "s")
// a word found: one of the terms matched, as the index has them
const isFound = (word, terms) => terms.includes(word.toLowerCase());
const word = t => new RegExp(`(?<![\\p{L}\\p{N}])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u');

// Some 150 characters of the text from just before the phrase searched for, or else the first word found, as HTML
// with the words found (the terms matched, as the index has them) marked.
export function snippet(text, terms, length = 150, phrase = null) {
  const lower = text.toLowerCase();
  const at = phrase ? lower.indexOf(phrase) : -1;
  const first = at >= 0 ? at : Math.min(...terms.map(t => lower.search(word(t))).filter(i => i >= 0), Infinity);
  let from = first === Infinity ? 0 : Math.max(0, first - 40);
  if (from) from = text.indexOf(' ', from) + 1 || from; // (from a word's beginning)
  let to = Math.min(text.length, from + length);
  if (to < text.length) to = text.lastIndexOf(' ', to) > from ? text.lastIndexOf(' ', to) : to;
  const part = text.slice(from, to).split(WORD).map((p, k) => (k % 2 && isFound(p, terms) ? `<mark>${esc(p)}</mark>` : esc(p))).join('');
  return `${from ? '…' : ''}${part}${to < text.length ? '…' : ''}`;
}

// search(query) -> [{ id, chapter, title, text, terms, snippet }], best first
export function createHelpSearch(book) {
  const ms = new MiniSearch({ fields: ['title', 'text'], storeFields: ['chapter', 'title', 'text'] });
  ms.addAll(helpSections(book));
  const options = fuzzy => ({ boost: { title: 3 }, combineWith: 'AND', prefix: (term, i, all) => i === all.length - 1, fuzzy: fuzzy ? 0.2 : false });
  return query => {
    const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!q) return [];
    let results = ms.search(q, options(false));
    if (!results.length) results = ms.search(q, options(true));
    const phrase = q.includes(' ') && q.replace(/[^\p{L}\p{N} ]/gu, '').trim();
    const has = r => phrase && `${r.title} ${r.text}`.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').includes(phrase);
    return results.map(r => ({ ...r, score: r.score * (has(r) ? 3 : 1) })).sort((a, b) => b.score - a.score)
      .map(r => ({ id: r.id, chapter: r.chapter, title: r.title, text: r.text, terms: r.terms, snippet: snippet(r.text, r.terms, 150, phrase || null) }));
  };
}

// On the page: the words found, marked in the section opened (or a chapter's opening) for a few seconds.
export function markFound(page, chapter, sid, terms) {
  const start = sid ? page.querySelector(`#help-${chapter}-${sid}`) : page.firstElementChild;
  if (!start) return;
  const marks = [];
  for (let e = sid ? start.nextElementSibling : start; e && e.tagName !== 'H2' && !e.matches('.help-pager'); e = e.nextElementSibling) {
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), nodes = [];
    while (walk.nextNode()) nodes.push(walk.currentNode);
    for (const n of nodes) {
      const parts = n.data.split(WORD);
      if (!parts.some((w, k) => k % 2 && isFound(w, terms))) continue;
      const frag = document.createDocumentFragment();
      parts.forEach((w, k) => {
        if (k % 2 && isFound(w, terms)) { const m = document.createElement('mark'); m.className = 'found'; m.textContent = w; frag.append(m); marks.push(m); }
        else if (w) frag.append(w);
      });
      n.replaceWith(frag);
    }
  }
  setTimeout(() => { for (const m of marks) if (m.isConnected) m.replaceWith(m.textContent); }, 4000);
}
