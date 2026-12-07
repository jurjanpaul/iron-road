// The game screen around the map: toolbar and speed, the panel with what is in focus, following a train, keys and
// clicks, pop-ups, news as it happens, and the tick that runs it all. The parts live in ./ui/.
import { threatened } from './stocks.js';
import { MONTHS, advance, upgradeStation, buyImprovement, IMPROVEMENTS, STATION_TYPES, trainById, daysPerSecond, GAME_SPEEDS, mainStation } from './game.js';
import { focusOf } from './focus.js';
import { S } from './render/scene.js';
import { $, esc, money, setCurrency, fillSheet, patchSheet } from './ui/common.js';
import { openHelp, closeHelp } from './ui/help.js';
import { bottomSheet } from './ui/bottom-sheet.js';
import { createMinimap } from './ui/minimap.js';
import { createNews } from './ui/news.js';
import { openFinances as showFinances } from './ui/finances.js';
import { openTrainDialog as showTrainDialog } from './ui/train-dialog.js';
import { createPlaces } from './ui/places.js';
import { createPanel } from './ui/panel.js';
import { createMapTools } from './ui/map-tools.js';
import { createTrains } from './ui/trains.js';
import { createGameMenu } from './ui/game-menu.js';
import { saveGame, deleteSave } from './save.js';
import { STORE } from './saves-ui.js';

