// What the tours of the screens share (test/e2e/english*.mjs): a page where chance and time play no part, games that
// stand still, and reading what is on screen, line by line, to compare with what is kept.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { PAGE, launch, collectErrors, closeModals, ready, tileOnScreen } from '../browser.mjs';
import { readScreen } from './recorder.js';
import { misfits } from './layout.js';
import { sameEnglish } from './golden.js';

// what depends on when, and with which version, the tests are run
const steady = line => line.replace(/[A-Z][a-z]{2} \d{1,2}, 20\d\d, \d{1,2}:\d\d\s[AP]M/g, '‹when›').replace(/ · v[\d.]+/g, ' · v‹version›');
export const SHEET = '#modal .sheet', PANEL = '#focus, #context';

// The same tour in another language (TOUR_LANG): xx, the pretend language (src/lang/index.js), to see that every word on
// every screen is in the catalogues (test/e2e/words*.mjs); nl, to see that the Dutch, often longer, fits on every screen,
// on a computer and a phone (test/e2e/dutch*.mjs), and to read (shots/english.nl.txt).
const LANG = process.env.TOUR_LANG ?? '';

// (in the page) the names that are in no language: of companies and people, engines, newspapers and, in the pretend
// language, towns; the longest first
const NAMES = () => {
  const game = window.__game?.game;
  if (!game) return [];
  return [game.company, 'Trial & Error Railway', game.scenario?.gazette, ...game.world.cities.map(city => city.name), ...game.rivals.flatMap(rival => [rival.name, rival.president.name, ...rival.name.split(/\s|&/)]), ...game.scenario.locos.map(loco => loco.name)].filter(Boolean).sort((a, b) => b.length - a.length);
};
// (and what the tours themselves put on screen: news in finished words, a file's name; the lettering on a wagon; and the Help's chapters)
const STAGED = /^(A headline|A body\.|Urgent|One|Two|Three|President thrown out!|In short · |magnate-[\w-]+\.sav|Trial|Trial & Error Railway|VIN|English|Nederlands|Installing on a phone or computer ›)$/;
// the lines with words left when what the pretend language has marked is gone (one text may hold another, and go over
// several lines), and those names, figures, what a field holds and the lettering in the drawing
function unmarked(lines, names) {
  let left = lines.filter(line => !/^\[value\]|^FIRST CLASS$/.test(line)).map(line => line.replace(/^\[[\w-]+\] |^\(off\)/, '').replace(/‹\w+›/g, '')).join('\n');
  for (let was; was !== left;) { was = left; left = left.replace(/⟦[^⟦⟧]*⟧/g, ''); }
  for (const name of names) left = left.replaceAll(name, '');
  return left.split('\n').filter(line => /\p{L}{2}/u.test(line) && !STAGED.test(line));
}

