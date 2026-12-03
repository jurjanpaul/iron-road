// The gazette, annual reports, the ticker and the news archive.
import { $, esc, money } from './common.js';
import { MONTHS, openStations } from '../game.js';
import { MOODS } from '../board.js';
import { YOU } from '../world.js';

const LOCO_SVG = `<svg class="engraving" viewBox="0 0 220 90"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
<path d="M18 62h150M40 62V40h60V30h-8v-6h26v6h-8v10h28l14 10v12M150 40h22v22M58 40V26h-6v-6h14v6h-6v14"/>
<path d="M170 62l20 12h-34"/><circle cx="60" cy="68" r="10"/><circle cx="92" cy="68" r="10"/><circle cx="128" cy="72" r="6"/><circle cx="146" cy="72" r="6"/>
<path d="M60 68h32M44 30c-10-12 4-22 18-18 6-10 24-6 24 4 14-2 18 12 6 16"/></g></svg>`;

export function createNews({ game, openModal, linkPlaces }) {
  // the news archive: every headline so far, newest first, by year
  function openNewsLog() {
    const byYear = new Map();
    for (const n of [...game.news].reverse()) {
      const y = n.date.split(' ').at(-1);
      if (!byYear.has(y)) byYear.set(y, []);
      byYear.get(y).push(n);
    }
    // an annual report opens that year's full report
    const reportYear = n => (n.kind === 'report' ? n.headline.match(/\d{4}/)?.[0] : null);
    const item = n => {
      const y = reportYear(n), has = y && game.reports.some(r => String(r.year) === y);
      return has ? `<button class="news-item report-link" data-report="${y}"><time>${esc(n.date)}</time><b>${esc(n.headline)}</b><p>Open the full report →</p></button>`
        : `<div class="news-item"><time>${esc(n.date)}</time><b>${linkPlaces(n.headline, { preferCity: n.kind === 'growth' })}</b>${n.body ? `<p>${linkPlaces(n.body)}</p>` : ''}</div>`;
    };
    const items = [...byYear].map(([y, list]) => `<h3 class="year">${esc(y)}</h3>${list.map(item).join('')}`).join('');
    openModal(`<div class="masthead"><span>Back issues</span><h1>${esc(game.scenario.gazette)}</h1><span>${MONTHS[game.date.month]} ${game.date.year}</span></div><div class="rule"></div>
      <div class="news-log">${items || '<p class="save-empty">No news yet.</p>'}</div>
      <button class="btn ghost" data-close>Close</button>`, 'paper', { help: 'news' });
  }

  function gazette(item) {
    openModal(`<div class="masthead"><span>Est. ${game.startYear ?? 1830}</span><h1>${esc(game.scenario.gazette)}</h1><span>${esc(item.date)}</span></div>
      <div class="rule"></div>${LOCO_SVG}<h2 class="headline">${linkPlaces(item.headline, { preferCity: item.kind === 'growth' })}</h2><p class="dek">${linkPlaces(item.body)}</p>
      <button class="btn ghost" data-close>Close</button>`, 'paper', { help: 'news' });
  }

  function annualReport(r, { back } = {}) {
    const row = (k, v, cls = '') => `<tr class="${cls}"><td>${k}</td><td>${money(v)}</td></tr>`;
    openModal(`<div class="masthead"><span>Board of Directors</span><h1>Annual Report ${r.year}</h1><span>${esc(openStations(game).find(s => s.owner === YOU)?.name ?? '')} &amp; Western</span></div><div class="rule"></div>
      <table class="report">${[
        row('Freight &amp; passenger revenue', r.revenue), ...(r.other ? [row('Priority shipments', r.other)] : []), row('Train maintenance', -r.trainMaint), row('Track maintenance', -r.trackMaint),
        row('Station maintenance', -r.stationMaint), row('Bond interest', -r.interest), row('Operating profit', r.net, 'total'),
      ].join('')}
      <tr class="gap"><td colspan="2">Capital invested</td></tr>${row('Track', r.track)}${row('Stations', r.stations)}${row('Rolling stock', r.trains)}</table>
      <p class="dek">Cash on hand ${money(r.cash)} · bonds outstanding ${money(r.bonds)}${r.mood != null ? ` · stockholders ${MOODS[r.mood].toLowerCase()}` : ''}</p>
      ${back ? '<button class="btn ghost" data-back-news>Back to the archive</button> ' : ''}<button class="btn ghost" data-close>Close</button>`, 'paper', { help: 'money/annual-report' });
    if (back) $('#modal [data-back-news]').onclick = back;
  }

  function addTicker(n) {
    const el = $('#ticker');
    const item = document.createElement('div');
    item.className = `tick ${n.kind}`;
    item.innerHTML = `<small>${esc(n.date)}</small> ${linkPlaces(n.headline, { preferCity: n.kind === 'growth' })}`;
    el.prepend(item);
    while (el.children.length > 4) el.lastChild.remove();
    setTimeout(() => { item.classList.add('gone'); setTimeout(() => item.remove(), 600); }, 5000);
  }

  return { openNewsLog, gazette, annualReport, addTicker };
}
