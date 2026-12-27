// Takes the help's screenshots: plays a few staged games in the built page (npm run build first) and writes
// help/img/<name>.webp. Run again after the look of the game changes: node scripts/help-shots.mjs [names…]
// (with names, only those pictures); and, for the pictures of the Help in another language (help/nl/img):
// node scripts/help-shots.mjs --lang=nl [names…]. Staged with the game's own functions (window.__game.api), as the tests do.
import { writeFileSync } from 'node:fs';
import { PAGE as ENGLISH, launch, startGame, closeModals, clickPast } from '../test/browser.mjs';
import { HELP } from './help-bundle.mjs';

const lang = process.argv.find(arg => arg.startsWith('--lang='))?.slice(7) ?? 'en', { dir } = HELP.find(({ tag }) => tag === lang);
const PAGE = lang === 'en' ? ENGLISH : `${ENGLISH}&lang=${lang}`;
const only = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
const want = name => !only.length || only.includes(name);
const b = await launch();
const S = 32;

// a picture of the page (or of `el`, or a `clip`), as WebP, at most `max` pixels wide
async function shot(p, name, { el, clip, max = 1100, q = 0.8 } = {}) {
  if (!want(name)) return;
  await p.waitForTimeout(250);
  if (el && !(await p.locator(el).first().isVisible())) return console.log(`${name}: ${el} not in view, skipped`);
  // a dialog taller than the window: make the window tall enough for all of it (it would scroll, and show cut off)
  const vp = p.viewportSize(), need = el ? await p.locator(el).first().evaluate(e => Math.ceil(e.getBoundingClientRect().height) + 80) : 0;
  if (need > vp.height) { await p.setViewportSize({ width: vp.width, height: need }); await p.waitForTimeout(300); }
  const png = el ? await p.locator(el).first().screenshot() : await p.screenshot(clip ? { clip } : {});
  if (need > vp.height) { await p.setViewportSize(vp); await p.waitForTimeout(200); }
  const webp = await p.evaluate(async ([b64, max, q]) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const k = Math.min(1, max / img.width), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, c.width, c.height);
    return [c.toDataURL('image/webp', q).split(',')[1], c.width, c.height];
  }, [png.toString('base64'), max, q]);
  writeFileSync(`${dir}/img/${name}.webp`, Buffer.from(webp[0], 'base64'));
  console.log(`${name}.webp ${webp[1]}×${webp[2]} ${(Buffer.from(webp[0], 'base64').length / 1024).toFixed(0)} KB`);
}
// where a square is on screen, the map centred on a square, a click on a square
const at = (p, x, y) => p.evaluate(([x, y]) => { const { scene } = window.__game, v = scene.viewport(); return { x: ((x + 0.5) * 32 - v.x) * scene.view.z, y: ((y + 0.5) * 32 - v.y) * scene.view.z }; }, [x, y]);
const centre = async (p, x, y, z) => { await p.evaluate(([x, y, z]) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, z), [x, y, z]); await p.waitForTimeout(700); };
const hoverTile = async (p, x, y) => { const s = await at(p, x, y); await p.mouse.move(s.x, s.y); await p.waitForTimeout(300); };
const clickTile = async (p, x, y) => { const s = await at(p, x, y); await p.mouse.click(s.x, s.y); await p.waitForTimeout(300); };
// the side panel's view of what is in focus, whole (the window made tall for it a moment)
async function panel(p, name) {
  if (!want(name)) return;
  await p.setViewportSize({ width: 1280, height: 1700 });
  await p.waitForTimeout(400);
  // the folder: its tab (what is in focus, the cash beside it) and the details below it
  const side = await p.locator('#side').boundingBox(), tab = await p.locator('#side .ledger').boundingBox(), ctx = await p.locator('#context').boundingBox();
  await shot(p, name, { clip: { x: side.x, y: tab.y, width: side.width, height: ctx.y + ctx.height - tab.y + 22 }, max: 400 });
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.waitForTimeout(300);
}
const run = (p, days) => p.evaluate(d => window.__game.advance(window.__game.game, d), days);
const town = (p, name) => p.evaluate(n => { const c = window.__game.game.world.cities.find(c => c.title.town === n); return { x: c.x, y: c.y, id: c.id }; }, name);
const closeAll = p => closeModals(p, { max: 200, wait: 20 });

// ---------- 1. the title screen ----------
let p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto(PAGE);
await p.waitForSelector('.intro');
await p.waitForTimeout(600);
await shot(p, 'title', { el: '.intro-sheet', max: 700 });

