// The game screen around the map: it puts the parts together (dialogs, news, the panel, what is in focus, the tools, the
// automatic save…: each in ./ui/), wires the toolbar, the clock and the keys to them, and runs it all, frame by frame (tick).
import { threatened } from './stocks.js';
import { fmtDate, advance, STATION_TYPES, trainById, daysPerSecond, GAME_SPEEDS } from './game.js';
import { focusOf } from './focus.js';
import { $, money } from './ui/common.js';
import { TOOLS, setFurniture, nameFurniture } from './ui/furniture.js';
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
import { createInFocus } from './ui/in-focus.js';
import { wirePageClicks } from './ui/page-clicks.js';
import { createMapTools } from './ui/map-tools.js';
import { createTrains } from './ui/trains.js';
import { createGameMenu } from './ui/game-menu.js';
import { deleteSave } from './save.js';
import { STORE } from './saves-ui.js';
import { say } from './lang/index.js';

export function createUI({ game, scene, terrain, onNewMap, onLoad }) {
  setFurniture(game.scenario);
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
  const sheet = bottomSheet(ac.signal);
  // (the panel, below, has the views of what is in focus; it needs the tools, and they what is in focus)
  const { select, follow, keepInSight, focusPlace, focusIsThing, openFocus, openStation } = createInFocus({ game, scene, st: uiState, sheet, setTool, openModal, closeModal, focusHTML: sel => focusHTML(sel) });
  const tools = createMapTools({ game, scene, st: uiState, toast, select, setTool, openStation, openFocus, showOffer });
  const { renderContext, trainStatus, focusHTML } = createPanel({ game, st: uiState, places, toolHTML: tools.toolHTML });
  const { openTrainList, confirmRetire } = createTrains({ game, st: uiState, openModal, closeModal, toast, places, trainStatus });
  const { openGameMenu, gameOver, overBanner } = createGameMenu({ game, scene, st: uiState, openModal, closeModal, onNewMap, onLoad, onLanguage: sayAgain });
  // the game-over banner: only for a game that is over (one loaded so, too)
  $('#over-banner').hidden = true;
  const showOver = () => { const overNews = game.over && game.news.findLast(item => item.kind === 'over'); if (overNews) overBanner(overNews); };
  showOver();
  const cancel = tools.cancel;
  // what the dialogs in ./ui/ need from the screen
  const ui = { game, openModal, closeModal, toast, renderLedger, select, setTool, linkPlaces };
  const openFinances = tab => showFinances(ui, tab);
  const news = createNews(ui, {
    st: uiState, scene, focusPlace, openFinances, openError: errors.openError, signal: ac.signal,
    onOver: item => { gameOver(item); overBanner(item); if (STORE) deleteSave(STORE, 'auto'); }, // (nothing left to continue)
  });
  const { openNewsLog } = news;
  // (a new train starts at your station in focus)
  const openTrainDialog = existing => showTrainDialog(ui, existing, { first: !existing && uiState.selected?.kind === 'station' ? uiState.selected.id : null });
  wirePageClicks({ game, scene, st: uiState, toast, select, setTool, focusPlace, closeModal, openTrainDialog, confirmRetire, cancel, signal: ac.signal });

  // ---------- toolbar ----------
  $('#tools').addEventListener('click', event => { const button = event.target.closest('[data-tool]'); if (button) setTool(button.dataset.tool); }, sig);

  $('#speed').addEventListener('click', event => { const button = event.target.closest('[data-speed]'); if (button) setSpeed(+button.dataset.speed); }, sig);
  $('#zoom-in').onclick = () => scene.zoomBy(1.4);
  $('#zoom-out').onclick = () => scene.zoomBy(1 / 1.4);
  $('#finance-btn').onclick = () => openFinances();
  // where the clock bar ends: dialogs open below it, so it stays in reach over them (style.css)
  const clockBottom = () => document.documentElement.style.setProperty('--clock-bottom', `${Math.ceil($('.clock').getBoundingClientRect().bottom)}px`);
  const clockSize = new ResizeObserver(clockBottom);
  clockSize.observe($('.clock'));
  window.addEventListener('resize', clockBottom, sig);
  $('#date').onclick = openNewsLog;
  $('#news-btn').onclick = openNewsLog;
  $('#trains-btn').onclick = () => openTrainList();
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

  // ---------- the map and the keys ----------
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
    keepInSight();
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
