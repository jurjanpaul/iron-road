import '@fontsource/playfair-display/latin-700.css';
import '@fontsource/playfair-display/latin-900.css';
import '@fontsource/playfair-display/latin-400-italic.css';
import '@fontsource/eb-garamond/latin-400.css';
import '@fontsource/eb-garamond/latin-600.css';
import '@fontsource/eb-garamond/latin-400-italic.css';
import './style.css';
import { countMemory, held } from './gpu-memory.js';
import * as api from './game.js';
import { createGame, advance } from './game.js';
import { rememberFresh } from './save.js';
import { findBuildPath, routeVia } from './track.js';
import { addRival, dissolveRival } from './rivals.js';
import { offerPriority } from './priority.js';
import { tilePieces } from './trackshape.js';
import { samplePiece } from './render/geometry.js';
import { bakeTerrain } from './render/terrain.js';
import { bakeScale, limitedDevice } from './render/chunks.js';
import { createScene, S } from './render/scene.js';
import { createUI } from './ui.js';
import { showTitle } from './title.js';
import { languageIn, speak, pretend, say } from './lang/index.js';

// Safari on iPhone and iPad zooms the page on a pinch whatever the page says (the viewport tag, touch-action): its own
// gesture events, cancelled, keep the game's furniture at its size. (The map's pinch is made of touch events: untouched.)
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, event => event.preventDefault(), { passive: false });
import { marketHistory } from './stocks.js';
import { takeoverSummary, takeOver } from './takeover.js';

countMemory(); // (before the graphics start: see gpu-memory.js)
try { for (const key of ['ironhorse:diag', 'ironhorse:diag-crash']) localStorage.removeItem(key); } catch {} // (the crash log of earlier versions)

// Only the tests (the page opened with ?test) get the running game in the console (window.__game) and a way to
// start one directly (window.__boot): as players get it, the game can't be changed from the console (cash, say).
const TESTING = new URLSearchParams(location.search).has('test');
// The language, from the address: ?lang=nl (src/lang)
speak(languageIn(location.search));
if (TESTING && new URLSearchParams(location.search).get('lang') === 'xx') pretend(); // (to find words that are in no catalogue)
document.documentElement.lang = languageIn(location.search);
document.title = say('page.title');
document.querySelector('#loading p').textContent = say('bar.loading');
let current = null;
const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));

// Leave the current game (if any): its interface, its scene and the canvas go.
function teardown() {
  if (!current) return;
  current.ui.destroy();
  current.scene.app.destroy(true, { children: true, texture: true });
  document.getElementById('stage').innerHTML = '';
  current = null;
  if (TESTING) window.__game = undefined;
}

// The title screen; the land is surveyed only after Begin (or when a saved game is continued).
function title(choice = {}) {
  teardown();
  document.body.classList.add('on-title');
  showTitle({ ...choice, onBegin: opts => boot(opts), onLoad: game => boot({ game }) });
}

async function boot({ map = 'gb', vary, company, game: saved, seed, w, h } = {}) {
  const loading = document.getElementById('loading'), label = loading.querySelector('p');
  loading.hidden = false;
  await nextFrame();
  teardown();
  document.body.classList.remove('on-title');
  const game = saved ?? createGame(seed ? { seed, w, h, company } : { map, vary, company }); // (seed: tests' small map)
  if (!saved) rememberFresh(game.worldSpec, game.world);
  // on a phone or tablet, a map too big for its memory is drawn coarser (Europe at half resolution)
  const scale = bakeScale({ w: game.world.w, h: game.world.h, S, limited: limitedDevice() });
  const terrain = await bakeTerrain(game.world, S, frac => (label.textContent = say('bar.loadingPart', { percent: Math.round(frac * 100) })), { k: scale });
  label.textContent = say('bar.loading');
  const host = document.getElementById('stage');
  host.innerHTML = '';
  const scene = await createScene(host, game, terrain, { antialias: !limitedDevice() });
  const ui = createUI({ game, scene, terrain, onNewMap: opts => title(opts), onLoad: game => boot({ game }) });
  if (game.view) scene.centerOn(game.view.cx, game.view.cy, game.view.z); // where the player was looking
  scene.app.ticker.add(ticker => ui.tick(Math.min(0.1, ticker.deltaMS / 1000)));
  current = { game, scene, ui, terrain };
  if (TESTING) window.__game = { ...current, advance, held, api: { ...api, offerPriority, findBuildPath, routeVia, tilePieces, samplePiece, addRival, dissolveRival, takeoverSummary, marketHistory, takeOver } };
  if (TESTING) { window.__game.scene.W = scene.W; window.__game.scene.H = scene.H; } // handy for tests
  loading.hidden = true;
}

await Promise.all(['700 20px "Playfair Display"', '900 20px "Playfair Display"', '600 16px "EB Garamond"', '400 16px "EB Garamond"']
  .map(font => document.fonts.load(font).catch(() => null)));
document.getElementById('loading').hidden = true;
// (tests start a game directly, past the title screen: a real map with a fixed variation, or the small
// generated map: window.__boot({ map, vary }) or window.__boot({ seed, w, h }))
if (TESTING) window.__boot = opts => { const modal = document.getElementById('modal'); modal.hidden = true; modal.innerHTML = ''; return boot(opts); }; // (the title closed, as Begin does)
title();