// ---------- 2. a railroad in Lancashire and Yorkshire (Great Britain) ----------
await startGame(p, { map: 'gb', vary: 'help' });
await closeAll(p);
const net = await p.evaluate(() => {
  const { game, scene, api: m } = window.__game, w = game.world;
  const city = n => w.cities.find(c => c.title.town === n);
  const [liv, man, leeds, shef] = ['Liverpool', 'Manchester', 'Leeds', 'Sheffield'].map(city);
  // a station on the square, or the nearest one it can go on
  const station = c => {
    for (let r = 0; r < 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const res = m.placeStation(game, c.x + dx, c.y + dy);
      if (res.ok) return res.station;
    }
    throw new Error(`no station near ${c.x},${c.y}`);
  };
  const link = (a, c) => m.layTrack(game, m.findBuildPath(w, a, c, 0, { reuse: true }));
  const sL = station(liv); link(liv, man); const sM = station(man); link(man, leeds); const sE = station(leeds);
  m.upgradeStation(game, sM.id, 0); m.upgradeStation(game, sL.id, 0);
  // a coal pit near Wigan or the Yorkshire field, and Sheffield's ironworks
  const pit = w.industries.filter(i => i.type === 'coalmine').sort((a, b) => Math.hypot(a.x - shef.x, a.y - shef.y) - Math.hypot(b.x - shef.x, b.y - shef.y))[0];
  const mill = w.industries.filter(i => i.type === 'steelmill').sort((a, b) => Math.hypot(a.x - shef.x, a.y - shef.y) - Math.hypot(b.x - shef.x, b.y - shef.y))[0];
  const site = { x: pit.x + 1, y: pit.y };
  link(sM, site); const sP = station(site); // (a station goes on your own track)
  link(sP, shef); const sS = station(shef);
  const loco = m.availableLocos(game)[0].id;
  const buy = (cars, stops) => { const r = m.buyTrain(game, loco, cars, stops); if (!r.ok) throw new Error(r.error); return r.train; };
  game.cash += 1e6;
  const t1 = buy(['mail', 'passengers', 'passengers'], [sL.id, sM.id]);
  const t2 = buy(['passengers', 'passengers', 'mail'], [sM.id, sE.id]);
  const t3 = buy(['coal', 'coal', 'coal'], [sP.id, sS.id]);
  scene.redrawTrack(); scene.redrawStations();
  const xy = s => ({ x: s.x, y: s.y, id: s.id });
  return { liv: xy(sL), man: xy(sM), leeds: xy(sE), pit: xy(sP), shef: xy(sS), pitInd: { x: pit.x, y: pit.y }, mill: { x: mill.x, y: mill.y }, trains: [t1.id, t2.id, t3.id] };
});
await run(p, 75);
await closeAll(p);
// the whole screen, the network in view
await centre(p, (net.liv.x + net.leeds.x) / 2, (net.liv.y + net.shef.y) / 2, 0.9);
await shot(p, 'overview', { max: 1280, q: 0.78 });
await shot(p, 'ticker', { clip: { x: 0, y: 630, width: 420, height: 170 }, max: 420 });
await shot(p, 'top-bar', { el: '.hud.clock', max: 700 });
await shot(p, 'ledger', { el: '#side .ledger', max: 400 });
await shot(p, 'minimap', { el: '#minimap', max: 400 });
await shot(p, 'tools', { el: '#tools', max: 400 });
// a train in focus, followed
await clickPast(p, '#trains-btn'); // (news may come meanwhile)
await p.waitForSelector('#modal .trains-sheet');
await shot(p, 'trains-list', { el: '#modal .sheet', max: 760 });
await p.click(`#modal .train-list [data-train="${net.trains[0]}"]`);
await p.waitForTimeout(1500);
await shot(p, 'train-map', { clip: { x: 220, y: 160, width: 640, height: 440 }, max: 640 });
await panel(p, 'train-panel');
await p.click('#side [data-edit]');
await p.waitForSelector('.buy [data-buy]');
await shot(p, 'refit', { el: '#modal .sheet', max: 760 });
await p.click('#modal [data-close]');
// a station in focus
await p.keyboard.press('i');
await centre(p, net.man.x, net.man.y, 1.6);
await clickTile(p, net.man.x, net.man.y);
await p.waitForTimeout(500);
await panel(p, 'station-panel');
await shot(p, 'station-map', { clip: { x: 160, y: 120, width: 640, height: 480 }, max: 640 });
// industries: the ironworks, and a chain
await centre(p, net.mill.x, net.mill.y, 1.8);
await clickTile(p, net.mill.x, net.mill.y); // (in focus: named)
await p.waitForTimeout(400);
await shot(p, 'steel-mill', { clip: { x: 170, y: 140, width: 620, height: 460 }, max: 620 });
// a chain: cotton landed at Liverpool for the mills of Lancashire, and a mill's panel
const cottonMill = await p.evaluate(() => { const w = window.__game.game.world; const i = w.industries.find(i => i.type === 'textilemill' && i.title.town === 'Oldham') ?? w.industries.find(i => i.type === 'textilemill'); return { x: i.x, y: i.y }; });
const port = await p.evaluate(() => { const i = window.__game.game.world.industries.find(i => i.type === 'port'); return { x: i.x, y: i.y }; });
await centre(p, Math.round((cottonMill.x + port.x) / 2), Math.round((cottonMill.y + port.y) / 2), 1.25);
await clickTile(p, port.x, port.y); // (in focus: named)
await p.waitForTimeout(400);
await shot(p, 'cotton', { clip: { x: 120, y: 110, width: 700, height: 520 }, max: 620 });
await p.keyboard.press('i');
await centre(p, cottonMill.x, cottonMill.y, 1.6);
await clickTile(p, cottonMill.x, cottonMill.y);
await panel(p, 'mill-panel');
// a town close up
await centre(p, net.leeds.x, net.leeds.y, 2.2);
await shot(p, 'town', { clip: { x: 170, y: 140, width: 620, height: 460 }, max: 620 });

