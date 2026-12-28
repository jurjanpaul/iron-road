// The game screen around the map: toolbar and speed, the panel with what is in focus, following a train, keys and
// clicks, and the tick that runs it all. The parts (dialogs, news, the panel, the automatic save…) live in ./ui/.
import { threatened } from './stocks.js';
import { fmtDate, advance, upgradeStation, buyImprovement, STATION_TYPES, trainById, daysPerSecond, GAME_SPEEDS, mainStation } from './game.js';
import { focusOf } from './focus.js';
import { S } from './render/scene.js';
import { $, esc, money, setCurrency, fillSheet, patchSheet } from './ui/common.js';
import { createModal } from './ui/modal.js';
import { createAutosave } from './ui/autosave.js';
import { createTownOffer } from './ui/town-offer.js';
import { createErrors } from './ui/errors.js';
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
import { deleteSave } from './save.js';
import { STORE } from './saves-ui.js';
import { gameTitleHTML } from './game-title.js';
import { ICONS } from './ui/icons.js';
import { say, sayHTML } from './lang/index.js';

// drawn, not typed: iOS shows the ❚❚ and ▶ characters as emoji
const icon = path => `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="${path}" fill="currentColor"/></svg>`;
const SPEED_ICONS = [icon('M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z'), icon('M4 2.2 13.5 8 4 13.8z'), icon('M1 2.5 8 8 1 13.5zM8 2.5 15 8 8 13.5z')];

const ICON = {
  inspect: '<svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="6"/><path d="M14.5 14.5 20 20"/></svg>',
  track: '<svg viewBox="0 0 24 24"><path d="M8 3 6 21M16 3l2 18M6 6h12M5.6 10h12.8M5.2 14h13.6M4.8 18h14.4"/></svg>',
  depot: '<svg viewBox="0 0 24 24"><path d="M3 10 12 4l9 6M5 9v10h14V9M3 19h18M9 19v-5h6v5M8 11h2M14 11h2"/></svg>',
  terminal: '<svg viewBox="0 0 24 24"><path d="M2 11h20M4 11v9h16v-9M12 3a4 4 0 0 1 4 4v4H8V7a4 4 0 0 1 4-4ZM12 5v2M8 20v-5M12 20v-5M16 20v-5"/></svg>',
  remove: '<svg viewBox="0 0 24 24"><path d="M5 19 14 10M12 4l8 8M14 4c3 0 6 3 6 6"/></svg>',
  train: ICONS.engine,
};
// in the order a beginner uses them: look around, build a station, lay track to the next town, buy a train; and last,
// the one for undoing. Each with its key, the same in every language (their names: src/lang, tools)
const TOOLS = [['inspect', 'I'], ['depot', 'S'], ['track', 'T'], ['train', 'B'], ['remove', 'R']];

// The words of the furniture around the map (template.html, and the buttons createUI adds), in the language spoken.
function nameFurniture() {
  $('.brand').innerHTML = gameTitleHTML('div', { engine: false }); // (the title, small: as on the title screen)
  for (const [id, hint] of [['zoom-out', 'zoomOut'], ['zoom-in', 'zoomIn'], ['game-btn', 'gameHint'], ['help-btn', 'help'], ['trains-btn', 'trainsHint'], ['finance-btn', 'financesHint'], ['news-btn', 'newsHint'], ['focus', 'details']]) $(`#${id}`).title = say(`bar.${hint}`);
  $('#help-btn').setAttribute('aria-label', say('bar.help'));
  $('#drawer-toggle').setAttribute('aria-label', say('bar.panel'));
  $('#game-btn').textContent = say('bar.game');
  for (const name of ['trains', 'finance', 'news']) $(`#${name}-btn > span`).textContent = say(`bar.${name === 'finance' ? 'finances' : name}`);
  $('.cash-box small').textContent = say('bar.cash');
  for (const [id, key] of TOOLS) {
    const button = $(`#tools [data-tool="${id}"]`), tool = say(`tools.${id}`);
    button.title = say('bar.toolHint', { tool, key });
    button.querySelector('span').textContent = tool;
  }
  for (const [i, name] of ['pause', 'play', 'fast'].entries()) {
    const button = $(`#speed [data-speed="${i}"]`);
    button.title = say(`bar.${name}`); button.setAttribute('aria-label', say(`bar.${name}`));
  }
}

