// Shared setup for the browser tests and screenshot scripts: Chrome, the built page, starting a game.
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';

mkdirSync('shots', { recursive: true }); // where scripts put their screenshots

// (with ?test: the game open to the tests, window.__game and window.__boot; see src/main.js)
export const PAGE = 'file://' + resolve(process.env.PAGE ?? 'dist/index.html') + '?test';

// Headless Chrome with software WebGL; `args` adds flags for one script.
export const launch = (args = []) => start(['--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...args]);
const start = args => chromium.launch({ executablePath: '/usr/bin/google-chrome', args });
// (and one with no graphics card, nor one imitated: no WebGL, no WebGPU)
export const launchWithoutGpu = () => start(['--disable-gpu', '--disable-software-rasterizer', '--disable-3d-apis']);

// The phones the tests hold: an ordinary one and a small one, or one of another size or sharpness.
export const aPhone = ({ width = 390, height = 844, scale = 2 } = {}) => ({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: true, hasTouch: true });
export const PHONE = aPhone(), SMALL_PHONE = aPhone({ width: 375, height: 667 });

// Collects uncaught page errors (and, with { console: true }, console errors) into the returned array.
export function collectErrors(page, { console: withConsole = false } = {}) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // (errors the game catches itself, reported as news, it also tells the console: errors.js)
  page.on('console', message => message.type() === 'error' && (withConsole || message.text().startsWith('[game error]')) && errors.push(message.text()));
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
  await page.evaluate(options => void window.__boot(options), map === 'small' ? SMALL : { map, vary });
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
    try { await page[how](selector, { timeout: 2500 }); return; } catch (error) { if (i >= tries) throw error; }
  }
}
// (the same, by touch)
export const tapPast = (page, selector, tries = 6) => clickPast(page, selector, tries, 'tap');

// A network of `count` stations of yours, laid directly (not through the UI): one at the first town, then each next town
// (more than 5 squares away) joined to the nearest one already served; the map drawn again. Plenty of cash. Their ids.
export function buildStations(page, count) {
  return page.evaluate(count => {
    const { game, api } = window.__game;
    game.cash = 1e8;
    const towns = game.world.cities, served = [towns[0]];
    api.placeStation(game, towns[0].x, towns[0].y);
    while (game.stations.length < count) {
      let best = null;
      for (const from of served) for (const town of towns) if (!served.includes(town)) { const distance = Math.hypot(town.x - from.x, town.y - from.y); if (distance > 5 && (!best || distance < best.distance)) best = { from, town, distance }; }
      served.push(best.town);
      const path = api.findBuildPath(game.world, best.from, best.town);
      if (path && api.layTrack(game, path).ok) api.placeStation(game, best.town.x, best.town.y);
    }
    window.__game.scene.redrawTrack(); window.__game.scene.redrawStations();
    return game.stations.map(station => station.id);
  }, count);
}

// A working line laid directly (not through the UI): two towns `ranges` squares apart (the first range
// with a buildable pair wins), a station in each, track between and a train between them.
// With `zoom`, the map is centred on the first town. Returns both towns and the train's id.
export const buildLine = (page, { ranges = [[10, 16]], bigTown = false, cars = ['mail', 'passengers'], zoom = null } = {}) =>
  page.evaluate(({ ranges, bigTown, cars, zoom }) => {
    const { game, scene, api } = window.__game;
    const cs = game.world.cities;
    let pair;
    for (const [lo, hi] of ranges) for (const first of cs) for (const second of cs) {
      const distance = Math.hypot(first.x - second.x, first.y - second.y);
      if (!pair && first !== second && (!bigTown || first.size >= 2) && distance > lo && distance < hi && api.findBuildPath(game.world, first, second)) pair = [first, second];
    }
    const [first, second] = pair;
    api.placeStation(game, first.x, first.y);
    api.layTrack(game, api.findBuildPath(game.world, first, second));
    api.placeStation(game, second.x, second.y);
    const train = api.buyTrain(game, api.availableLocos(game)[0].id, cars, [0, 1]).train;
    scene.redrawTrack(); scene.redrawStations();
    if (zoom) scene.centerOn((first.x + 0.5) * 32, (first.y + 0.5) * 32, zoom);
    const town = city => ({ x: city.x, y: city.y, name: city.name });
    return { from: town(first), to: town(second), train: train.id };
  }, { ranges, bigTown, cars, zoom });

// The train dialog's route-and-wagons control: a stop added (through its station box), a wagon added to the stop at
// `stopIndex` (through its picker); the plan as the dialog shows it: per stop its station and wagons.
export async function addStop(page, id) {
  await page.click('#modal [data-add-stop]');
  await page.click(`#modal [data-station-choice="${id}"]`);
}
export async function addWagon(page, stopIndex, type) {
  await page.click(`#modal [data-pick-wagon="${stopIndex}"]`);
  await page.click(`#modal [data-wagon-choice="${type}"]`);
}
// A wagon taken off at the stop at `stopIndex`: the `wagonIndex`-th of its set (from the engine; by default the last, shown leftmost): clicked,
// it shows its name with a ×, and that takes it off.
export async function takeOff(page, stopIndex, wagonIndex = null) {
  const sel = `#modal .plan-stop[data-k="${stopIndex}"] .train .w${wagonIndex == null ? '' : `[data-i="${wagonIndex}"]`}`;
  await page.click(`${sel} >> nth=0`);
  await page.click(`#modal .plan-stop[data-k="${stopIndex}"] .wagon-tag .wagon-x`);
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
  if (id === undefined) return;
  await page.click(`#modal .train-list [data-train="${id}"]`);
  // (then in focus: the panel shows it once drawn again, a frame later)
  await page.waitForFunction(id => document.getElementById('focus-kind').textContent === 'Train'
    && document.getElementById('focus-name').textContent === window.__game.game.trains.find(train => train.id === id)?.name, id);
}

// Where a map square is on the page now (its middle; with { corner: true }, its top-left corner), for clicks and taps.
export const tileOnScreen = (page, { x, y }, { corner = false } = {}) => page.evaluate(([x, y, offset]) => {
  const { scene } = window.__game, view = scene.viewport(), rect = scene.app.canvas.getBoundingClientRect(), TILE = 32;
  return { x: rect.left + ((x + offset) * TILE - view.x) * scene.view.z, y: rect.top + ((y + offset) * TILE - view.y) * scene.view.z };
}, [x, y, corner ? 0 : 0.5]);
// The map scrolled until a square is in the middle of the screen (and zoomed).
export const centreOnTile = (page, { x, y }, zoom) => page.evaluate(([x, y, zoom]) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, zoom), [x, y, zoom]);
// A click on a map square (the mouse moved there first, as a player's would be); a tap on one, by touch.
export async function clickTile(page, tile, { wait = 150 } = {}) {
  const point = await tileOnScreen(page, tile);
  await page.mouse.move(point.x, point.y, { steps: 3 });
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(wait);
}
export async function tapTile(page, tile, { wait = 150 } = {}) {
  const point = await tileOnScreen(page, tile);
  await page.touchscreen.tap(point.x, point.y);
  await page.waitForTimeout(wait);
}