// building: a new station's site, a surveyed route (yellow; red when too dear), the track tool's panel
const york = await town(p, 'York');
await p.keyboard.press('t');
await centre(p, (net.leeds.x + york.x) / 2, (net.leeds.y + york.y) / 2, 1.1);
await clickTile(p, net.leeds.x, net.leeds.y);
await hoverTile(p, york.x, york.y);
await shot(p, 'track-preview', { clip: { x: 120, y: 100, width: 760, height: 560 }, max: 760 });
await panel(p, 'track-tool');
const cash = await p.evaluate(() => window.__game.game.cash);
await p.evaluate(() => (window.__game.game.cash = 20000));
await hoverTile(p, york.x + 1, york.y);
await p.waitForTimeout(400);
await shot(p, 'track-red', { clip: { x: 120, y: 100, width: 760, height: 560 }, max: 760 });
await p.evaluate(c => (window.__game.game.cash = c), cash);
await p.waitForTimeout(400);
await clickTile(p, york.x, york.y); // built
await p.keyboard.press('Escape');
await centre(p, (net.leeds.x + york.x) / 2, (net.leeds.y + york.y) / 2, 1.6);
await shot(p, 'track-built', { clip: { x: 160, y: 120, width: 640, height: 480 }, max: 640 });
// a station's site at the end of the new line: its area, and what it would supply and accept
await p.keyboard.press('s');
await centre(p, york.x, york.y, 1.4);
const onLine = await p.evaluate(([x, y]) => { const w = window.__game.game.world; let best; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const i = (y + dy) * w.w + x + dx; if (w.trackOwner[i] === 0 && !w.river[i] && (!best || Math.abs(dx) + Math.abs(dy) < best.d)) best = { x: x + dx, y: y + dy, d: Math.abs(dx) + Math.abs(dy) }; } return best; }, [york.x, york.y]);
await hoverTile(p, onLine.x, onLine.y);
await shot(p, 'station-site', { clip: { x: 170, y: 120, width: 640, height: 480 }, max: 640 });
await panel(p, 'station-tool');
await p.keyboard.press('Escape');
// the Pennine crossing: curves and bridges
await centre(p, (net.man.x + net.leeds.x) / 2, (net.man.y + net.leeds.y) / 2, 1.5);
await shot(p, 'track-curves', { clip: { x: 160, y: 120, width: 640, height: 480 }, max: 640 });
// removing track
await p.keyboard.press('r');
await hoverTile(p, Math.round((net.leeds.x + york.x) / 2), Math.round((net.leeds.y + york.y) / 2));
await panel(p, 'remove-tool');
await p.keyboard.press('Escape');
await p.keyboard.press('i');

// Buy a Train, and a refit
await p.keyboard.press('b');
await p.waitForSelector('.buy [data-buy]');
await shot(p, 'buy-train', { el: '#modal .sheet', max: 760 });
while (await p.locator('#modal .plan-stop').count()) { await p.click('#modal .plan-stop [data-pick-station]'); await p.click('#modal .pick-pop .no-station'); }
for (const name of ['Liverpool', 'Manchester', 'Leeds', 'Manchester']) {
  await p.click('#modal [data-add-stop]');
  await p.click(`#modal [data-station-choice]:has-text("${name}")`);
}
await p.click('#modal [data-pick-wagon="2"]');
await shot(p, 'buy-wagons', { el: '#modal .sheet', max: 760 });
await p.click('#modal [data-wagon-choice="coal"]');
await shot(p, 'buy-route', { el: '#modal .sheet', max: 760 });
await p.click('#modal [data-pick-station="1"]');
await shot(p, 'buy-stations', { el: '#modal .sheet', max: 760 });
await p.click('#modal [data-pick-close]');
await p.click('#modal [data-close]');

