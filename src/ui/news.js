// The news as it comes (process): the gazette, annual reports, the ticker and the news archive; a new engine's
// advertisement. With a dialog open, urgent news (n.urgent: a rate war you are in, a takeover threat, a priority
// shipment) comes at once as the Stop press slip over it, the game waiting (st.pressPause): Show me closes the dialog
// and goes there (n.show), Later lets the game run on. Other news is held (st.held) until the dialog closes
// (flushHeld): then one page, "While you were busy", or the one item as ever.
import { $, esc, money } from './common.js';
import { MONTHS, openStations } from '../game.js';
import { MOODS } from '../board.js';
import { YOU } from '../world.js';
import { locoArt } from '../render/locoart.js';

const LOCO_SVG = `<svg class="engraving" viewBox="0 0 220 90"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
<path d="M18 62h150M40 62V40h60V30h-8v-6h26v6h-8v10h28l14 10v12M150 40h22v22M58 40V26h-6v-6h14v6h-6v14"/>
<path d="M170 62l20 12h-34"/><circle cx="60" cy="68" r="10"/><circle cx="92" cy="68" r="10"/><circle cx="128" cy="72" r="6"/><circle cx="146" cy="72" r="6"/>
<path d="M60 68h32M44 30c-10-12 4-22 18-18 6-10 24-6 24 4 14-2 18 12 6 16"/></g></svg>`;

