// The news as it comes (process): the gazette, annual reports, the ticker and the news archive; a new engine's
// advertisement. With a dialog open, urgent news (item.urgent: a rate war you are in, a takeover threat, a priority
// shipment) comes at once as the Stop press slip over it, the game waiting (uiState.pressPause): Show me closes the dialog
// and goes there (item.show), Later lets the game run on. Other news is held (uiState.held) until the dialog closes
// (flushHeld): then one page, "While you were busy", or the one item as ever.
import { $, esc, money, masthead } from './common.js';
import { fmtDate, openStations } from '../game.js';
import { MOODS } from '../board.js';
import { YOU } from '../world.js';
import { locoArt } from '../render/locoart.js';
import { sayDate } from '../lang/index.js';

const LOCO_SVG = `<svg class="engraving" viewBox="0 0 220 90"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
<path d="M18 62h150M40 62V40h60V30h-8v-6h26v6h-8v10h28l14 10v12M150 40h22v22M58 40V26h-6v-6h14v6h-6v14"/>
<path d="M170 62l20 12h-34"/><circle cx="60" cy="68" r="10"/><circle cx="92" cy="68" r="10"/><circle cx="128" cy="72" r="6"/><circle cx="146" cy="72" r="6"/>
<path d="M60 68h32M44 30c-10-12 4-22 18-18 6-10 24-6 24 4 14-2 18 12 6 16"/></g></svg>`;

