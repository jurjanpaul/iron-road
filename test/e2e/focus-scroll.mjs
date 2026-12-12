// Bringing something into focus (a train in the list, a place named in the panel, a click on the map)
// scrolls the panel back to the top, where the focused item's details begin.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, pickTrain, tileOnScreen } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 520 } });
const errors = collectErrors(page, { console: true });
await page.goto(PAGE);
await startGame(page);
await buildLine(page, { zoom: 1.3 });
await page.evaluate(() => { const { game, api } = window.__game; for (let k = 0; k < 9; k++) api.buyTrain(game, api.availableLocos(game)[0].id, ['mail'], k % 2 ? [1, 0] : [0, 1]); });
await closeModals(page);
const scrolled = () => page.evaluate(() => document.querySelector('#side .scroll').scrollTop);
const toBottom = async () => {
  await page.evaluate(() => { const scroller = document.querySelector('#side .scroll'); scroller.scrollTop = scroller.scrollHeight; });
  await page.waitForTimeout(100);
  assert.ok(await scrolled() > 50, 'the panel is scrolled down (the case being tested)');
};

// (a station, whose details are long enough to scroll)
await page.evaluate(() => { const { game, scene } = window.__game; const station = game.stations[0]; scene.centerOn((station.x + 0.5) * 32, (station.y + 0.5) * 32, 1.3); });
await page.waitForTimeout(150);
const at0 = await tileOnScreen(page, await page.evaluate(() => window.__game.game.stations[0]));
await page.mouse.click(at0.x, at0.y);

// 1. a train from the Trains pop-up
await toBottom();
await pickTrain(page, await page.evaluate(() => window.__game.game.trains.at(-1).id));
await page.waitForTimeout(150);
assert.equal(await scrolled(), 0, 'a train from the list: back at the top');
assert.match(await page.textContent('#focus-name'), /No\. \d/);

// 2. a place named in the panel (the train's route)
await page.locator('#context [data-place]').first().click();
await page.waitForTimeout(150);
await toBottom();
await page.locator('#context [data-place]').last().click();
await page.waitForTimeout(150);
assert.equal(await scrolled(), 0, 'a place link: back at the top');

// 3. a station on the map
await toBottom();
await page.evaluate(() => { const { game, scene } = window.__game; const station = game.stations[1]; scene.centerOn((station.x + 0.5) * 32, (station.y + 0.5) * 32, 1.3); });
await page.waitForTimeout(150);
const pt = await tileOnScreen(page, await page.evaluate(() => window.__game.game.stations[1]));
await page.mouse.click(pt.x, pt.y);
await page.waitForTimeout(150);
assert.equal(await scrolled(), 0, 'a station on the map: back at the top');

assert.deepEqual(errors, []);
await browser.close();
console.log('focus scroll ok');