export function createNews({ game, openModal, closeModal, toast, linkPlaces }, { st, scene, focusPlace, openFinances, openError, onOver, signal }) {
  // a headline, its places links (a town growing: the town, not its station)
  const headline = n => linkPlaces(n.headline, { preferCity: n.kind === 'growth' });
  // a line in a list of news (the back issues; While you were busy, `brief`: no body). An annual report's opens the
  // year's report, something gone wrong's what to do, a new engine's unfolds into its advertisement.
  const newsLine = (n, { brief = false } = {}) => reportLine(n) ?? errorLine(n) ?? adLine(n)
    ?? `<div class="news-item"><time>${esc(n.date)}</time><b>${headline(n)}</b>${n.body && !brief ? `<p>${linkPlaces(n.body)}</p>` : ''}</div>`;
  const reportLine = n => (n.kind === 'report' && game.reports.some(r => r.year === n.year)
    ? `<button class="news-item report-link" data-report="${n.year}"><time>${esc(n.date)}</time><b>${esc(n.headline)}</b><p>Open the full report →</p></button>` : null);
  // something gone wrong (errors.js)
  const errorLine = n => (n.kind === 'error' ? `<button class="news-item report-link" data-error-news="${n.id}"><time>${esc(n.date)}</time><b>${esc(n.headline)}</b><p>What to do →</p></button>` : null);
  $('#modal').addEventListener('click', e => {
    const err = e.target.closest('.news-log [data-error-news]'), rep = e.target.closest('.news-log [data-report]');
    const n = err && game.news.find(x => String(x.id) === err.dataset.errorNews), r = rep && game.reports.find(x => String(x.year) === rep.dataset.report);
    if (n) openError(n);
    if (r) annualReport(r, { back: openNewsLog });
  }, { signal });

  // the news archive: every headline so far, newest first, by year
  function openNewsLog() {
    const byYear = new Map();
    for (const n of [...game.news].reverse()) {
      const y = n.date.split(' ').at(-1);
      if (!byYear.has(y)) byYear.set(y, []);
      byYear.get(y).push(n);
    }
    const items = [...byYear].map(([y, list]) => `<h3 class="year">${esc(y)}</h3>${list.map(n => newsLine(n)).join('')}`).join('');
    openModal(`<div class="masthead"><span>Back issues</span><h1>${esc(game.scenario.gazette)}</h1><span>${MONTHS[game.date.month]} ${game.date.year}</span></div><div class="rule"></div>
      <div class="news-log">${items || '<p class="save-empty">No news yet.</p>'}</div>
      <button class="btn ghost" data-close>Close</button>`, 'paper', { help: 'news' });
  }

  const masthead = date => `<div class="masthead"><span>Est. ${game.startYear ?? 1830}</span><h1>${esc(game.scenario.gazette)}</h1><span>${esc(date)}</span></div><div class="rule"></div>`;
  // a news item. Urgent (showMe given): the game waits while it is open, and Show me goes there
  function gazette(item, { showMe } = {}) {
    openModal(`${masthead(item.date)}${LOCO_SVG}<h2 class="headline">${headline(item)}</h2><p class="dek">${linkPlaces(item.body)}</p>
      ${showMe ? '<button class="btn brass" data-show-me>Show me</button> ' : ''}<button class="btn ghost" data-close>Close</button>`, 'paper', { help: 'news', pause: !!showMe });
    if (showMe) $('#modal [data-show-me]').onclick = showMe;
  }
  // the news that came while a dialog was open: one page
  function recap(items) {
    openModal(`<div class="recap">${masthead(items.at(-1).date)}<h2 class="headline">While you were busy</h2>
      <div class="news-log">${items.map(n => newsLine(n, { brief: true })).join('')}</div>
      <button class="btn ghost" data-close>Close</button></div>`, 'paper', { help: 'news' });
  }
  // a new engine on the market: an advertisement of the day
  const adLoco = item => (item.kind === 'engine' && game.scenario.locos.find(x => x.id === item.loco)) || null;
  const adHtml = l => `<div class="advert"><div class="ad-kicker">Advertisement</div><div class="ad-maker">Now to be had: a locomotive of the newest pattern</div>
      <div class="ad-name">The ${esc(l.name)}</div><div class="ad-pic">${locoArt(l, { rail: true })}</div>
      <div class="ad-figs">${esc(l.wheels)} · ${l.mph} miles an hour · draws ${l.power} carriages at speed</div>
      <div class="ad-price">${money(l.price)}</div><div class="ad-where">At any engine shop of your railroad.</div></div>`;
  // a new engine's line in a list of news (While you were busy, the back issues): it unfolds into its advertisement
  const adLine = n => {
    const l = adLoco(n);
    return l ? `<details class="news-ad"><summary class="news-item"><time>${esc(n.date)}</time><b>${esc(n.headline)}</b><p>See the advertisement</p></summary>${adHtml(l)}</details>` : null;
  };
  function advert(item) {
    const l = adLoco(item);
    if (!l) return gazette(item);
    openModal(`${adHtml(l)}<button class="btn ghost" data-close>Close</button>`, 'paper', { help: 'news' });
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
    item.innerHTML = `<small>${esc(n.date)}</small> ${headline(n)}`;
    if (n.kind === 'error') { item.setAttribute('role', 'button'); item.onclick = () => openError(n); } // (it stays longer)
    el.prepend(item);
    while (el.children.length > 4) el.lastChild.remove();
    setTimeout(() => { item.classList.add('gone'); setTimeout(() => item.remove(), 600); }, n.kind === 'error' ? 30000 : 5000);
  }

  // the Stop press slip (over a dialog)
  const press = document.createElement('div');
  press.id = 'stop-press'; press.hidden = true; press.setAttribute('role', 'alert');
  document.body.append(press);
  const answered = () => { press.hidden = true; st.pressPause = false; };
  function stopPress(n) {
    st.pressPause = true;
    press.innerHTML = `<div class="kicker"><span>Stop press</span><span>game paused</span></div><h3>${esc(n.headline)}</h3>${n.body ? `<p>${esc(n.body)}</p>` : ''}
      <div class="row"><button class="btn brass" data-show-me>Show me</button><button class="btn ghost" data-later>Later</button></div>`;
    press.hidden = false;
    press.querySelector('[data-later]').onclick = answered;
    press.querySelector('[data-show-me]').onclick = () => {
      answered();
      st.held = []; // (gone to look: what was held stays in the archive)
      if (st.modalOpen) closeModal({ quiet: true });
      go(n.show);
    };
  }
  // Show me: where urgent news points
  function go(show) {
    if (show?.station != null) focusPlace(`s:${show.station}`);
    else if (show?.stocks) { if (st.modalOpen) closeModal({ quiet: true }); openFinances('stocks'); }
  }

  // news unseen so far, as it comes (each frame)
  function process() {
    while (st.seenNews < game.news.length && !st.pressPause) {
      const n = game.news[st.seenNews++];
      addTicker(n);
      if (['rival', 'ratewar', 'takeover'].includes(n.kind)) { scene.redrawTrack(); scene.redrawStations(); st.dirty = true; }
      if (n.kind === 'over' || !st.modalOpen) show(n);
      else if (n.urgent) return stopPress(n);
      else st.held.push(n);
    }
  }
  // what closing a dialog brings: the news held meanwhile (an annual report after the rest, on a page of its own)
  function flushHeld() {
    if (!st.held.length) return;
    const reports = st.held.filter(n => n.kind === 'report'), rest = st.held.filter(n => n.kind !== 'report');
    st.held = reports;
    if (rest.length > 1) recap(rest);
    else if (rest.length) show(rest[0]);
    else { st.held = []; show(reports[0]); }
  }
  // one item: a front page (urgent: the game waiting, with Show me), an advertisement, the annual report, or a short
  // message at the top
  const FRONT_PAGE = new Set(['first', 'rival', 'ratewar', 'takeover', 'economy', 'board', 'bankruptcy', 'threat', 'priority', 'split']);
  function show(n) {
    if (n.kind === 'over') { answered(); onOver(n); }
    else if (n.urgent) gazette(n, { showMe: () => go(n.show) });
    else if (n.kind === 'engine') advert(n);
    else if (n.kind === 'report') annualReport(game.reports.at(-1));
    else if (FRONT_PAGE.has(n.kind) || n.front) gazette(n);
    else if (n.kind === 'growth') toast(n.headline);
    else if (n.kind === 'priority-end') toast(n.headline, 'warn');
    else if (n.kind === 'warning') toast(n.headline, 'warn');
  }

  return { process, flushHeld, openNewsLog };
}
