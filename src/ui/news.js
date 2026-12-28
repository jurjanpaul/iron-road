// The news as it comes (process): each item to the ticker, and shown as its kind asks: a page of the newspaper (gazette.js) or
// a short message. With a dialog open, urgent news (item.urgent: a rate war you are in, a takeover threat, a priority
// shipment) comes at once as the Stop press slip over it, the game waiting (uiState.pressPause): Show me closes the dialog
// and goes there (item.show), Later lets the game run on. Other news is held (uiState.held) until the dialog closes
// (flushHeld): then one page, "While you were busy", or the one item as ever.
import { $, esc } from './common.js';
import { createGazette } from './gazette.js';
import { sayHTML, sayDate } from '../lang/index.js';

export function createNews({ game, openModal, closeModal, toast, linkPlaces }, { st: uiState, scene, focusPlace, openFinances, openError, onOver, signal }) {
  const { headline, gazette, recap, advert, annualReport, openNewsLog } = createGazette({ game, openModal, linkPlaces }, { openError, signal });

  const ticks = new WeakMap(); // the lines of the ticker, and the news in each
  const sayTick = tick => { const item = ticks.get(tick); tick.innerHTML = `<small>${esc(sayDate(item.date))}</small> ${headline(item)}`; };
  const sayAgain = () => { for (const tick of $('#ticker').children) sayTick(tick); }; // (in another language)
  function addTicker(item) {
    const el = $('#ticker');
    const tick = document.createElement('div');
    tick.className = `tick ${item.kind}`;
    ticks.set(tick, item); sayTick(tick);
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
    press.innerHTML = `<div class="kicker"><span>${sayHTML('gazette.stopPress')}</span><span>${sayHTML('gazette.paused')}</span></div><h3>${esc(item.headline)}</h3>${item.body ? `<p>${esc(item.body)}</p>` : ''}
      <div class="row"><button class="btn brass" data-show-me>${sayHTML('gazette.showMe')}</button><button class="btn ghost" data-later>${sayHTML('gazette.later')}</button></div>`;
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

  return { process, flushHeld, openNewsLog, sayAgain };
}
