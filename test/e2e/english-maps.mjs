// Every screen of the game says the same as ever, in English (3: the other maps, with their goods, engines,
// industries and money; a browser that keeps nothing; a phone, by touch). See english.mjs.
import { addStop, tileOnScreen } from '../browser.mjs';
import { tour, STAGEHANDS } from '../english/tour.js';

const t = await tour('english-maps');
const { read, panel, toasts, stage, click, key, close, station } = t;

for (const map of ['us', 'nl', 'eu']) {
  await t.open({ before: STAGEHANDS });
  await t.start({ map });
  // two stations and a line between them, in a year when every engine is to be had (and the industries that open later)
  await stage(() => { const { game } = window.__game; game.cash = 1e8; Object.assign(game.date, { year: 1989, month: 11 });
    const { cities } = game.world, [first] = cities, far = city => Math.hypot(city.x - first.x, city.y - first.y), second = cities.filter(city => far(city) > 8).sort((a, b) => far(a) - far(b))[0];
    window.__line(first.title.town, second.title.town); });
  await t.run(30); await t.closeAll();
  await read(`${map}: the bar and the panel`, '.hud.clock, #side');
  await key('b'); await addStop(t.page, 0); await click('#modal [data-pick-engine]'); await read(`${map}: the engines`, '#modal .pick-pop'); await click('#modal [data-pick-close]');
  await click('#modal [data-pick-wagon="0"]'); await read(`${map}: the wagons`, '#modal .pick-pop'); await click('#modal [data-pick-close]'); await close();
  await station(0); await panel(`${map}: a station`);
  await t.industries(`${map}, an industry`);
  await key('t'); await panel(`${map}: Lay Track`);
  await key('g'); await read(`${map}: Game`, '#modal .masthead'); await close();
  await click('#news-btn'); await read(`${map}: Back issues`, '#modal .masthead'); await close();
  if (t.errors.length) throw new Error(`${map}: ${t.errors.join(' | ')}`);
}

// ---------- a browser that keeps nothing, and a Help that cannot be had ----------
await t.open({ before: () => { 
  Object.defineProperty(window, 'localStorage', { get() { throw new Error('refused'); } });
  Object.defineProperty(HTMLScriptElement.prototype, 'src', { set(url) { this.setAttribute('src', url.replace('content', 'nowhere')); } });
} });
await click('[data-help-here]'); await t.page.waitForSelector('#help .help-error'); await read('the Help, not to be had', '#help .help-page'); await click('[data-help-close]');
await t.start({ map: 'gb' });
await key('g'); await read('Game, in a browser that keeps nothing'); await close();
t.errors.length = 0; // (the Help's file, refused)

// ---------- on a phone: by touch ----------
await t.open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
await read('the title screen, on a phone');
await t.start({ map: 'gb' });
await read('on a phone', 'body');
const leeds = await t.town('Leeds'), beside = (x, y) => ({ x: leeds.x + x, y: leeds.y + y });
await stage(({ x, y }) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 3) * 32, 0.9), leeds);
const take = tool => stage(tool => document.querySelector(`#tools [data-tool="${tool}"]`).click(), tool);
const tap = async (at, name) => { const { x, y } = await tileOnScreen(t.page, at); await t.page.touchscreen.tap(x, y); await t.page.waitForTimeout(200); await toasts(`by touch: ${name}`); };
await take('depot'); await tap(leeds, 'a station, first tap'); await tap(leeds, 'a station, second tap');
await tap(beside(3, 3), 'a route'); await tap(beside(6, 3), 'a route steered'); await tap(beside(3, 3), 'a route cut back'); await tap(beside(3, 3), 'a route built');
await stage(at => window.__game.scene.centerOn((at.x + 0.5) * 32, (at.y + 0.5) * 32, 0.4), await t.town('Liverpool'));
await tap(await t.town('Manchester'), 'a route on'); await tap(await stage(at => { // (the nearest water with water all round it)
  const { world } = window.__game.game, sea = (x, y) => world.terrain[y * world.w + x] === 0; let best = null;
  for (let y = at.y - 12; y <= at.y + 12; y++) for (let x = at.x - 12; x <= at.x + 12; x++) if ([-1, 0, 1].every(dy => [-1, 0, 1].every(dx => sea(x + dx, y + dy))) && (!best || Math.hypot(x - at.x, y - at.y) < Math.hypot(best.x - at.x, best.y - at.y))) best = { x, y };
  return best;
}, await t.town('Liverpool')), 'no way there');
await stage(({ x, y }) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 3) * 32, 0.9), leeds);
await take('remove'); await tap(beside(3, 3), 'track to tear up'); await panel('on a phone, Remove Track');
await click('#help-btn'); await t.page.waitForSelector('#help .help-page h1'); await read('the Help’s bar, on a phone', '#help .help-head'); await click('[data-help-close]');
await t.end();
