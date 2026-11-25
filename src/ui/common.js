// Small helpers shared by the panel and its dialogs.
import { mainStation } from '../game.js';
export const $ = (sel, root = document) => root.querySelector(sel);
export const hex = c => `#${c.toString(16).padStart(6, '0')}`;
let CURRENCY = '$';
export const setCurrency = c => { CURRENCY = c; };
export const currency = () => CURRENCY;
export const money = n => `${n < 0 ? '−' : ''}${CURRENCY}${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
// lists of stations and towns are alphabetical (routes keep their own order)
export const byName = (a, b) => a.name.localeCompare(b.name);
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Fills a dialog opened with openModal: a leading header or masthead (and the rule under it) goes into
// the fixed head beside the ×; the rest into the body, which scrolls.
export function fillSheet(body, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  const head = body.parentElement.querySelector(':scope > .sheet-head > .head-content');
  const first = t.content.firstElementChild;
  if (head && first?.matches('header, .masthead')) {
    const parts = [first];
    if (first.nextElementSibling?.matches('.rule')) parts.push(first.nextElementSibling);
    head.replaceChildren(...parts);
  }
  body.replaceChildren(t.content);
}

// An action's outcome inside the dialog where it was taken: a line pinned to the bottom of the dialog's
// scrolling body, so it is seen however far the dialog is scrolled; green (ok) or red (warn), with the reason.
// Replaces any earlier one. (A toast would be drawn behind the dialog's backdrop.)
export function dialogNote(text, kind = 'ok') {
  const body = document.querySelector('#modal:not([hidden]) .sheet-body');
  if (!body) return false;
  body.querySelector('.dialog-note')?.remove();
  const p = document.createElement('p');
  p.className = `dialog-note ${kind}`;
  p.setAttribute('role', 'status');
  p.textContent = text;
  body.append(p);
  return true;
}

// A rival railroad's name, as a link to its main station (the one that earned it most): the click is handled for
// the whole page (ui.js). Plain text for your own railroad, and for one without stations.
export const companyLink = (g, owner, name) => (owner !== 0 && mainStation(g, owner) ? `<a class="place co-link" data-company="${owner}">${esc(name)}</a>` : esc(name));