// drawn, not typed: iOS shows the ❚❚ and ▶ characters as emoji
const icon = d => `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
const SPEED_ICONS = [icon('M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z'), icon('M4 2.2 13.5 8 4 13.8z'), icon('M1 2.5 8 8 1 13.5zM8 2.5 15 8 8 13.5z')];

const ICON = {
  inspect: '<svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="6"/><path d="M14.5 14.5 20 20"/></svg>',
  track: '<svg viewBox="0 0 24 24"><path d="M8 3 6 21M16 3l2 18M6 6h12M5.6 10h12.8M5.2 14h13.6M4.8 18h14.4"/></svg>',
  depot: '<svg viewBox="0 0 24 24"><path d="M3 10 12 4l9 6M5 9v10h14V9M3 19h18M9 19v-5h6v5M8 11h2M14 11h2"/></svg>',
  terminal: '<svg viewBox="0 0 24 24"><path d="M2 11h20M4 11v9h16v-9M12 3a4 4 0 0 1 4 4v4H8V7a4 4 0 0 1 4-4ZM12 5v2M8 20v-5M12 20v-5M16 20v-5"/></svg>',
  remove: '<svg viewBox="0 0 24 24"><path d="M5 19 14 10M12 4l8 8M14 4c3 0 6 3 6 6"/></svg>',
  train: ICONS.engine,
};
const TOOLS = [
  ['inspect', 'Survey', 'I'], ['track', 'Lay Track', 'T'], ['depot', 'Station', 'S'],
  ['remove', 'Remove Track', 'R'], ['train', 'Buy Train', 'B'],
];
import { gameTitleHTML } from './game-title.js';
import { ICONS } from './ui/icons.js';

export function createUI({ game, scene, terrain, onNewMap, onLoad }) {
  $('.brand').innerHTML = gameTitleHTML('div', { engine: false }); // (the title, small: as on the title screen)
  // (the page's furniture stays from game to game: anything a game left on it goes, and the icons go in once)
  for (const [id, icon] of [['trains-btn', 'trains'], ['finance-btn', 'ledger'], ['news-btn', 'news']]) if (!$(`#${id} svg`)) $(`#${id}`).insertAdjacentHTML('afterbegin', ICONS[icon]);
  $('#ticker').replaceChildren();
  $('#toast').className = '';
  $('#side .scroll').scrollTop = 0;
  $('#side').classList.remove('dragging');
  $('#focus').classList.remove('thing');
  $('#finance-btn').classList.remove('threat');
  setCurrency(game.scenario.currency);
  const ac = new AbortController();
  const sig = { signal: ac.signal };
  const st = { tool: 'inspect', railhead: null, pending: null, speedIdx: 1, selected: null, modalOpen: false, lastTile: null, seenNews: game.news.length, held: [], pressPause: false, refresh: 0, dirty: true };
  // ---------- the parts ----------
  const places = createPlaces(game);
  const { linkPlaces } = places;
  const tools = createMapTools({ game, scene, st, toast, select, setTool, openStation, openFocus });
  const { renderContext, trainStatus, focusHTML } = createPanel({ game, st, places, toolHTML: tools.toolHTML });
  const { openTrainList, confirmRetire } = createTrains({ game, st, openModal, closeModal, toast, places, trainStatus });
  const { openGameMenu, gameOver, overBanner } = createGameMenu({ game, scene, st, openModal, closeModal, onNewMap, onLoad });
  // the game-over banner: only for a game that is over (one loaded so, too)
  $('#over-banner').hidden = true;
  if (game.over) { const n = game.news.findLast(x => x.kind === 'over'); if (n) overBanner(n); }
  const cancel = tools.cancel;
  // what the dialogs in ./ui/ need from the panel (all function declarations, so usable from here on)
  const ui = { game, openModal, closeModal, toast, renderLedger, select, setTool, linkPlaces };
  const { openNewsLog, gazette, recap, advert, annualReport, addTicker } = createNews(ui);
  const openFinances = tab => showFinances(ui, tab);
  // (a new train starts at your station in focus)
  const openTrainDialog = existing => showTrainDialog(ui, existing, { first: !existing && st.selected?.kind === 'station' ? st.selected.id : null });

  // ---------- toolbar ----------
  const toolsEl = $('#tools');
  toolsEl.innerHTML = TOOLS.map(([id, label, key]) =>
    `<button class="tool" data-tool="${id}" title="${label} (${key})">${ICON[id]}<span>${label}</span><kbd>${key}</kbd></button>`).join('');
  toolsEl.addEventListener('click', e => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); }, sig);

  $('#speed').innerHTML = ['Pause', 'Play', 'Fast'].map((n, i) =>
    `<button data-speed="${i}" title="${n}" aria-label="${n}">${SPEED_ICONS[i]}</button>`).join('');
  $('#speed').addEventListener('click', e => { const b = e.target.closest('[data-speed]'); if (b) setSpeed(+b.dataset.speed); }, sig);
  $('#zoom-in').onclick = () => scene.zoomBy(1.4);
  $('#zoom-out').onclick = () => scene.zoomBy(1 / 1.4);
  $('#finance-btn').onclick = () => openFinances();
  const sheet = bottomSheet(ac.signal);
  $('#modal').addEventListener('click', e => {
    const link = e.target.closest('.news-log [data-report]');
    if (!link) return;
    const rep = game.reports.find(r => String(r.year) === link.dataset.report);
    if (rep) annualReport(rep, { back: openNewsLog });
  }, sig);
  $('#date').onclick = openNewsLog;
  $('#news-btn').onclick = openNewsLog;
  $('#trains-btn').onclick = () => openTrainList();
  // something on the map in focus (not the tool in hand): the tab is a button (focusIsThing), opening its view in a dialog
  function focusIsThing() { return st.tool === 'inspect' && !!focusHTML(st.selected); }
  $('#focus').onclick = e => {
    const t = st.selected?.kind === 'train' && trainById(game, st.selected.id);
    if (t) follow(t); // a train in focus: follow it (again)
    if (focusIsThing()) return openFocus(st.selected);
    sheet.open(); $('#side .scroll').scrollTop = 0;
  };
  $('#drawer-toggle').onclick = () => sheet.toggle();

  function setSpeed(i) {
    st.speedIdx = i;
    document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.speed === i));
  }
  setSpeed(Math.min(game.view?.speed ?? st.speedIdx, GAME_SPEEDS - 1)); // a loaded game resumes at the speed it was saved at

  function setTool(tool) {
    // the game over: nothing more to build or buy (Survey still looks around)
    if (game.over && tool !== 'inspect') { toast('The game is over: start a new one or load a saved game', 'warn'); return; }
    if (tool === 'train') { openTrainDialog(); return; }
    // (choosing Lay Track again forgets the starting point, so you can start afresh anywhere; the outline stays)
    const again = tool === 'track' && st.tool === 'track';
    st.tool = tool; st.pending = null; st.via = [];
    if (tool !== 'track' || again) { st.railhead = null; scene.setRailhead(null); st.fixed = null; st.preview = null; }
    scene.setPreview(null); scene.setCatchment(null);
    document.querySelectorAll('.tool').forEach(b => b.classList.toggle('on', b.dataset.tool === tool));
    document.body.dataset.tool = tool;
    st.dirty = true;
  }

  // ---------- toasts ----------
  let toastTimer;
  function toast(msg, kind = '') {
    const el = $('#toast');
    el.textContent = msg; el.className = `show ${kind}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.className = ''), 2600);
  }


  function select(sel) {
    st.selected = sel;
    // a train in focus is always followed (until the map is dragged or clicked); anything else, not
    const train = sel?.kind === 'train' && trainById(game, sel.id);
    if (train) follow(train); else st.following = null;
    scene.setSelectedStation(sel?.kind === 'station' ? game.stations[sel.id] : null);
    scene.setFocus(sel);
    st.dirty = true;
    if (st.tool === 'inspect') sheet.open();
    $('#side .scroll').scrollTop = 0; // the focused item's details begin at the top of the panel
  }

  scene.on('hover', tools.hover);
  scene.on('click', tools.click);
  scene.on('rightClick', () => cancel());

  window.addEventListener('keydown', e => {
    if (e.target.closest('input, textarea') || st.modalOpen) { if (e.key === 'Escape' && st.modalOpen) closeModal(); return; }
    if (tools.numpadKey(e.code)) return;
    const k = e.key.toLowerCase();
    const tool = TOOLS.find(([, , key]) => key.toLowerCase() === k);
    if (tool) return setTool(tool[0]);
    if (e.key === ' ') { e.preventDefault(); setSpeed(st.speedIdx === 0 ? (st.lastSpeed ?? 2) : (st.lastSpeed = st.speedIdx, 0)); }
    if (k === 'f') return openFinances();
    if (k === 'g') return openGameMenu();
    if (k === 'd') return setTool('depot');
    if (e.key === 'Escape') cancel();
    if (e.key === '+' || e.key === '=') scene.zoomBy(1.3);
    if (e.key === '-') scene.zoomBy(1 / 1.3);
  }, sig);

  // ---------- places: bring one into focus ----------
  // make a place the focus, and bring the map to it
  function focusPlace(code) {
    const [kind, id] = code.split(':');
    if (st.modalOpen) closeModal();
    st.following = null;
    setTool('inspect');
    const at = kind === 's' ? game.stations[+id] : game.world.cities[+id];
    if (!at) return;
    select(kind === 's' ? { kind: 'station', id: at.id } : { kind: 'tile', x: at.x, y: at.y });
    scene.centerOn((at.x + 0.5) * S, (at.y + 0.5) * S, Math.max(scene.view.z, 1.2));
  }

  function renderLedger() {
    $('#date').textContent = `${MONTHS[game.date.month]} ${game.date.year}`;
    $('#cash').textContent = money(game.cash);
    $('#cash').classList.toggle('neg', game.cash < 0);
    const f = focusOf(game, st.selected, st.tool);
    if ($('#focus-name').textContent !== f.name) $('#focus-name').textContent = f.name;
    const kind = STATION_TYPES[st.tool] ? `${f.kind} · ${money(STATION_TYPES[st.tool].cost)}` : f.kind; // (the new station's price)
    if ($('#focus-kind').textContent !== kind) $('#focus-kind').textContent = kind;
    $('#focus').classList.toggle('thing', focusIsThing());
    $('#finance-btn').classList.toggle('threat', threatened(game)); // (a rival holds a quarter of your shares)
  }

  document.body.addEventListener('click', e => {
    const place = e.target.closest('[data-place]');
    // from a pop-up (the Trains list): close it, then bring the place or train into focus
    const co = e.target.closest('[data-company]'), main = co && mainStation(game, +co.dataset.company);
    if (main) { e.preventDefault(); return focusPlace(`s:${main.id}`); } // a railroad's name: its main station
    if (place) { e.preventDefault(); if (place.closest('#modal')) closeModal(); return focusPlace(place.dataset.place); }
    const tr = e.target.closest('[data-train]');
    if (tr) { if (tr.closest('#modal')) closeModal(); const t = trainById(game, +tr.dataset.train); select({ kind: 'train', id: t.id }); setTool('inspect'); return; }
    const ed = e.target.closest('[data-edit]');
    if (ed) return openTrainDialog(trainById(game, +ed.dataset.edit));
    const rt = e.target.closest('[data-retire]');
    if (rt) return confirmRetire(trainById(game, +rt.dataset.retire));
    const up = e.target.closest('[data-upgrade]');
    if (up) {
      const r = upgradeStation(game, +up.dataset.upgrade);
      if (!r.ok) return toast(r.error, 'warn');
      scene.redrawStations(); scene.setSelectedStation(r.station); st.dirty = true;
      return toast(`${r.station.name} upgraded to a ${STATION_TYPES[r.station.type].name}`);
    }
    const imp = e.target.closest('[data-imp]');
    if (imp) {
      const r = buyImprovement(game, +imp.dataset.st, imp.dataset.imp);
      if (!r.ok) return toast(r.error, 'warn');
      scene.redrawStations(); st.dirty = true;
      return toast(`${IMPROVEMENTS[imp.dataset.imp].name} built at ${game.stations[+imp.dataset.st].name}`);
    }
    if (e.target.closest('[data-cancel]')) cancel();
  }, sig);

  // The panel's view of something on the map, in a dialog (its buttons work as in the panel), kept up to date: from the
  // focus tab's name, or a station of yours clicked with the Station tool. Closed if the thing goes (a train retired).
  const HELP_OF = { station: 'stations', train: 'trains' };
  function openFocus(sel) {
    const body = openModal('', 'buy focus-sheet', { help: HELP_OF[sel.kind] ?? 'introduction' });
    const html = () => {
      const view = focusHTML(sel);
      return view && `<header><h1>${esc(focusOf(game, sel, 'inspect').name)}</h1></header><div class="focus-view">${view}</div><div class="fin-actions"><button class="btn ghost" data-close>Close</button></div>`;
    };
    fillSheet(body, html());
    body.live = () => { const h = html(); if (h) patchSheet(body, h); else closeModal(); };
  }
  function openStation(id) { openFocus({ kind: 'station', id }); }

  // Following a train: its engine kept in the middle of the part of the map in sight (below the top bar and, on a
  // phone, above the panel across the bottom).
  function centreInSight(x, y, z) {
    const r = scene.app.canvas.getBoundingClientRect(), side = $('#side').getBoundingClientRect(), bar = $('.clock').getBoundingClientRect();
    const top = Math.max(r.top, bar.bottom), bottom = side.left <= r.left + 1 && side.top > top + 40 ? Math.min(r.bottom, side.top) : r.bottom;
    const dy = (r.top + r.bottom) / 2 - (top + bottom) / 2; // screen pixels the middle of what is in sight lies above the canvas's
    scene.centerOn(x, y + dy / (z ?? scene.view.z), z);
  }
  function follow(t) {
    st.following = t.id;
    const h = scene.trainHead(t.id);
    if (h) centreInSight(h.x, h.y, Math.max(scene.view.z, 1.6));
  }
  scene.on('panStart', () => (st.following = null)); // dragging the map stops following; zooming does not

  const { render: renderMini } = createMinimap({ game, scene, terrain, signal: ac.signal });


  // ---------- modals ----------
  const modal = $('#modal');
  // Every dialog: a head (its heading, with the ? and the × at the top right) over a body, ending in a button that
  // closes it; a long one scrolls as a whole page, all of it together. Callers redraw the returned body with fillSheet. The game goes on
  // meanwhile, unless the dialog pauses it (the Game menu); body.live, if a dialog sets it, is called when the cash
  // changes (what can be paid for).
  // Its ? opens the help at the dialog's chapter (`help`; or body.helpTopic, a function, where it depends on the view).
  function openModal(html, cls = '', { pause = false, help = 'introduction' } = {}) {
    modal.innerHTML = `<div class="sheet ${cls}"><div class="sheet-head"><div class="head-content"></div><button class="help-x" data-help-here aria-label="Help" title="Help">?</button><button class="close-x" data-close aria-label="Close" title="Close">×</button></div><div class="sheet-body"></div></div>`;
    modal.hidden = false; modal.scrollTop = 0; st.modalOpen = true; st.modalPauses = pause; // (each dialog from its top)
    const body = modal.querySelector('.sheet-body');
    body.helpDefault = help;
    fillSheet(body, html);
    return body;
  }
  function closeModal({ quiet = false } = {}) {
    modal.hidden = true; modal.innerHTML = ''; st.modalOpen = false; st.modalPauses = false;
    if (!quiet && st.held.length) flushHeld();
  }
  modal.addEventListener('click', e => {
    if (e.target === modal && !modal.querySelector('.intro')) closeModal();
    if (e.target.closest('[data-close]')) closeModal();
    if (e.target.closest('[data-help-here]')) { const b = modal.querySelector('.sheet-body'); help(b.helpTopic?.() ?? b.helpDefault); }
  }, sig);
  // the help: the game waits while it is open; closing it goes back to where it was (a dialog stays open under it)
  const help = topic => openHelp(topic, { onOpen: () => (st.helpOpen = true), onClose: () => (st.helpOpen = false) });


  // News. With a dialog open, urgent news (n.urgent) comes at once as the Stop press slip over it, the game waiting
  // (st.pressPause); other news is held (st.held) until the dialog closes: then one page, or the one item as ever.
  const press = document.createElement('div');
  press.id = 'stop-press'; press.hidden = true; press.setAttribute('role', 'alert');
  document.body.append(press);
  function go(show) { // (Show me: where urgent news points)
    if (show?.station != null) focusPlace(`s:${show.station}`);
    else if (show?.stocks) { if (st.modalOpen) closeModal({ quiet: true }); openFinances('stocks'); }
  }
  function stopPress(n) {
    st.pressPause = true;
    press.innerHTML = `<div class="kicker"><span>Stop press</span><span>game paused</span></div><h3>${esc(n.headline)}</h3>${n.body ? `<p>${esc(n.body)}</p>` : ''}
      <div class="row"><button class="btn brass" data-show-me>Show me</button><button class="btn ghost" data-later>Later</button></div>`;
    press.hidden = false;
    press.querySelector('[data-later]').onclick = () => { press.hidden = true; st.pressPause = false; };
    press.querySelector('[data-show-me]').onclick = () => {
      press.hidden = true; st.pressPause = false;
      st.held = []; // (gone to look: what was held stays in the archive)
      if (st.modalOpen) closeModal({ quiet: true });
      go(n.show);
    };
  }
  // what closing a dialog brings: the news held meanwhile (an annual report after the rest, on a page of its own)
  function flushHeld() {
    const reports = st.held.filter(n => n.kind === 'report'), rest = st.held.filter(n => n.kind !== 'report');
    st.held = reports;
    if (rest.length > 1) recap(rest);
    else if (rest.length) show(rest[0]);
    else if (reports.length) { st.held = []; show(reports[0]); }
  }
  function processNews() {
    while (st.seenNews < game.news.length && !st.pressPause) {
      const n = game.news[st.seenNews++];
      addTicker(n);
      if (['rival', 'ratewar', 'takeover'].includes(n.kind)) { scene.redrawTrack(); scene.redrawStations(); st.dirty = true; }
      if (n.kind === 'over') { show(n); continue; }
      if (st.modalOpen) {
        if (n.urgent) { stopPress(n); return; }
        st.held.push(n);
        continue;
      }
      show(n);
    }
  }
  function show(n) {
      if (n.urgent) gazette(n, { showMe: () => go(n.show) });
      else if (n.kind === 'engine') advert(n);
      else if (n.kind === 'first') gazette(n);
      else if (n.kind === 'report') annualReport(game.reports.at(-1));
      else if (n.kind === 'warning') toast(n.headline, 'warn');
      else if (n.kind === 'growth') { if (/into a city/.test(n.headline)) gazette(n); else toast(n.headline); }
      else if (n.kind === 'rival' || n.kind === 'ratewar' || n.kind === 'takeover') gazette(n);
      else if (n.kind === 'economy' || n.kind === 'board' || n.kind === 'bankruptcy' || n.kind === 'threat' || n.kind === 'priority') gazette(n);
      else if (n.kind === 'priority-end') { if (/delivered/.test(n.headline)) gazette(n); else toast(n.headline, 'warn'); }
      else if (n.kind === 'over') { press.hidden = true; st.pressPause = false; gameOver(n); overBanner(n); if (STORE) deleteSave(STORE, 'auto'); } // (nothing left to continue)
  }
  $('#game-btn').onclick = () => openGameMenu();
  $('#help-btn').onclick = () => help('introduction');

  // ---------- main tick ----------
  // ---------- the automatic save: every few minutes of play, and when the page goes out of sight ----------
  // (one slot, replaced each time: where to continue after a crash; saves made by hand are kept apart)
  const autosaveEvery = () => window.__ironHorseAutosaveSeconds ?? 180;
  let autosaveIn = autosaveEvery(), autosaving = false, autosaved = null;
  async function autosave() {
    if (!STORE || game.over || autosaving) return;
    const sig = `${game.day}/${game.cash}/${game.trackVersion}/${game.trains.length}/${game.stations.length}/${game.company}`;
    if (sig === autosaved) return; // nothing new since
    autosaving = true;
    const v = scene.viewport();
    game.view = { cx: v.x + v.w / 2, cy: v.y + v.h / 2, z: scene.view.z, speed: st.speedIdx };
    const r = await saveGame(STORE, game, Date.now(), { auto: true });
    autosaving = false;
    if (r.ok) autosaved = sig;
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') autosave(); }, sig);
  window.addEventListener('pagehide', () => autosave(), sig);

  function tick(dtReal) {
    autosaveIn -= dtReal;
    if (autosaveIn <= 0) { autosaveIn = autosaveEvery(); autosave(); }
    const days = st.modalPauses || st.helpOpen || st.pressPause || game.over ? 0 : daysPerSecond(game.scenario, st.speedIdx) * dtReal;
    const earnedBefore = game.trains.map(t => t.lastEarned);
    if (days) advance(game, Math.min(days, 5));
    scene.frame(dtReal, st.modalPauses || st.helpOpen || st.pressPause ? 0 : daysPerSecond(game.scenario, st.speedIdx));
    // what can be paid for shows at once when the cash changes: the route surveyed, a station's site, a dialog's button
    if (game.cash !== st.cashSeen) { st.cashSeen = game.cash; tools.cashChanged(); modal.querySelector('.sheet-body')?.live?.(); }
    game.trains.forEach((t, k) => {
      if (t.lastEarned && t.lastEarned !== earnedBefore[k]) {
        const h = scene.trainHead(t.id);
        if (h) scene.floatText(h.x, h.y, `+${money(t.lastEarned.amount)}`);
      }
    });
    if (st.following != null) { const h = scene.trainHead(st.following); if (h) centreInSight(h.x, h.y); }
    for (const e of game.events.splice(0)) {
      if (e.kind === 'town') scene.growCity(e.cityId, e.tiles);
      else if (e.kind === 'industry') scene.openIndustry(game.world.industries[e.id]);
    }
    const sig = `${game.trackVersion}/${game.stations.length}/${game.stations.reduce((n, s) => n + s.owner, 0)}/${game.stations.reduce((n, s) => n + s.type.length, 0)}`;
    if (sig !== st.drawn) { st.drawn = sig; scene.redrawTrack(); scene.redrawStations(); }
    // a station in focus that has gone (its railroad dissolved): its square instead
    const gone = st.selected?.kind === 'station' && game.stations[st.selected.id];
    if (gone?.gone) select({ kind: 'tile', x: gone.x, y: gone.y });
    processNews();
    st.refresh -= dtReal;
    // the side panel needn't keep up with every frame: twice a second is plenty
    if (st.refresh <= 0 || st.dirty) {
      st.refresh = 0.5; st.dirty = false;
      renderLedger(); renderContext(); renderMini();
      modal.querySelector('.sheet-body')?.live?.(); // (a dialog kept up to date as the game goes on)
    }
  }

  setTool('inspect');
  renderLedger(); // the date and cash at once, in the game's currency (not the page's placeholder)
  return { tick, destroy: () => { ac.abort(); clearTimeout(toastTimer); closeModal(); closeHelp(); }, following: () => st.following, stopFollowing: () => (st.following = null) }; // (the last two for tests)
}
