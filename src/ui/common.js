// Small helpers shared by the panel and its dialogs.
import { mainStation, rivalOf } from '../game.js';
import { esc, formatMoney } from '../format.js';
import { CARGO } from '../economy.js';
import { YOU } from '../world.js';
export const $ = (sel, root = document) => root.querySelector(sel);
// a dialog's head, as a newspaper's: a kicker, the title, and on the right (usually the date: fmtDate), then a rule.
// (HTML: the caller escapes what needs it)
export const masthead = (kicker, title, right) => `<div class="masthead"><span>${kicker}</span><h1>${title}</h1><span>${right}</span></div><div class="rule"></div>`;
export const hex = c => `#${c.toString(16).padStart(6, '0')}`;
// a company's colour: yours is gold
export const companyColor = (g, owner) => (owner === YOU ? '#c9a24a' : hex(rivalOf(g, owner).color));
let CURRENCY = '$';
export const setCurrency = c => { CURRENCY = c; };
export const currency = () => CURRENCY;
export const money = n => formatMoney(n, CURRENCY);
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
  body.shown = { top: top.map(n => n.outerHTML).join(''), kids: kids.map(n => n.outerHTML) };
}
// The same, redrawing only what changed (each of the body's elements, and the head); a note shown under it stays.
// Returns the elements put in.
export function patchSheet(body, html) {
  const { head, top, kids } = sheetParts(body, html), was = body.shown;
  const now = [...body.children].filter(n => !n.matches('.dialog-note'));
  if (!was || was.kids.length !== kids.length || now.length !== kids.length) {
    const note = body.querySelector(':scope > .dialog-note');
    fillSheet(body, html);
    if (note) body.append(note);
    return kids;
  }
  const topHTML = top.map(n => n.outerHTML).join('');
  if (head && top.length && topHTML !== was.top) head.replaceChildren(...top);
  const put = [], shown = kids.map(n => n.outerHTML);
  kids.forEach((n, i) => { if (shown[i] !== was.kids[i]) { now[i].replaceWith(n); put.push(n); } });
  body.shown = { top: topHTML, kids: shown };
  return put;
}
// a dialog's html: what goes in its head (the masthead or header, and the rule under it), and the rest
function sheetParts(body, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  const head = body.parentElement.querySelector(':scope > .sheet-head > .head-content');
  const first = t.content.firstElementChild, top = [];
  if (head && first?.matches('header, .masthead')) {
    top.push(first);
    if (first.nextElementSibling?.matches('.rule')) top.push(first.nextElementSibling);
    top.forEach(n => n.remove());
  }
  return { head, top, kids: [...t.content.children], content: t.content };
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
export const companyLink = (g, owner, name) => (owner !== YOU && mainStation(g, owner) ? `<a class="place co-link" data-company="${owner}">${esc(name)}</a>` : esc(name));

// cargo chips (Passengers 5.3, or just the name), and a rate to one decimal
export const chips = (obj, unit = '') => Object.entries(obj).map(([k, v]) =>
  `<span class="chip" style="--c:${hex(CARGO[k].color)}">${CARGO[k].name}${v != null ? ` <b>${v}${unit}</b>` : ''}</span>`).join('') || '<span class="muted">nothing</span>';
// Where the player was looking and at what speed, kept with the game for when a save is loaded.
export function rememberView(game, scene, st) {
  const v = scene.viewport();
  game.view = { cx: v.x + v.w / 2, cy: v.y + v.h / 2, z: scene.view.z, speed: st.speedIdx };
}
export const fmtRate = v => (Math.round(v * 10) / 10).toFixed(1);
