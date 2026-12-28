// Small helpers shared by the panel and its dialogs.
import { mainStation, rivalOf } from '../game.js';
import { esc, formatMoney } from '../format.js';
import { CARGO } from '../economy.js';
import { YOU } from '../world.js';
import { spoken, sayHTML } from '../lang/index.js';
export const $ = (sel, root = document) => root.querySelector(sel);
// a dialog's head, as a newspaper's: a kicker, the title, and on the right (usually the date: fmtDate), then a rule.
// (HTML: the caller escapes what needs it)
export const masthead = (kicker, title, right) => `<div class="masthead"><span>${kicker}</span><h1>${title}</h1><span>${right}</span></div><div class="rule"></div>`;
export const hex = color => `#${color.toString(16).padStart(6, '0')}`;
// a company's colour: yours is gold
export const companyColor = (game, owner) => (owner === YOU ? '#c9a24a' : hex(rivalOf(game, owner).color));
let CURRENCY = '$';
export const setCurrency = value => { CURRENCY = value; };
export const currency = () => CURRENCY;
export const money = amount => formatMoney(amount, CURRENCY);
// a count in full: 100,000; and shares as a part of all a railroad's: 25%
export const inFull = count => spoken().number(count);
export const partOf = (stock, shares) => `${Math.round((100 * shares) / stock.shares)}%`;
// lists of stations and towns are alphabetical (routes keep their own order), a Dutch "'s-" left out: 's-Gravenhage
// under G
const sortKey = name => name.replace(/^['’]s-/, '');
export const byName = (a, b) => sortKey(a.name).localeCompare(sortKey(b.name));
export { esc };

// Fills a dialog opened with openModal: a leading header or masthead (and the rule under it) goes into
// the fixed head beside the ×; the rest into the body, which scrolls.
export function fillSheet(body, html) {
  const { head, top, kids, content } = sheetParts(body, html);
  if (head && top.length) head.replaceChildren(...top);
  body.replaceChildren(content);
  body.shown = { top: top.map(node => node.outerHTML).join(''), kids: kids.map(node => node.outerHTML) };
}
// The same, redrawing only what changed (each of the body's elements, and the head); a note shown under it stays.
// Returns the elements put in.
export function patchSheet(body, html) {
  const { head, top, kids } = sheetParts(body, html), was = body.shown;
  const now = [...body.children].filter(node => !node.matches('.dialog-note'));
  if (!was || was.kids.length !== kids.length || now.length !== kids.length) {
    const note = body.querySelector(':scope > .dialog-note');
    fillSheet(body, html);
    if (note) body.append(note);
    return kids;
  }
  const topHTML = top.map(node => node.outerHTML).join('');
  if (head && top.length && topHTML !== was.top) head.replaceChildren(...top);
  const put = [], shown = kids.map(node => node.outerHTML);
  kids.forEach((node, i) => { if (shown[i] !== was.kids[i]) { now[i].replaceWith(node); put.push(node); } });
  body.shown = { top: topHTML, kids: shown };
  return put;
}
// a dialog's html: what goes in its head (the masthead or header, and the rule under it), and the rest
function sheetParts(body, html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const head = body.parentElement.querySelector(':scope > .sheet-head > .head-content');
  const first = template.content.firstElementChild, top = [];
  if (head && first?.matches('header, .masthead')) {
    top.push(first);
    if (first.nextElementSibling?.matches('.rule')) top.push(first.nextElementSibling);
    top.forEach(node => node.remove());
  }
  return { head, top, kids: [...template.content.children], content: template.content };
}

// An action's outcome inside the dialog where it was taken: a line pinned to the bottom of the dialog's
// scrolling body, so it is seen however far the dialog is scrolled; green (ok) or red (warn), with the reason.
// Replaces any earlier one. (A toast would be drawn behind the dialog's backdrop.)
export function dialogNote(text, kind = 'ok') {
  const body = document.querySelector('#modal:not([hidden]) .sheet-body');
  if (!body) return false;
  body.querySelector('.dialog-note')?.remove();
  const paragraph = document.createElement('p');
  paragraph.className = `dialog-note ${kind}`;
  paragraph.setAttribute('role', 'status');
  paragraph.textContent = text;
  body.append(paragraph);
  return true;
}

// A rival railroad's name, as a link to its main station (the one that earned it most): the click is handled for
// the whole page (page-clicks.js). Plain text for your own railroad, and for one without stations.
export const companyLink = (game, owner, name) => (owner !== YOU && mainStation(game, owner) ? `<a class="place co-link" data-company="${owner}">${esc(name)}</a>` : esc(name));

// cargo chips (Passengers 5.3, or just the name)
export const chips = (obj, unit = '') => Object.entries(obj).map(([kind, value]) =>
  `<span class="chip" style="--c:${hex(CARGO[kind].color)}">${CARGO[kind].name}${value != null ? ` <b>${value}${unit}</b>` : ''}</span>`).join('') || `<span class="muted">${sayHTML('common.nothing')}</span>`;
// a priority shipment, in the view of a station or a train
export const priorityNote = (title, text) => `<div class="priority-note"><b>${sayHTML(title)}</b><span>${text}</span></div>`;
// Where the player was looking and at what speed, kept with the game for when a save is loaded.
export function rememberView(game, scene, uiState) {
  const view = scene.viewport();
  game.view = { cx: view.x + view.w / 2, cy: view.y + view.h / 2, z: scene.view.z, speed: uiState.speedIdx };
}
// what comes in a month, by cargo, each to one decimal
export const rates = supply => Object.fromEntries(Object.entries(supply).map(([kind, rate]) => [kind, spoken().decimal(Math.round(rate * 10) / 10)]));