// `name`: the file the tour's lines are kept in
export async function tour(name) {
  const browser = await launch(), lines = [], missed = [], cut = [];
  process.on('exit', () => writeFileSync(`shots/${name}${LANG && `.${LANG}`}.txt`, lines.join('\n') + '\n')); // (what was read, also if it stopped halfway)
  // the screen as it is, and as on a small phone: every text in its place
  async function fits(name, selector) {
    const size = t.page.viewportSize(), shot = `${process.env.TOUR_LAYOUT ?? ''}${LANG}-${String(++shots).padStart(3, '0')}-${name.replace(/[^\w]+/g, '-')}`;
    for (const [on, at] of [['', size], [', on a phone', { width: 375, height: 667 }]]) {
      if (on) { await t.page.setViewportSize(at); await t.page.waitForTimeout(120); }
      cut.push(...(await t.page.evaluate(misfits, selector)).map(line => `${name}${on}: ${line}`));
      if (process.env.TOUR_SHOTS) await t.page.screenshot({ path: `${process.env.TOUR_SHOTS}/${shot}${on ? '-phone' : ''}.png` });
    }
    await t.page.setViewportSize(size); await t.page.waitForTimeout(120);
  }
  let shots = 0;
  const t = {
    page: null, errors: [], lines,
    note(name, ...texts) { lines.push(`## ${name}`, ...texts.map(steady)); if (LANG === 'xx') missed.push(...unmarked(texts.map(steady), t.names).map(line => `${name}: ${line}`)); },
    names: [],
    // the screen, or a part of it, under a name (the panel is drawn anew twice a second: wait for that). The ? and × at
    // the top of every dialog are left out (`whole`: not)
    async read(name, selector = SHEET, { wait = selector === PANEL ? 650 : 150, whole = false } = {}) {
      await t.page.waitForTimeout(wait);
      if (LANG === 'xx') t.names = await t.page.evaluate(NAMES);
      t.note(name, ...await t.page.evaluate(readScreen, { selector, without: whole ? null : '.sheet-head > button' }));
      if (LANG && LANG !== 'xx' || process.env.TOUR_LAYOUT) await fits(name, selector);
    },
    panel: name => t.read(name, PANEL),
    // the short messages at the foot since the last time (each is gone after a moment, so they are caught as they come)
    async toasts(name) { await t.page.waitForTimeout(100); t.note(name, ...await t.page.evaluate(() => window.__toasts.splice(0))); },

    async open(options = {}) {
      await t.page?.context().close();
      const { before, ...device } = options;
      t.page = await (await browser.newContext({ viewport: { width: 1100, height: 720 }, locale: 'en-US', timezoneId: 'UTC', acceptDownloads: true, ...device })).newPage();
      t.errors = collectErrors(t.page);
      await t.page.addInitScript(() => {
        let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // (the same names suggested every time)
        window.__toasts = []; window.__loading = new Set();
        addEventListener('DOMContentLoaded', () => {
          const toast = document.getElementById('toast'), loading = document.querySelector('#loading p'), watch = { childList: true, characterData: true, subtree: true };
          new MutationObserver(() => { if (/show/.test(toast.className) && toast.textContent) window.__toasts.push(toast.textContent); }).observe(toast, watch);
          new MutationObserver(() => window.__loading.add(loading.textContent.replace(/\d+/, '#'))).observe(loading, watch);
        });
      });
      if (before) await t.page.addInitScript(before);
      await t.page.goto(LANG ? `${PAGE}&lang=${LANG}` : PAGE);
      await t.page.waitForSelector('.intro');
    },
    // a new game, standing still on its first day
    async start(options) {
      await t.page.evaluate(options => void window.__boot(options), { vary: 'english', company: 'Trial & Error Railway', ...options });
      await ready(t.page);
      await t.page.evaluate(() => {
        document.querySelector('#speed [data-speed="0"]').click();
        const { game } = window.__game;
        if (game.day >= 30) throw new Error('slow to start: a month has gone by');
        game.day = 0; game.date.day = 1;
      });
    },
    // something done in the page, to its game (window.__game)
    stage: (fn, arg) => t.page.evaluate(fn, arg),
    cash: amount => t.stage(amount => { window.__game.game.cash = amount; }, amount),
    run: async days => { await t.stage(days => window.__game.advance(window.__game.game, days), days); await t.page.waitForTimeout(100); },
    closeAll: () => closeModals(t.page, { max: 300, wait: 20 }),
    close: async () => { await t.page.click('#modal .close-x'); await t.closeAll(); },
    key: key => t.page.keyboard.press(key),
    click: selector => t.page.click(selector),
    town: name => t.stage(name => { const { x, y, id } = window.__game.game.world.cities.find(city => city.title.town === name); return { x, y, id }; }, name),
    // the map brought to a square, and the pointer on it; a click there
    async point(at) {
      await t.stage(({ x, y }) => { window.__game.ui.stopFollowing(); window.__game.scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, 1.5); }, at);
      await t.page.waitForTimeout(80);
      const { x, y } = await tileOnScreen(t.page, at);
      await t.page.mouse.move(x + 3, y); await t.page.mouse.move(x, y); await t.page.waitForTimeout(80);
      return { x, y };
    },
    async tile(at) { const { x, y } = await t.point(at); await t.page.mouse.click(x, y); await t.page.waitForTimeout(80); },
    station: async id => t.tile(await t.stage(id => { const { x, y } = window.__game.game.stations[id]; return { x, y }; }, id)),
    // every kind of industry on the map, in focus
    async industries(name) {
      const kinds = await t.stage(() => { const seen = new Map(); for (const { type, x, y } of window.__game.game.world.industries) if (!seen.has(type)) seen.set(type, { type, x, y }); return [...seen.values()]; });
      for (const { type, x, y } of kinds) { await t.tile({ x, y }); await t.panel(`${name}: ${type}`); }
    },
    // the tour over: nothing went wrong, and all it read is as it was
    async end() {
      assert.deepEqual(t.errors, []);
      await browser.close();
      if (LANG === 'xx') assert.deepEqual(missed, [], 'words in no catalogue');
      if (process.env.TOUR_LAYOUT) { writeFileSync(`shots/${name}${LANG && `.${LANG}`}.cut.txt`, cut.join('\n')); } else assert.deepEqual(cut, [], 'texts that do not fit');
      if (!LANG) sameEnglish(name, lines);
      console.log(`${name} ok (${lines.filter(line => line.startsWith('## ')).length} screens, ${lines.length} lines)`);
    },
  };
  return t;
}

// (in the page) a station of `owner`'s on the first square near a town that will take one; and a line between two towns
export const STAGEHANDS = () => {
  window.__stationNear = (at, owner = 0) => {
    const { game, api } = window.__game;
    for (let r = 0; r < 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const placed = api.placeStation(game, at.x + dx, at.y + dy, owner); if (placed.ok) return placed.station; }
    throw new Error(`no station near ${at.name ?? `${at.x},${at.y}`}`);
  };
  window.__line = (from, to, owner = 0) => {
    const { game, scene, api } = window.__game, town = name => game.world.cities.find(city => city.title.town === name);
    const start = typeof from === 'number' ? game.stations[from] : window.__stationNear(town(from), owner);
    const laid = api.layTrack(game, api.findBuildPath(game.world, start, town(to), owner, { reuse: true }), owner);
    if (!laid.ok) throw new Error(`${from}–${to}: ${laid.error}`);
    const end = window.__stationNear(town(to), owner);
    scene.redrawTrack(); scene.redrawStations();
    return [start.id, end.id];
  };
};