export function createNews({ game, openModal, closeModal, toast, linkPlaces }, { st: uiState, scene, focusPlace, openFinances, openError, onOver, signal }) {
  // a headline, its places links (a town growing: the town, not its station)
  const headline = item => linkPlaces(item.headline, { preferCity: item.kind === 'growth' });
  // a line in a list of news (the back issues; While you were busy, `brief`: no body). An annual report's opens the
  // year's report, something gone wrong's what to do, a new engine's unfolds into its advertisement.
  const newsLine = (item, { brief = false } = {}) => reportLine(item) ?? errorLine(item) ?? adLine(item)
    ?? `<div class="news-item"><time>${esc(sayDate(item.date))}</time><b>${headline(item)}</b>${item.body && !brief ? `<p>${linkPlaces(item.body)}</p>` : ''}</div>`;
  const reportLine = item => (item.kind === 'report' && game.reports.some(report => report.year === item.year)
    ? `<button class="news-item report-link" data-report="${item.year}"><time>${esc(sayDate(item.date))}</time><b>${esc(item.headline)}</b><p>Open the full report →</p></button>` : null);
  // something gone wrong (errors.js)
  const errorLine = item => (item.kind === 'error' ? `<button class="news-item report-link" data-error-news="${item.id}"><time>${esc(sayDate(item.date))}</time><b>${esc(item.headline)}</b><p>What to do →</p></button>` : null);
  $('#modal').addEventListener('click', event => {
    const errEl = event.target.closest('.news-log [data-error-news]'), repEl = event.target.closest('.news-log [data-report]');
    const item = errEl && game.news.find(candidate => String(candidate.id) === errEl.dataset.errorNews), report = repEl && game.reports.find(candidate => String(candidate.year) === repEl.dataset.report);
    if (item) openError(item);
    if (report) annualReport(report, { back: openNewsLog });
  }, { signal });

  // the news archive: every headline so far, newest first, by year
  function openNewsLog() {
    const byYear = new Map();
    for (const item of [...game.news].reverse()) {
      const { year } = item.date;
      if (!byYear.has(year)) byYear.set(year, []);
      byYear.get(year).push(item);
    }
    const items = [...byYear].map(([year, list]) => `<h3 class="year">${esc(year)}</h3>${list.map(item => newsLine(item)).join('')}`).join('');
    openModal(`${masthead('Back issues', esc(game.scenario.gazette), fmtDate(game))}
      <div class="news-log">${items || '<p class="save-empty">No news yet.</p>'}</div>
      <button class="btn ghost" data-close>Close</button>`, 'paper', { help: 'news' });
  }

  const gazetteHead = date => masthead(`Est. ${game.startYear ?? 1830}`, esc(game.scenario.gazette), esc(date));
  // a news item. Urgent (showMe given): the game waits while it is open, and Show me goes there
  function gazette(item, { showMe } = {}) {
    openModal(`${gazetteHead(sayDate(item.date))}${LOCO_SVG}<h2 class="headline">${headline(item)}</h2><p class="dek">${linkPlaces(item.body)}</p>
      ${showMe ? '<button class="btn brass" data-show-me>Show me</button> ' : ''}<button class="btn ghost" data-close>Close</button>`, 'paper', { help: 'news', pause: !!showMe });
    if (showMe) $('#modal [data-show-me]').onclick = showMe;
  }
  // the news that came while a dialog was open: one page
  function recap(items) {
    openModal(`<div class="recap">${gazetteHead(sayDate(items.at(-1).date))}<h2 class="headline">While you were busy</h2>
      <div class="news-log">${items.map(item => newsLine(item, { brief: true })).join('')}</div>
      <button class="btn ghost" data-close>Close</button></div>`, 'paper', { help: 'news' });
  }
  // a new engine on the market: an advertisement of the day
  const adLoco = item => (item.kind === 'engine' && game.scenario.locos.find(loco => loco.id === item.loco)) || null;
  const adHtml = loco => `<div class="advert"><div class="ad-kicker">Advertisement</div><div class="ad-maker">Now to be had: a locomotive of the newest pattern</div>
      <div class="ad-name">The ${esc(loco.name)}</div><div class="ad-pic">${locoArt(loco, { rail: true })}</div>
      <div class="ad-figs">${esc(loco.wheels)} · ${loco.mph} miles an hour · draws ${loco.power} carriages at speed</div>
      <div class="ad-price">${money(loco.price)}</div><div class="ad-where">At any engine shop of your railroad.</div></div>`;
  // a new engine's line in a list of news (While you were busy, the back issues): it unfolds into its advertisement
  const adLine = item => {
    const loco = adLoco(item);
    return loco ? `<details class="news-ad"><summary class="news-item"><time>${esc(sayDate(item.date))}</time><b>${esc(item.headline)}</b><p>See the advertisement</p></summary>${adHtml(loco)}</details>` : null;
  };
  function advert(item) {
    const loco = adLoco(item);
    if (!loco) return gazette(item);
    openModal(`${adHtml(loco)}<button class="btn ghost" data-close>Close</button>`, 'paper', { help: 'news' });
  }

  function annualReport(report, { back } = {}) {
    const row = (label, value, cls = '') => `<tr class="${cls}"><td>${label}</td><td>${money(value)}</td></tr>`;
    openModal(`${masthead('Board of Directors', `Annual Report ${report.year}`, `${esc(openStations(game).find(station => station.owner === YOU)?.name ?? '')} &amp; Western`)}
      <table class="report">${[
        row('Freight &amp; passenger revenue', report.revenue), ...(report.other ? [row('Priority shipments', report.other)] : []), row('Train maintenance', -report.trainMaint), row('Track maintenance', -report.trackMaint),
        row('Station maintenance', -report.stationMaint), row('Bond interest', -report.interest), row('Operating profit', report.net, 'total'),
      ].join('')}
      <tr class="gap"><td colspan="2">Capital invested</td></tr>${row('Track', report.track)}${row('Stations', report.stations)}${row('Rolling stock', report.trains)}</table>
      <p class="dek">Cash on hand ${money(report.cash)} · bonds outstanding ${money(report.bonds)}${report.mood != null ? ` · stockholders ${MOODS[report.mood].toLowerCase()}` : ''}</p>
      ${back ? '<button class="btn ghost" data-back-news>Back to the archive</button> ' : ''}<button class="btn ghost" data-close>Close</button>`, 'paper', { help: 'money/annual-report' });
    if (back) $('#modal [data-back-news]').onclick = back;
  }

  function addTicker(item) {
    const el = $('#ticker');
    const tick = document.createElement('div');
    tick.className = `tick ${item.kind}`;
    tick.innerHTML = `<small>${esc(sayDate(item.date))}</small> ${headline(item)}`;
    if (item.kind === 'error') { tick.setAttribute('role', 'button'); tick.onclick = () => openError(item); } // (it stays longer)
    el.prepend(tick);
    while (el.children.length > 4) el.lastChild.remove();
    setTimeout(() => { tick.classList.add('gone'); setTimeout(() => tick.remove(), 600); }, item.kind === 'error' ? 30000 : 5000);
  }

  // the Stop press slip (over a dialog)
  const press = document.createElement('div');
  press.id = 'stop-press'; press.hidden = true; press.setAttribute('role', 'alert');
  document.body.append(press);
  const answered = () => { press.hidden = true; uiState.pressPause = false; };
  function stopPress(item) {
    uiState.pressPause = true;
    press.innerHTML = `<div class="kicker"><span>Stop press</span><span>game paused</span></div><h3>${esc(item.headline)}</h3>${item.body ? `<p>${esc(item.body)}</p>` : ''}
      <div class="row"><button class="btn brass" data-show-me>Show me</button><button class="btn ghost" data-later>Later</button></div>`;
    press.hidden = false;
    press.querySelector('[data-later]').onclick = answered;
    press.querySelector('[data-show-me]').onclick = () => {
      answered();
      uiState.held = []; // (gone to look: what was held stays in the archive)
      if (uiState.modalOpen) closeModal({ quiet: true });
      go(item.show);
    };
  }
  // Show me: where urgent news points
  function go(show) {
    if (show?.station != null) focusPlace(`s:${show.station}`);
    else if (show?.stocks) { if (uiState.modalOpen) closeModal({ quiet: true }); openFinances('stocks'); }
  }

  // news unseen so far, as it comes (each frame)
  function process() {
    while (uiState.seenNews < game.news.length && !uiState.pressPause) {
      const item = game.news[uiState.seenNews++];
      addTicker(item);
      if (['rival', 'ratewar', 'takeover'].includes(item.kind)) { scene.redrawTrack(); scene.redrawStations(); uiState.dirty = true; }
      if (item.kind === 'over' || !uiState.modalOpen) show(item);
      else if (item.urgent) return stopPress(item);
      else uiState.held.push(item);
    }
  }
  // what closing a dialog brings: the news held meanwhile (an annual report after the rest, on a page of its own)
  function flushHeld() {
    if (!uiState.held.length) return;
    const reports = uiState.held.filter(item => item.kind === 'report'), rest = uiState.held.filter(item => item.kind !== 'report');
    uiState.held = reports;
    if (rest.length > 1) recap(rest);
    else if (rest.length) show(rest[0]);
    else { uiState.held = []; show(reports[0]); }
  }
  // one item: a front page (urgent: the game waiting, with Show me), an advertisement, the annual report, or a short
  // message as a toast
  const FRONT_PAGE = new Set(['first', 'rival', 'ratewar', 'takeover', 'economy', 'board', 'bankruptcy', 'threat', 'priority', 'split']);
  function show(item) {
    if (item.kind === 'over') { answered(); onOver(item); }
    else if (item.urgent) gazette(item, { showMe: () => go(item.show) });
    else if (item.kind === 'engine') advert(item);
    else if (item.kind === 'report') annualReport(game.reports.at(-1));
    else if (FRONT_PAGE.has(item.kind) || item.front) gazette(item);
    else if (item.kind === 'growth') toast(item.headline);
    else if (item.kind === 'priority-end') toast(item.headline, 'warn');
    else if (item.kind === 'warning') toast(item.headline, 'warn');
  }

  return { process, flushHeld, openNewsLog };
}
