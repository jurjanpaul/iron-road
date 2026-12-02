// The help: a book of chapters with a table of contents, opened over everything (the title screen, the game, a
// dialog) by the ? buttons, at a chapter or a section ("trains" or "trains/buying"). Its text and pictures are not
// part of the page: help/content.js and help/img beside it are loaded the first time it is opened (see
// scripts/help-bundle.mjs). Links between chapters (href="#trains/route") stay in the help; Back goes back.
import { esc } from '../format.js';

const BASE = () => new URL('help/', document.baseURI).href;
let loading = null; // the content, once asked for
let view = null; // the open help: { el, history, onClose }

function load() {
  loading ??= new Promise((done, fail) => {
    if (window.__ironHorseHelp) return done(window.__ironHorseHelp);
    const s = document.createElement('script');
    s.src = `${BASE()}content.js`;
    s.onload = () => (window.__ironHorseHelp ? done(window.__ironHorseHelp) : fail(new Error('empty')));
    s.onerror = () => { loading = null; s.remove(); fail(new Error('unreachable')); };
    document.head.append(s);
  });
  return loading;
}

export const helpOpen = () => !!view;

// Opens the help at `topic` (or, if it is open, goes there). onOpen/onClose: so the game can pause meanwhile.
export function openHelp(topic = 'introduction', { onOpen, onClose } = {}) {
  if (view) return go(topic);
  const el = document.createElement('div');
  el.id = 'help';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Help');
  el.innerHTML = `<div class="help-sheet">
    <header class="help-head">
      <button class="help-nav" data-help-back disabled title="Back">‹ Back</button>
      <button class="help-nav help-contents" data-help-toc aria-expanded="false" title="Table of contents">Contents</button>
      <b class="help-book"><i>Magnate of the Iron Road</i> · Help</b>
      <button class="close-x" data-help-close aria-label="Close the help" title="Close">×</button>
    </header>
    <div class="help-body"><nav class="help-toc" aria-label="Contents"></nav><article class="help-page" tabindex="-1"><p class="help-loading">Opening the help…</p></article></div>
  </div>`;
  document.body.append(el);
  view = { el, history: [], onClose };
  onOpen?.();
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKey);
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
function onEsc(e) {
  if (e.key !== 'Escape' || !view) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (view.el.classList.contains('toc-open')) return toggleToc(false);
  closeHelp();
}
function onKey(e) { e.stopPropagation(); } // (the game's keys don't act while reading)

function onClick(e) {
  const t = e.target;
  if (t.closest('[data-help-close]')) return closeHelp();
  if (t.closest('[data-help-back]')) return back();
  if (t.closest('[data-help-toc]')) return toggleToc();
  const a = t.closest('a[href]');
  if (!a) return;
  const href = a.getAttribute('href');
  if (href.startsWith('#')) { e.preventDefault(); toggleToc(false); go(href.slice(1)); }
}

function toggleToc(open = !view.el.classList.contains('toc-open')) {
  const was = view.el.classList.contains('toc-open');
  if (open === was) return;
  // (on a phone the contents take the chapter's place: open them at the top, and close them back where you were)
  if (open) view.tocFrom = view.el.scrollTop;
  view.el.classList.toggle('toc-open', open);
  view.el.scrollTop = open ? 0 : view.tocFrom ?? 0;
  view.el.querySelector('[data-help-toc]').setAttribute('aria-expanded', String(open));
}

function back() {
  if (view.history.length < 2) return;
  view.history.pop();
  show(view.history.at(-1), false);
}

function go(topic) { show(topic, true); }

async function show(topic, push) {
  const v = view;
  let book;
  try { book = await load(); } catch {
    v.el.querySelector('.help-page').innerHTML = `<h1>Help</h1><p class="help-error">The help could not be loaded. It is kept beside the
      game and needs the connection the game came over; try again in a moment.</p>`;
    return;
  }
  if (view !== v) return; // closed meanwhile
  const [cid, sid] = topic.split('/');
  const chapter = book.chapters.find(c => c.id === cid) ?? book.chapters[0];
  if (push && v.history.at(-1) !== topic) v.history.push(topic);
  v.el.querySelector('[data-help-back]').disabled = v.history.length < 2;
  v.el.dataset.chapter = chapter.id;
  const i = book.chapters.indexOf(chapter), prev = book.chapters[i - 1], next = book.chapters[i + 1];
  v.el.querySelector('.help-toc').innerHTML = `<ol>${book.chapters.map(c => `<li class="${c === chapter ? 'on' : ''}">
      <a href="#${c.id}" ${c === chapter ? 'aria-current="page"' : ''}>${esc(c.title)}</a>
      ${c === chapter && c.sections.length ? `<ol>${c.sections.map(s => `<li><a href="#${c.id}/${s.id}">${esc(s.title)}</a></li>`).join('')}</ol>` : ''}</li>`).join('')}</ol>`;
  const page = v.el.querySelector('.help-page');
  page.innerHTML = `${chapter.html}
    <nav class="help-pager">${prev ? `<a class="prev" href="#${prev.id}">‹ ${esc(prev.title)}</a>` : '<span></span>'}
      ${next ? `<a class="next" href="#${next.id}">${esc(next.title)} ›</a>` : ''}</nav>`;
  for (const img of page.querySelectorAll('img[src^="img/"]')) { img.loading = 'lazy'; img.src = BASE() + img.getAttribute('src'); }
  for (const a of page.querySelectorAll('a[href^="http"]')) { a.target = '_blank'; a.rel = 'noopener'; }
  const target = sid && page.querySelector(`#help-${chapter.id}-${sid}`);
  if (target) target.scrollIntoView({ block: 'start' }); // (under the bar at the top: the headings' scroll margin)
  else v.el.scrollTop = 0; // (the book scrolls as a whole)
}
