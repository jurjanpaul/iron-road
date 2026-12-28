// The Finances dialog: its two tabs, the company's books and the stock market, and the views reached from them. Each view
// is in a file of its own: { help: its place in the Help, html(), click(on), change(field) }, where on(selector) gives the
// data of the button clicked, if it is that one.
import { currency, fillSheet, patchSheet, dialogNote } from './common.js';
import { companyBooks } from './company-books.js';
import { stockMarket } from './stock-market.js';
import { wireShareChart } from '../sharechart.js';
import { sayHTML } from '../lang/index.js';

export function openFinances({ game, openModal, renderLedger }, tab = 'company') {
  const sheet = openModal('', 'paper finance');
  const tabButton = (id, name) => `<button class="${tab === id ? 'on' : ''}" data-tab="${id}">${sayHTML(name)}</button>`;
  const tabs = () => `<div class="tabs">${tabButton('company', 'finances.company')}${tabButton('stocks', 'finances.stockMarket')}</div>`;
  // the chart is drawn at the room the dialog gives it
  const chartWidth = () => { const style = getComputedStyle(sheet); return sheet.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight); };

  // the view shown: drawn afresh after the player's every action, and kept up to date as the game goes on (sheet.live:
  // only what changed is redrawn, so a chart being read is left alone)
  let view = null;
  const redraw = () => { fillSheet(sheet, view.html()); wireShareChart(sheet, currency()); };
  const show = next => { view = next; redraw(); };
  const back = () => show(tab === 'stocks' ? stockMarket(dialog) : companyBooks(dialog));
  // something was done: back to the tab, with the reason if it could not be
  const done = (result = { ok: true }) => { back(); renderLedger(); if (!result.ok) dialogNote(result.error, 'warn'); };
  const dialog = { game, tabs, chartWidth, show, redraw, back, done, renderLedger };

  let lastLive = 0;
  sheet.live = () => {
    const now = performance.now(), focus = document.activeElement;
    if (now - lastLive < 400 || (sheet.contains(focus) && focus.matches('select, input'))) return;
    lastLive = now;
    if (patchSheet(sheet, view.html()).some(node => node.matches('.share-chart') || node.querySelector('.share-chart'))) wireShareChart(sheet, currency());
  };
  sheet.helpTopic = () => view.help;
  sheet.addEventListener('change', event => view.change?.(event.target));
  sheet.onclick = event => {
    const on = selector => event.target.closest(selector)?.dataset, tabClicked = on('[data-tab]');
    if (tabClicked) { tab = tabClicked.tab; back(); } else view.click(on);
  };
  back();
}
