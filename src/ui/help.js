// The help: a book of chapters with a table of contents, opened over everything (the title screen, the game, a
// dialog) by the ? buttons, at a chapter or a section ("trains" or "trains/buying"). Its text and pictures are not
// part of the page: help/content.js and help/img beside it (in another language than English, those in help/<its tag>)
// are loaded the first time it is opened (see scripts/help-bundle.mjs). Links between chapters (href="#trains/route") stay in the help; Back goes back.
// The field in the header searches it (help-search.js): results as you type, in the page's place; a result opens its
// section with the words found marked there for a moment.
import { esc } from '../format.js';
import { say, sayHTML, spoken } from '../lang/index.js';
import { createHelpSearch, markFound } from './help-search.js';

// where the book in the language spoken is
const BASE = () => new URL(/^(en|xx)$/.test(spoken().tag) ? 'help/' : `help/${spoken().tag}/`, document.baseURI).href;
const books = new Map(); // the content, once asked for, by where it came from
let view = null; // the open help: { el, history, onClose, from (where the page was scrolled to before the results), found (words to mark on the next page) }
const compounds = () => spoken().tag === 'nl'; // (Dutch writes words together: see help-search.js)
const searches = new Map(); // the search in each book, made the first time it is needed

function load() {
  const base = BASE();
  if (!books.has(base)) books.set(base, new Promise((done, fail) => {
    const script = document.createElement('script');
    script.src = `${base}content.js`;
    script.onload = () => { const book = window.__ironHorseHelp; script.remove(); if (book) done(book); else fail(new Error('empty')); };
    script.onerror = () => { books.delete(base); script.remove(); fail(new Error('unreachable')); };
    document.head.append(script);
  }));
  return books.get(base);
}

export const helpOpen = () => !!view;

// Opens the help at `topic` (or, if it is open, goes there). onOpen/onClose: so the game can pause meanwhile.
export function openHelp(topic = 'introduction', { onOpen, onClose } = {}) {
  if (view) return go(topic);
  const el = document.createElement('div');
  el.id = 'help';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', say('help.title'));
  el.innerHTML = `<div class="help-sheet">
    <header class="help-head">
      <button class="help-nav" data-help-back disabled title="${sayHTML('help.back')}">‹ ${sayHTML('help.back')}</button>
      <button class="help-nav help-contents" data-help-toc aria-expanded="false" title="${sayHTML('help.contentsHint')}">${sayHTML('help.contents')}</button>
      <label class="help-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6"/></svg><input type="search" placeholder="${sayHTML('help.search')}" aria-label="${sayHTML('help.search')}" autocomplete="off" spellcheck="false" enterkeyhint="search"></label>
      <b class="help-book">${sayHTML('help.book', { game: say('name.full') })}</b>
      <button class="close-x" data-help-close aria-label="${sayHTML('help.close')}" title="${sayHTML('common.close')}">×</button>
    </header>
    <div class="help-body"><nav class="help-toc" aria-label="${sayHTML('help.contents')}"></nav><article class="help-page" tabindex="-1"><p class="help-loading">${sayHTML('help.opening')}</p></article></div>
  </div>`;
  document.body.append(el);
  view = { el, history: [], onClose };
  onOpen?.();
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKey);
  const field = el.querySelector('.help-search input');
  field.addEventListener('input', () => search(field.value));
  field.addEventListener('focus', () => { if (field.value.trim() && !searching()) search(field.value); });
  field.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const first = el.querySelector('.search-results a');
    if (first) { field.blur(); first.click(); } // (the phone's keyboard goes down)
  });
  document.addEventListener('keydown', onEsc, true);
  go(topic);
  el.querySelector('[data-help-close]').focus();
}

export function closeHelp() {
  if (!view) return;
  const { el, onClose } = view;
  document.removeEventListener('keydown', onEsc, true);
  el.remove();
  view = null;
  onClose?.();
}

// (Escape closes the help first, and nothing under it)
function onEsc(event) {
  if (event.key !== 'Escape' || !view) return;
  event.stopImmediatePropagation(); event.preventDefault();
  const field = view.el.querySelector('.help-search input');
  if (searching() || (document.activeElement === field && field.value)) { field.value = ''; return search(''); } // (the search first)
  if (view.el.classList.contains('toc-open')) return toggleToc(false);
  closeHelp();
}
function onKey(event) { event.stopPropagation(); } // (the game's keys don't act while reading)

function onClick(event) {
  const target = event.target;
  if (target.closest('[data-help-close]')) return closeHelp();
  if (target.closest('[data-help-back]')) return back();
  if (target.closest('[data-help-toc]')) return toggleToc();
  const link = target.closest('a[href]');
  if (!link) return;
  const href = link.getAttribute('href');
  if (!href.startsWith('#')) return;
  event.preventDefault(); toggleToc(false);
  const result = link.closest('.search-results a');
  if (result) { view.found = result.dataset.terms.split(' '); view.el.classList.remove('searching'); }
  go(href.slice(1));
}

