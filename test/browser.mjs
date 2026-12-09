// Shared setup for the browser tests and screenshot scripts: Chrome, the built page, starting a game.
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';

mkdirSync('shots', { recursive: true }); // where scripts put their screenshots

export const PAGE = 'file://' + resolve(process.env.PAGE ?? 'dist/index.html');

// Headless Chrome with software WebGL; `args` adds flags for one script.
export const launch = (args = []) =>
  chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...args] });

// Collects uncaught page errors (and, with { console: true }, console errors) into the returned array.
export function collectErrors(page, { console: withConsole = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // (errors the game catches itself, reported as news, it also tells the console: errors.js)
  page.on('console', m => m.type() === 'error' && (withConsole || m.text().startsWith('[game error]')) && errors.push(m.text()));
  return errors;
}

// Waits until a game is running: the map generated and the loading screen gone.
// A game on screen, ready. (No town offers to buy shares in tests, unless one asks for them: window.__townOfferRoll.)
export const ready = async page => {
  await page.waitForFunction(() => window.__game && document.getElementById('loading').hidden, null, { timeout: 180000 }); // (Europe beside another heavy test can take over 90 s)
  await page.evaluate(() => { window.__townOfferRoll ??= 1; });
};

// A new game, started directly (past the title screen, which test/e2e/title*.mjs and gb.mjs go through);
// its map's variation fixed (`vary`), so a test plays the same map every run. Unless a test is about a real
// map (map: 'gb', 'us' or 'eu'), it plays on the small generated map (SMALL): quicker to draw.
export const SMALL = { seed: 'e2e', w: 100, h: 70 };
export async function startGame(page, { map = 'small', pause = true, vary = 'e2e' } = {}) {
  await page.waitForSelector('.intro', { timeout: 90000 });
  await page.evaluate(o => void window.__boot(o), map === 'small' ? SMALL : { map, vary });
  await ready(page);
  if (pause) await page.evaluate(() => document.querySelector('#speed [data-speed="0"]').click()); // (no waiting for the busy scene to settle)
}

// Closes up to `max` dialogs (news, reports...) one after another, waiting `wait` ms between them.
// (a Stop press slip over a dialog is let be: Later)
export const PRESS = '#stop-press:not([hidden]) [data-later]';
export async function closeModals(page, { max = 80, wait = 30, selector = '#modal:not([hidden]) [data-close]' } = {}) {
  for (let i = 0; i < max && (await page.locator(selector).count() || await page.locator(PRESS).count()); i++) {
    if (await page.locator(PRESS).count()) await page.click(PRESS, { noWaitAfter: true });
    else await page.click('#modal [data-close]', { noWaitAfter: true });
    await page.waitForTimeout(wait);
  }
}

// A click on a button of the game (not a dialog's) while the game runs: news may open a dialog over it at any moment,
// so close what is open and try again until the click lands.
export async function clickPast(page, selector, tries = 6, how = 'click') {
  for (let i = 0; ; i++) {
    await closeModals(page, { max: 20, wait: 30 });
    try { await page[how](selector, { timeout: 2500 }); return; } catch (e) { if (i >= tries) throw e; }
  }
}
// (the same, by touch)
export const tapPast = (page, selector, tries = 6) => clickPast(page, selector, tries, 'tap');

// A network of n stations of yours, laid directly (not through the UI): one at the first town, then each next town
// (more than 5 squares away) joined to the nearest one already served; the map drawn again. Plenty of cash. Their ids.
export function buildStations(page, n) {
  return page.evaluate(n => {
    const { game, api } = window.__game;
    game.cash = 1e8;
    const towns = game.world.cities, served = [towns[0]];
    api.placeStation(game, towns[0].x, towns[0].y);
    while (game.stations.length < n) {
      let best = null;
      for (const a of served) for (const c of towns) if (!served.includes(c)) { const d = Math.hypot(c.x - a.x, c.y - a.y); if (d > 5 && (!best || d < best.d)) best = { a, c, d }; }
      served.push(best.c);
      const path = api.findBuildPath(game.world, best.a, best.c);
      if (path && api.layTrack(game, path).ok) api.placeStation(game, best.c.x, best.c.y);
    }
    window.__game.scene.redrawTrack(); window.__game.scene.redrawStations();
    return game.stations.map(s => s.id);
  }, n);
}

// A working line laid directly (not through the UI): two towns `ranges` squares apart (the first range
// with a buildable pair wins), a station in each, track between and a train between them.
// With `zoom`, the map is centred on the first town. Returns both towns and the train's id.
export const buildLine = (page, { ranges = [[10, 16]], bigTown = false, cars = ['mail', 'passengers'], zoom = null } = {}) =>
  page.evaluate(({ ranges, bigTown, cars, zoom }) => {
    const { game, scene, api: m } = window.__game;
    const cs = game.world.cities;
    let pair;
    for (const [lo, hi] of ranges) for (const a of cs) for (const c of cs) {
      const d = Math.hypot(a.x - c.x, a.y - c.y);
      if (!pair && a !== c && (!bigTown || a.size >= 2) && d > lo && d < hi && m.findBuildPath(game.world, a, c)) pair = [a, c];
    }
    const [a, c] = pair;
    m.placeStation(game, a.x, a.y);
    m.layTrack(game, m.findBuildPath(game.world, a, c));
    m.placeStation(game, c.x, c.y);
    const train = m.buyTrain(game, m.availableLocos(game)[0].id, cars, [0, 1]).train;
    scene.redrawTrack(); scene.redrawStations();
    if (zoom) scene.centerOn((a.x + 0.5) * 32, (a.y + 0.5) * 32, zoom);
    const town = t => ({ x: t.x, y: t.y, name: t.name });
    return { a: town(a), c: town(c), train: train.id };
  }, { ranges, bigTown, cars, zoom });

// The train dialog's route-and-wagons control: a stop added (through its station box), a wagon added to stop k
// (through its picker); the plan as the dialog shows it: per stop its station and wagons.
export async function addStop(page, id) {
  await page.click('#modal [data-add-stop]');
  await page.click(`#modal [data-station-choice="${id}"]`);
}
export async function addWagon(page, k, type) {
  await page.click(`#modal [data-pick-wagon="${k}"]`);
  await page.click(`#modal [data-wagon-choice="${type}"]`);
}
// A wagon taken off at stop k: the i-th of its set (from the engine; by default the last, shown leftmost): clicked,
// it shows its name with a ×, and that takes it off.
export async function takeOff(page, k, i = null) {
  const sel = `#modal .plan-stop[data-k="${k}"] .train .w${i == null ? '' : `[data-i="${i}"]`}`;
  await page.click(`${sel} >> nth=0`);
  await page.click(`#modal .plan-stop[data-k="${k}"] .wagon-tag .wagon-x`);
}
// The route set to these stations from scratch (any stop already there removed first).
export async function setRoute(page, ids) {
  while (await page.locator('#modal .plan-stop').count()) {
    await page.click('#modal .plan-stop [data-pick-station]');
    await page.click('#modal .pick-pop .no-station');
  }
  for (const id of ids) await addStop(page, id);
}
export const planOnPage = page => page.$$eval('#modal .plan-stop', lis => lis.map(li => ({
  station: +li.dataset.station, wagons: li.dataset.wagons.split(',').filter(Boolean) })));

// The Trains pop-up (from the button under Cash): opens it and, given a train's id, picks that train.
export async function pickTrain(page, id) {
  await page.click('#trains-btn');
  await page.waitForSelector('#modal .trains-sheet');
  if (id !== undefined) await page.click(`#modal .train-list [data-train="${id}"]`);
}

// Where a map square is on the page now (its middle; with { corner: true }, its top-left corner), for clicks and taps.
export const tileOnScreen = (page, { x, y }, { corner = false } = {}) => page.evaluate(([x, y, k]) => {
  const { scene } = window.__game, v = scene.viewport(), r = scene.app.canvas.getBoundingClientRect(), S = 32;
  return { x: r.left + ((x + k) * S - v.x) * scene.view.z, y: r.top + ((y + k) * S - v.y) * scene.view.z };
}, [x, y, corner ? 0 : 0.5]);
// A click on a map square (the mouse moved there first, as a player's would be); a tap on one, by touch.
export async function clickTile(page, t, { wait = 150 } = {}) {
  const p = await tileOnScreen(page, t);
  await page.mouse.move(p.x, p.y, { steps: 3 });
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(wait);
}
export async function tapTile(page, t, { wait = 150 } = {}) {
  const p = await tileOnScreen(page, t);
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForTimeout(wait);
}