export function createUI({ game, scene, terrain, onNewMap, onLoad }) {
  // (the page's furniture stays from game to game: anything a game left on it goes, and the icons go in once)
  for (const [id, icon] of [['trains-btn', 'trains'], ['finance-btn', 'ledger'], ['news-btn', 'news']]) if (!$(`#${id} svg`)) $(`#${id}`).insertAdjacentHTML('afterbegin', ICONS[icon]);
  $('#tools').innerHTML = TOOLS.map(([id, key]) => `<button class="tool" data-tool="${id}">${ICON[id]}<span></span><kbd>${key}</kbd></button>`).join('');
  $('#speed').innerHTML = SPEED_ICONS.map((speedIcon, i) => `<button data-speed="${i}">${speedIcon}</button>`).join('');
  nameFurniture();
  $('#ticker').replaceChildren();
  $('#toast').className = '';
  $('#side .scroll').scrollTop = 0;
  $('#side').classList.remove('dragging');
  $('#focus').classList.remove('thing');
  $('#finance-btn').classList.remove('threat');
  setCurrency(game.scenario.currency);
  const ac = new AbortController();
  const sig = { signal: ac.signal };
  const uiState = { tool: 'inspect', railhead: null, pending: null, speedIdx: 1, selected: null, modalOpen: false, lastTile: null, seenNews: game.news.length, held: [], pressPause: false, refresh: 0, dirty: true };
  // ---------- the parts ----------
  // the help: the game waits while it is open; closing it goes back to where it was (a dialog stays open under it)
  const help = topic => openHelp(topic, { onOpen: () => (uiState.helpOpen = true), onClose: () => (uiState.helpOpen = false) });
  // dialogs (closing one lets news held meanwhile through)
  const { openModal, closeModal, openBody } = createModal({ st: uiState, help, onClose: () => news.flushHeld(), signal: ac.signal });
  // errors: reported as news, never fatal
  const errors = createErrors({ game, st: uiState, setSpeed, openModal, signal: ac.signal });
  const autosave = createAutosave({ game, scene, st: uiState, signal: ac.signal });
  const places = createPlaces(game);
  const { linkPlaces } = places;
  const { showOffer } = createTownOffer({ game, openModal, closeModal, toast });
  const tools = createMapTools({ game, scene, st: uiState, toast, select, setTool, openStation, openFocus, showOffer });
  const { renderContext, trainStatus, focusHTML } = createPanel({ game, st: uiState, places, toolHTML: tools.toolHTML });
  const { openTrainList, confirmRetire } = createTrains({ game, st: uiState, openModal, closeModal, toast, places, trainStatus });
  const { openGameMenu, gameOver, overBanner } = createGameMenu({ game, scene, st: uiState, openModal, closeModal, onNewMap, onLoad, onLanguage: sayAgain });
  // the game-over banner: only for a game that is over (one loaded so, too)
  $('#over-banner').hidden = true;
  const showOver = () => { const overNews = game.over && game.news.findLast(item => item.kind === 'over'); if (overNews) overBanner(overNews); };
  showOver();
  const cancel = tools.cancel;
  // what the dialogs in ./ui/ need from the panel (all function declarations, so usable from here on)
  const ui = { game, openModal, closeModal, toast, renderLedger, select, setTool, linkPlaces };
  const openFinances = tab => showFinances(ui, tab);
  const news = createNews(ui, {
    st: uiState, scene, focusPlace, openFinances, openError: errors.openError, signal: ac.signal,
    onOver: item => { gameOver(item); overBanner(item); if (STORE) deleteSave(STORE, 'auto'); }, // (nothing left to continue)
  });
  const { openNewsLog } = news;
  // (a new train starts at your station in focus)
  const openTrainDialog = existing => showTrainDialog(ui, existing, { first: !existing && uiState.selected?.kind === 'station' ? uiState.selected.id : null });

  // ---------- toolbar ----------
  $('#tools').addEventListener('click', event => { const button = event.target.closest('[data-tool]'); if (button) setTool(button.dataset.tool); }, sig);

  $('#speed').addEventListener('click', event => { const button = event.target.closest('[data-speed]'); if (button) setSpeed(+button.dataset.speed); }, sig);
  $('#zoom-in').onclick = () => scene.zoomBy(1.4);
  $('#zoom-out').onclick = () => scene.zoomBy(1 / 1.4);
  $('#finance-btn').onclick = () => openFinances();
  const sheet = bottomSheet(ac.signal);
  // where the clock bar ends: dialogs open below it, so it stays in reach over them (style.css)
  const clockBottom = () => document.documentElement.style.setProperty('--clock-bottom', `${Math.ceil($('.clock').getBoundingClientRect().bottom)}px`);
  const clockSize = new ResizeObserver(clockBottom);
  clockSize.observe($('.clock'));
  window.addEventListener('resize', clockBottom, sig);
  $('#date').onclick = openNewsLog;
  $('#news-btn').onclick = openNewsLog;
  $('#trains-btn').onclick = () => openTrainList();
  // something on the map in focus (not the tool in hand): the tab is a button (focusIsThing), opening its view in a dialog
  function focusIsThing() { return uiState.tool === 'inspect' && !!focusHTML(uiState.selected); }
  $('#focus').onclick = () => {
    const train = uiState.selected?.kind === 'train' && trainById(game, uiState.selected.id);
    if (train) follow(train); // a train in focus: follow it (again)
    if (focusIsThing()) return openFocus(uiState.selected);
    sheet.open(); $('#side .scroll').scrollTop = 0;
  };
  $('#drawer-toggle').onclick = () => sheet.toggle();

  function setSpeed(i) {
    uiState.speedIdx = i;
    document.querySelectorAll('#speed button').forEach(button => button.classList.toggle('on', +button.dataset.speed === i));
  }
  setSpeed(Math.min(game.view?.speed ?? uiState.speedIdx, GAME_SPEEDS - 1)); // a loaded game resumes at the speed it was saved at

  function setTool(tool) {
    // the game over: nothing more to build or buy (Survey still looks around)
    if (game.over && tool !== 'inspect') { toast(say('tools.over'), 'warn'); return; }
    if (tool === 'train') { openTrainDialog(); return; }
    // (choosing Lay Track again forgets the starting point, so you can start afresh anywhere; the outline stays)
    const again = tool === 'track' && uiState.tool === 'track';
    uiState.tool = tool;
    tools.reset({ keepRailhead: tool === 'track' && !again });
    document.querySelectorAll('.tool').forEach(button => button.classList.toggle('on', button.dataset.tool === tool));
    document.body.dataset.inHand = tool; // (not data-tool, which is a button's)
    uiState.dirty = true;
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
    uiState.selected = sel;
    // a train in focus is always followed (until the map is dragged or clicked); anything else, not
    const train = sel?.kind === 'train' && trainById(game, sel.id);
    if (train) follow(train); else uiState.following = null;
    scene.setSelectedStation(sel?.kind === 'station' ? game.stations[sel.id] : null);
    scene.setFocus(sel);
    uiState.dirty = true;
    if (uiState.tool === 'inspect') sheet.open();
    $('#side .scroll').scrollTop = 0; // the focused item's details begin at the top of the panel
  }

  scene.on('hover', tools.hover);
  scene.on('click', tools.click);
  scene.on('rightClick', () => cancel());

  window.addEventListener('keydown', event => {
    if (event.target.closest('input, textarea') || uiState.modalOpen) { if (event.key === 'Escape' && uiState.modalOpen) closeModal(); return; }
    if (tools.numpadKey(event.code)) return;
    const key = event.key.toLowerCase();
    const tool = TOOLS.find(([, toolKey]) => toolKey.toLowerCase() === key);
    if (tool) return setTool(tool[0]);
    if (event.key === ' ') { event.preventDefault(); setSpeed(uiState.speedIdx === 0 ? (uiState.lastSpeed ?? 2) : (uiState.lastSpeed = uiState.speedIdx, 0)); }
    if (key === 'f') return openFinances();
    if (key === 'g') return openGameMenu();
    if (key === 'd') return setTool('depot');
    if (event.key === 'Escape') cancel();
    if (event.key === '+' || event.key === '=') scene.zoomBy(1.3);
    if (event.key === '-') scene.zoomBy(1 / 1.3);
  }, sig);

  // ---------- places: bring one into focus ----------
  // make a place the focus, and bring the map to it
  function focusPlace(code) {
    const [kind, id] = code.split(':');
    if (uiState.modalOpen) closeModal();
    uiState.following = null;
    setTool('inspect');
    const at = kind === 's' ? game.stations[+id] : game.world.cities[+id];
    if (!at) return;
    select(kind === 's' ? { kind: 'station', id: at.id } : { kind: 'tile', x: at.x, y: at.y });
    scene.centerOn((at.x + 0.5) * S, (at.y + 0.5) * S, Math.max(scene.view.z, 1.2));
  }

  function renderLedger() {
    $('#date').textContent = fmtDate(game);
    $('#cash').textContent = money(game.cash);
    $('#cash').classList.toggle('neg', game.cash < 0);
    const focus = focusOf(game, uiState.selected, uiState.tool);
    if ($('#focus-name').textContent !== focus.name) $('#focus-name').textContent = focus.name;
    const kind = STATION_TYPES[uiState.tool] ? `${focus.kind} · ${money(STATION_TYPES[uiState.tool].cost)}` : focus.kind; // (the new station's price)
    if ($('#focus-kind').textContent !== kind) $('#focus-kind').textContent = kind;
    $('#focus').classList.toggle('thing', focusIsThing());
    $('#finance-btn').classList.toggle('threat', threatened(game)); // (a rival holds a quarter of your shares)
  }

  document.body.addEventListener('click', event => {
    const place = event.target.closest('[data-place]');
    // from a pop-up (the Trains list): close it, then bring the place or train into focus
    const companyEl = event.target.closest('[data-company]'), main = companyEl && mainStation(game, +companyEl.dataset.company);
    if (main) { event.preventDefault(); return focusPlace(`s:${main.id}`); } // a railroad's name: its main station
    if (place) { event.preventDefault(); if (place.closest('#modal')) closeModal(); return focusPlace(place.dataset.place); }
    const trainEl = event.target.closest('[data-train]');
    if (trainEl) { if (trainEl.closest('#modal')) closeModal(); const train = trainById(game, +trainEl.dataset.train); select({ kind: 'train', id: train.id }); setTool('inspect'); return; }
    const editEl = event.target.closest('[data-edit]');
    if (editEl) return openTrainDialog(trainById(game, +editEl.dataset.edit));
    const retireEl = event.target.closest('[data-retire]');
    if (retireEl) return confirmRetire(trainById(game, +retireEl.dataset.retire));
    const upgradeEl = event.target.closest('[data-upgrade]');
    if (upgradeEl) {
      const result = upgradeStation(game, +upgradeEl.dataset.upgrade);
      if (!result.ok) return toast(result.error, 'warn');
      scene.redrawStations(); scene.setSelectedStation(result.station); uiState.dirty = true;
      return toast(say('tools.upgraded', { station: result.station.name, type: result.station.type }));
    }
    const impEl = event.target.closest('[data-imp]');
    if (impEl) {
      const result = buyImprovement(game, +impEl.dataset.st, impEl.dataset.imp);
      if (!result.ok) return toast(result.error, 'warn');
      scene.redrawStations(); uiState.dirty = true;
      return toast(say('tools.improvementBuilt', { improvement: impEl.dataset.imp, station: game.stations[+impEl.dataset.st].name }));
    }
    if (event.target.closest('[data-cancel]')) cancel();
  }, sig);

  // The panel's view of something on the map, in a dialog (its buttons work as in the panel), kept up to date: from the
  // focus tab's name, or a station of yours clicked with the Station tool. Closed if the thing goes (a train retired).
  const HELP_OF = { station: 'stations', train: 'trains' };
  function openFocus(sel) {
    const body = openModal('', 'buy focus-sheet', { help: HELP_OF[sel.kind] ?? 'introduction' });
    const html = () => {
      const view = focusHTML(sel);
      return view && `<header><h1>${esc(focusOf(game, sel, 'inspect').name)}</h1></header><div class="focus-view">${view}</div><div class="fin-actions"><button class="btn ghost" data-close>${sayHTML('common.close')}</button></div>`;
    };
    fillSheet(body, html());
    body.live = () => { const rendered = html(); if (rendered) patchSheet(body, rendered); else closeModal(); };
  }
  function openStation(id) { openFocus({ kind: 'station', id }); }

  // Following a train: its engine kept in the middle of the part of the map in sight (below the top bar and, on a
  // phone, above the panel across the bottom).
  function centreInSight(x, y, z) {
    const rect = scene.app.canvas.getBoundingClientRect(), side = $('#side').getBoundingClientRect(), bar = $('.clock').getBoundingClientRect();
    const top = Math.max(rect.top, bar.bottom), bottom = side.left <= rect.left + 1 && side.top > top + 40 ? Math.min(rect.bottom, side.top) : rect.bottom;
    const dy = (rect.top + rect.bottom) / 2 - (top + bottom) / 2; // screen pixels the middle of what is in sight lies above the canvas's
    scene.centerOn(x, y + dy / (z ?? scene.view.z), z);
  }
  function follow(train) {
    uiState.following = train.id;
    const head = scene.trainHead(train.id);
    if (head) centreInSight(head.x, head.y, Math.max(scene.view.z, 1.6));
  }
  scene.on('panStart', () => (uiState.following = null)); // dragging the map stops following; zooming does not

  const { render: renderMini } = createMinimap({ game, scene, terrain, signal: ac.signal });


  $('#game-btn').onclick = () => openGameMenu();
  $('#help-btn').onclick = () => help('introduction');

  // ---------- main tick ----------
  // each frame: the game's step, the map drawn, the screen around it (an error in any of them reported, not fatal)
  // the game waits while a dialog that pauses it, the help or the Stop press is open (the clock's speed aside)
  const waiting = () => !!(uiState.modalPauses || uiState.helpOpen || uiState.pressPause);
  function tick(dtReal) {
    const rate = waiting() ? 0 : daysPerSecond(game.scenario, uiState.speedIdx); // (days a second)
    const days = game.over ? 0 : rate * dtReal;
    const earnedBefore = game.trains.map(train => train.lastEarned);
    if (days) errors.guard('game step', () => advance(game, Math.min(days, 5)));
    errors.guard('drawing', () => scene.frame(dtReal, rate));
    errors.guard('screen', () => screenTick(dtReal, earnedBefore));
  }
  function screenTick(dtReal, earnedBefore) {
    autosave.step(dtReal);
    // what can be paid for shows at once when the cash changes: the route surveyed, a station's site, a dialog's button
    if (game.cash !== uiState.cashSeen) { uiState.cashSeen = game.cash; tools.cashChanged(); openBody()?.live?.(); }
    game.trains.forEach((train, k) => {
      if (train.lastEarned && train.lastEarned !== earnedBefore[k]) {
        const head = scene.trainHead(train.id);
        if (head) scene.floatText(head.x, head.y, `+${money(train.lastEarned.amount)}`);
      }
    });
    if (uiState.following != null) { const head = scene.trainHead(uiState.following); if (head) centreInSight(head.x, head.y); }
    for (const gameEvent of game.events.splice(0)) {
      if (gameEvent.kind === 'town') scene.growCity(gameEvent.cityId, gameEvent.tiles);
      else if (gameEvent.kind === 'industry') scene.openIndustry(game.world.industries[gameEvent.id]);
    }
    const sig = `${game.trackVersion}/${game.stations.length}/${game.stations.reduce((sum, station) => sum + station.owner, 0)}/${game.stations.reduce((sum, station) => sum + station.type.length, 0)}`;
    if (sig !== uiState.drawn) { uiState.drawn = sig; scene.redrawTrack(); scene.redrawStations(); }
    // a station in focus that has gone (its railroad dissolved): its square instead
    const gone = uiState.selected?.kind === 'station' && game.stations[uiState.selected.id];
    if (gone?.gone) select({ kind: 'tile', x: gone.x, y: gone.y });
    news.process();
    uiState.refresh -= dtReal;
    // the side panel needn't keep up with every frame: twice a second is plenty
    if (uiState.refresh <= 0 || uiState.dirty) {
      uiState.refresh = 0.5; uiState.dirty = false;
      renderLedger(); renderContext(); renderMini();
      openBody()?.live?.(); // (a dialog kept up to date as the game goes on)
    }
  }

  // Another language (chosen in the Game menu): what is on screen, and the names on the map, said again; the rest is said
  // anew whenever it is shown. The game itself holds no language (titles.js).
  function sayAgain() {
    nameFurniture();
    news.sayAgain();
    showOver();
    scene.renamePlaces(); scene.setFocus(uiState.selected);
    if (uiState.preview) scene.setPreview(uiState.preview); // (its price)
    $('#toast').className = '';
    renderLedger(); renderContext();
  }

  setTool('inspect');
  renderLedger(); // the date and cash at once, in the game's currency (not the page's placeholder)
  return { tick, destroy: () => { ac.abort(); clockSize.disconnect(); clearTimeout(toastTimer); closeModal(); closeHelp(); }, following: () => uiState.following, stopFollowing: () => (uiState.following = null) }; // (the last two for tests)
}
