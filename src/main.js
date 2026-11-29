import '@fontsource/playfair-display/latin-700.css';
import '@fontsource/playfair-display/latin-900.css';
import '@fontsource/playfair-display/latin-400-italic.css';
import '@fontsource/eb-garamond/latin-400.css';
import '@fontsource/eb-garamond/latin-600.css';
import '@fontsource/eb-garamond/latin-400-italic.css';
import './style.css';
import { countMemory, previousCrash, lastCrash, startLog, logEvent, frameTaken, held } from './diag.js';
import * as api from './game.js';
import { createGame, advance } from './game.js';
import { rememberFresh } from './save.js';
import { findBuildPath, routeVia } from './track.js';
import { addRival } from './rivals.js';
import { tilePieces } from './trackshape.js';
import { samplePiece } from './render/geometry.js';
import { bakeTerrain } from './render/terrain.js';
import { bakeScale, limitedDevice } from './render/chunks.js';
import { createScene, S } from './render/scene.js';
import { createUI } from './ui.js';
import { showTitle } from './title.js';
import { takeoverSummary, marketHistory, takeOver } from './stocks.js';

countMemory(); // (before the graphics start: see diag.js)
previousCrash(); // the last game's log kept, if its page was killed (shown on the title screen until dismissed)

let current = null;
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

// a game's numbers for the crash log (diag.js): its size and crowding, and what is drawn
function noted(game, scene) {
  const w = game.world;
  let track = 0, objects = 0;
  for (let i = 0; i < w.track.length; i++) if (w.track[i]) track++;
  const walk = o => { objects++; for (const c of o.children ?? []) walk(c); };
  walk(scene.app.stage);
  return {
    map: game.scenario.id, date: `${game.date.month + 1}/${game.date.year}`, track, townSquares: w.cities.reduce((n, c) => n + c.tiles.length, 0),
    stations: game.stations.length, trains: game.trains.length, rivals: game.rivals.length, objects,
    zoom: Math.round(scene.view.z * 100) / 100, hidden: document.visibilityState === 'hidden',
  };
}

// Leave the current game (if any): its interface, its scene and the canvas go.
function teardown() {
  if (!current) return;
  current.ui.destroy();
  current.scene.app.destroy(true, { children: true, texture: true });
  document.getElementById('stage').innerHTML = '';
  current = null;
  window.__game = undefined;
}

// The title screen; the land is surveyed only after Begin (or when a saved game is continued).
function title(choice = {}) {
  teardown();
  document.body.classList.add('on-title');
  showTitle({ ...choice, crash: lastCrash(), onBegin: opts => boot(opts), onLoad: g => boot({ game: g }) });
}

async function boot({ map = 'gb', vary, company, game: saved, seed, w, h } = {}) {
  const loading = document.getElementById('loading');
  loading.hidden = false;
  await nextFrame();
  teardown();
  document.body.classList.remove('on-title');
  const game = saved ?? createGame(seed ? { seed, w, h, company } : { map, vary, company }); // (seed: tests' small map)
  if (!saved) rememberFresh(game.worldSpec, game.world);
  const label = loading.querySelector('p');
  // on a phone or tablet, a map too big for its memory is drawn coarser (Europe at half resolution)
  const k = bakeScale({ w: game.world.w, h: game.world.h, S, limited: limitedDevice() });
  const terrain = await bakeTerrain(game.world, S, f => (label.textContent = `Surveying the land… ${Math.round(f * 100)}%`), { k });
  label.textContent = 'Surveying the land…';
  const host = document.getElementById('stage');
  host.innerHTML = '';
  const scene = await createScene(host, game, terrain, { antialias: !limitedDevice() });
  const ui = createUI({ game, scene, terrain, onNewMap: opts => title(opts), onLoad: g => boot({ game: g }) });
  if (game.view) scene.centerOn(game.view.cx, game.view.cy, game.view.z); // where the player was looking
  scene.app.ticker.add(t => { frameTaken(t.deltaMS); ui.tick(Math.min(0.1, t.deltaMS / 1000)); });
  scene.app.canvas.addEventListener('webglcontextlost', () => logEvent('graphics', 'context lost'));
  scene.app.canvas.addEventListener('webglcontextrestored', () => logEvent('graphics', 'context restored'));
  startLog(() => noted(game, scene));
  logEvent('game', `${saved ? 'continued' : 'new'}: ${game.scenario.id}, ${game.company}, ${game.world.w}×${game.world.h}, landscape at ${k}`);
  current = { game, scene, ui, terrain };
  window.__game = { ...current, advance, held, api: { ...api, findBuildPath, routeVia, tilePieces, samplePiece, addRival, takeoverSummary, marketHistory, takeOver } };
  window.__game.scene.W = scene.W; window.__game.scene.H = scene.H; // handy for tests and tinkering
  loading.hidden = true;
}

await Promise.all(['700 20px "Playfair Display"', '900 20px "Playfair Display"', '600 16px "EB Garamond"', '400 16px "EB Garamond"']
  .map(f => document.fonts.load(f).catch(() => null)));
document.getElementById('loading').hidden = true;
// (tests start a game directly, past the title screen: a real map with a fixed variation, or the small
// generated map: window.__boot({ map, vary }) or window.__boot({ seed, w, h }))
window.__boot = opts => { const m = document.getElementById('modal'); m.hidden = true; m.innerHTML = ''; return boot(opts); }; // (the title closed, as Begin does)
title();
