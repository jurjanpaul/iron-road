// The pages of the newspaper: a front page, an advertisement for a new engine, the annual report, While you were busy (the
// news that came while a dialog was open), and the back issues. When each appears: news.js.
import { $, esc, money, masthead } from './common.js';
import { fmtDate } from '../game.js';
import { locoArt } from '../render/locoart.js';
import { wheelsOf } from '../titles.js';
import { sayHTML, sayDate } from '../lang/index.js';

const LOCO_SVG = `<svg class="engraving" viewBox="0 0 220 90"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
<path d="M18 62h150M40 62V40h60V30h-8v-6h26v6h-8v10h28l14 10v12M150 40h22v22M58 40V26h-6v-6h14v6h-6v14"/>
<path d="M170 62l20 12h-34"/><circle cx="60" cy="68" r="10"/><circle cx="92" cy="68" r="10"/><circle cx="128" cy="72" r="6"/><circle cx="146" cy="72" r="6"/>
<path d="M60 68h32M44 30c-10-12 4-22 18-18 6-10 24-6 24 4 14-2 18 12 6 16"/></g></svg>`;

export function createGazette({ game, openModal, linkPlaces }, { openError, signal }) {
  // a headline, its places links (a town growing: the town, not its station)
  const headline = item => linkPlaces(item.headline, { preferCity: item.kind === 'growth' });
  // a line in a list of news (the back issues; While you were busy, `brief`: no body). An annual report's opens the
  // year's report, something gone wrong's what to do, a new engine's unfolds into its advertisement.
  const newsLine = (item, { brief = false } = {}) => reportLine(item) ?? errorLine(item) ?? adLine(item)
    ?? `<div class="news-item"><time>${esc(sayDate(item.date))}</time><b>${headline(item)}</b>${item.body && !brief ? `<p>${linkPlaces(item.body)}</p>` : ''}</div>`;
  const reportLine = item => (item.kind === 'report' && game.reports.some(report => report.year === item.year)
    ? `<button class="news-item report-link" data-report="${item.year}"><time>${esc(sayDate(item.date))}</time><b>${esc(item.headline)}</b><p>${sayHTML('gazette.openReport')}</p></button>` : null);
  // something gone wrong (errors.js)
  const errorLine = item => (item.kind === 'error' ? `<button class="news-item report-link" data-error-news="${item.id}"><time>${esc(sayDate(item.date))}</time><b>${esc(item.headline)}</b><p>${sayHTML('gazette.whatToDo')}</p></button>` : null);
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
    openModal(`${masthead(sayHTML('gazette.backIssues'), esc(game.scenario.gazette), fmtDate(game))}
      <div class="news-log">${items || `<p class="save-empty">${sayHTML('gazette.none')}</p>`}</div>
      <button class="btn ghost" data-close>${sayHTML('common.close')}</button>`, 'paper', { help: 'news' });
  }

  const gazetteHead = date => masthead(sayHTML('gazette.since', { year: game.startYear ?? 1830 }), esc(game.scenario.gazette), esc(date));
  // a news item. Urgent (showMe given): the game waits while it is open, and Show me goes there
  function gazette(item, { showMe } = {}) {
    openModal(`${gazetteHead(sayDate(item.date))}${LOCO_SVG}<h2 class="headline">${headline(item)}</h2><p class="dek">${linkPlaces(item.body)}</p>
      ${showMe ? `<button class="btn brass" data-show-me>${sayHTML('gazette.showMe')}</button> ` : ''}<button class="btn ghost" data-close>${sayHTML('common.close')}</button>`, 'paper', { help: 'news', pause: !!showMe });
    if (showMe) $('#modal [data-show-me]').onclick = showMe;
  }
  // the news that came while a dialog was open: one page
  function recap(items) {
    openModal(`<div class="recap">${gazetteHead(sayDate(items.at(-1).date))}<h2 class="headline">${sayHTML('gazette.busy')}</h2>
      <div class="news-log">${items.map(item => newsLine(item, { brief: true })).join('')}</div>
      <button class="btn ghost" data-close>${sayHTML('common.close')}</button></div>`, 'paper', { help: 'news' });
  }
  // a new engine on the market: an advertisement of the day
  const adLoco = item => (item.kind === 'engine' && game.scenario.locos.find(loco => loco.id === item.loco)) || null;
  const adHtml = loco => `<div class="advert"><div class="ad-kicker">${sayHTML('gazette.advert')}</div><div class="ad-maker">${sayHTML('gazette.advertMaker')}</div>
      <div class="ad-name">${sayHTML('gazette.advertName', { engine: loco.name })}</div><div class="ad-pic">${locoArt(loco, { rail: true })}</div>
      <div class="ad-figs">${sayHTML('gazette.advertFigures', { wheels: wheelsOf(loco), mph: loco.mph, power: loco.power })}</div>
      <div class="ad-price">${money(loco.price)}</div><div class="ad-where">${sayHTML('gazette.advertWhere')}</div></div>`;
  // a new engine's line in a list of news (While you were busy, the back issues): it unfolds into its advertisement
  const adLine = item => {
    const loco = adLoco(item);
    return loco ? `<details class="news-ad"><summary class="news-item"><time>${esc(sayDate(item.date))}</time><b>${esc(item.headline)}</b><p>${sayHTML('gazette.seeAdvert')}</p></summary>${adHtml(loco)}</details>` : null;
  };
  function advert(item) {
    const loco = adLoco(item);
    if (!loco) return gazette(item);
    openModal(`${adHtml(loco)}<button class="btn ghost" data-close>${sayHTML('common.close')}</button>`, 'paper', { help: 'news' });
  }

  function annualReport(report, { back } = {}) {
    const row = (line, value, cls = '') => `<tr class="${cls}"><td>${sayHTML(`report.${line}`)}</td><td>${money(value)}</td></tr>`;
    const cash = money(report.cash), bonds = money(report.bonds);
    openModal(`${masthead(sayHTML('report.kicker'), sayHTML('report.title', { year: report.year }), `<i class="company">${esc(game.company)}</i>`)}
      <table class="report">${[
        row('revenue', report.revenue), ...(report.other ? [row('priority', report.other)] : []), row('trainMaint', -report.trainMaint), row('trackMaint', -report.trackMaint),
        row('stationMaint', -report.stationMaint), row('interest', -report.interest), row('profit', report.net, 'total'),
      ].join('')}
      <tr class="gap"><td colspan="2">${sayHTML('report.invested')}</td></tr>${row('track', report.track)}${row('stations', report.stations)}${row('trains', report.trains)}</table>
      <p class="dek">${report.mood != null ? sayHTML('report.cashAndMood', { cash, bonds, mood: report.mood }) : sayHTML('report.cash', { cash, bonds })}</p>
      ${back ? `<button class="btn ghost" data-back-news>${sayHTML('report.back')}</button> ` : ''}<button class="btn ghost" data-close>${sayHTML('common.close')}</button>`, 'paper', { help: 'money/annual-report' });
    if (back) $('#modal [data-back-news]').onclick = back;
  }

  return { headline, gazette, recap, advert, annualReport, openNewsLog };
}