// the money: Finances, a year's report, the stock market (some years on, with rivals)
await p.click('#finance-btn');
await shot(p, 'finances', { el: '#modal .sheet', max: 760 });
await p.click('#modal [data-close]');
await p.evaluate(() => { const { game } = window.__game; window.__game.advance(game, 360 - (game.day % 360) + 2); });
for (let i = 0; i < 60; i++) { // the news that came: close until the year's report
  await p.waitForTimeout(150);
  if (await p.locator('#modal .masthead .company').count()) break;
  if (await p.locator('#modal:not([hidden]) [data-close]').count()) await p.click('#modal [data-close]');
}
await shot(p, 'annual-report', { el: '#modal .sheet', max: 760 });
await closeAll(p);
await run(p, 360 * 3);
await closeAll(p); // (the news that came meanwhile)
if (want('news')) { // one front page, told again: a rival's arrival (the chapter on the news says which)
  await p.evaluate(() => { const { news } = window.__game.game, item = news.find(each => each.text === 'rival.chartered' && /Western Valleys/.test(each.headline)); news.push(Object.assign(Object.create(Object.getPrototypeOf(item)), item)); });
  await p.waitForSelector('#modal .headline');
  await shot(p, 'news', { el: '#modal .sheet', max: 760 });
  await p.evaluate(() => window.__game.game.news.pop());
  await closeAll(p);
}
await p.click('#news-btn');
await shot(p, 'news-list', { el: '#modal .sheet', max: 760 });
await closeAll(p);
await p.click('#finance-btn');
await p.click('[data-tab="stocks"]');
await shot(p, 'stocks', { el: '#modal .sheet', max: 760 });
await p.click('#modal [data-close]');
// a rival's line on the map, and its station in focus
const riv = await p.evaluate(() => { const { game } = window.__game, s = game.stations.find(s => s.owner !== 0); return s && { x: s.x, y: s.y }; });
if (riv) {
  await centre(p, riv.x, riv.y, 1.3);
  await clickTile(p, riv.x, riv.y);
  await shot(p, 'rival-map', { clip: { x: 160, y: 120, width: 640, height: 480 }, max: 640 });
  await panel(p, 'rival-panel');
}
// control of a rival: Operate, and the takeover question
await p.evaluate(() => { const { game } = window.__game, r = game.rivals[0], s = r.stock; s.holders['0'] = Math.ceil(s.shares * 0.55 / 10000) * 10000; game.cash += 2e6; });
await p.click('#finance-btn');
await p.click('[data-tab="stocks"]');
await p.click(`#modal [data-operate]`);
await shot(p, 'operate', { el: '#modal .sheet', max: 760 });
await p.click('#modal [data-op-back]');
await p.click('#modal [data-take]');
await shot(p, 'takeover', { el: '#modal .sheet', max: 760 });
await p.click('#modal [data-close]');
// the Game menu
await p.click('#game-btn');
await shot(p, 'game-menu', { el: '#modal .sheet', max: 760 });
await p.click('#modal [data-close]');
// a train arriving: the revenue rising from it
await p.close();

// ---------- 3. the four maps, from afar ----------
for (const [map, name] of [['gb', 'map-gb'], ['us', 'map-us'], ['eu', 'map-eu'], ['nl', 'map-nl']]) {
  if (!want(name)) continue;
  p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto(PAGE);
  await startGame(p, { map, vary: 'help' });
  await closeAll(p);
  await p.evaluate(() => { const { scene, game } = window.__game; scene.centerOn(game.world.w * 16, game.world.h * 16, 0.05); });
  await p.waitForTimeout(1500);
  await shot(p, name, { max: 1000, q: 0.75 });
  await p.close();
}

// ---------- 4. on a phone: the panel below, steering track with the finger ----------
p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
await p.goto(PAGE);
await startGame(p, { map: 'gb', vary: 'help' });
await closeAll(p);
const ph = await p.evaluate(() => {
  const { game, scene, api: m } = window.__game, w = game.world;
  const [a, c] = ['Leeds', 'York'].map(n => w.cities.find(x => x.title.town === n));
  m.placeStation(game, a.x, a.y);
  scene.redrawStations();
  return { a: { x: a.x, y: a.y }, c: { x: c.x, y: c.y } };
});
await centre(p, (ph.a.x + ph.c.x) / 2, (ph.a.y + ph.c.y) / 2 + 2, 1.0);
await shot(p, 'phone', { max: 390, q: 0.8 });
await p.evaluate(() => document.querySelector('#tools [data-tool="track"]')?.click());
const tap = async (x, y) => { const s = await at(p, x, y); await p.touchscreen.tap(s.x, s.y); await p.waitForTimeout(350); };
await tap(ph.a.x, ph.a.y);
await tap(ph.a.x + 3, ph.a.y + 5);
await tap(ph.c.x, ph.c.y);
await shot(p, 'track-waypoints', { max: 390, q: 0.8 });
await p.close();
await b.close();