const searching = () => view.el.classList.contains('searching');
// The results for `query` in the page's place (where it was scrolled to remembered); an empty query, the page back.
async function search(query) {
  const help = view, page = help.el.querySelector('.help-page');
  if (!query.trim()) {
    if (!searching()) return;
    help.el.classList.remove('searching');
    await show(help.history.at(-1) ?? 'introduction', false);
    help.el.scrollTop = help.from ?? 0;
    return;
  }
  const book = await load().catch(() => null);
  if (!book || view !== help || help.el.querySelector('.help-search input').value !== query) return; // (typed on meanwhile)
  if (!searches.has(book)) searches.set(book, createHelpSearch(book, { compounds: compounds() }));
  toggleToc(false);
  if (!searching()) { help.from = help.el.scrollTop; help.el.classList.add('searching'); }
  help.el.querySelector('[data-help-back]').disabled = false; // (back to the page)
  const results = searches.get(book)(query);
  page.innerHTML = `<div class="search-results" aria-live="polite"><p class="count">${results.length
    ? sayHTML('help.found', { count: results.length }) : sayHTML('help.notFound', { query: query.trim() })}</p>
    ${results.map(result => `<a href="#${result.id}" data-terms="${esc(result.terms.join(' '))}"><span class="ch">${esc(result.chapter)}</span><b class="t">${esc(result.title)}</b><p>${result.snippet}</p></a>`).join('')}</div>`;
  help.el.scrollTop = 0;
}

function toggleToc(open = !view.el.classList.contains('toc-open')) {
  const was = view.el.classList.contains('toc-open');
  if (open === was) return;
  // (on a phone the contents take the chapter's place: open them at the top, and close them back where you were)
  if (open && searching()) { view.el.querySelector('.help-search input').value = ''; search(''); } // (the contents instead)
  if (open) view.tocFrom = view.el.scrollTop;
  view.el.classList.toggle('toc-open', open);
  view.el.scrollTop = open ? 0 : view.tocFrom ?? 0;
  view.el.querySelector('[data-help-toc]').setAttribute('aria-expanded', String(open));
}

function back() {
  if (searching()) { const help = view; help.el.classList.remove('searching'); show(help.history.at(-1), false).then(() => { help.el.scrollTop = help.from ?? 0; }); return; } // (the results: back to the page under them)
  if (view.history.length < 2) return;
  view.history.pop();
  show(view.history.at(-1), false);
}

function go(topic) { show(topic, true); }

async function show(topic, push) {
  const help = view;
  let book;
  try { book = await load(); } catch {
    help.el.querySelector('.help-page').innerHTML = `<h1>${sayHTML('help.title')}</h1><p class="help-error">${sayHTML('help.failed')}</p>`;
    return;
  }
  if (view !== help) return; // closed meanwhile
  const [cid, sid] = topic.split('/');
  const chapter = book.chapters.find(chapter => chapter.id === cid) ?? book.chapters[0];
  if (push && help.history.at(-1) !== topic) help.history.push(topic);
  help.el.querySelector('[data-help-back]').disabled = help.history.length < 2;
  help.el.dataset.chapter = chapter.id;
  const i = book.chapters.indexOf(chapter), prev = book.chapters[i - 1], next = book.chapters[i + 1];
  help.el.querySelector('.help-toc').innerHTML = `<ol>${book.chapters.map(each => `<li class="${each === chapter ? 'on' : ''}">
      <a href="#${each.id}" ${each === chapter ? 'aria-current="page"' : ''}>${esc(each.title)}</a>
      ${each === chapter && each.sections.length ? `<ol>${each.sections.map(section => `<li><a href="#${each.id}/${section.id}">${esc(section.title)}</a></li>`).join('')}</ol>` : ''}</li>`).join('')}</ol>`;
  const page = help.el.querySelector('.help-page');
  page.innerHTML = `${chapter.html}
    <nav class="help-pager">${prev ? `<a class="prev" href="#${prev.id}">‹ ${esc(prev.title)}</a>` : '<span></span>'}
      ${next ? `<a class="next" href="#${next.id}">${esc(next.title)} ›</a>` : ''}</nav>`;
  for (const img of page.querySelectorAll('img')) { img.loading = 'lazy'; img.src = new URL(img.getAttribute('src'), BASE()).href; } // (beside the book, not the page)
  for (const link of page.querySelectorAll('a[href^="http"]')) { link.target = '_blank'; link.rel = 'noopener'; }
  const target = sid && page.querySelector(`#help-${chapter.id}-${sid}`);
  if (target) target.scrollIntoView({ block: 'start' }); // (under the bar at the top: the headings' scroll margin)
  else help.el.scrollTop = 0; // (the book scrolls as a whole)
  if (help.found) { markFound(page, chapter.id, sid, help.found, { compounds: compounds() }); help.found = null; }
}
