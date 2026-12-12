// The Trains pop-up: a small picture of each train's engine before its name, and its wagons with their loads.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, pickTrain } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const line = await buildLine(page, { cars: ['mail', 'passengers', 'coal'] });
await page.evaluate(id => { const train = window.__game.game.trains.find(candidate => candidate.id === id); train.wagons[1].load = { type: 'passengers', from: 0, loadedDay: 0 }; }, line.train);
await pickTrain(page);
const row = page.locator('#modal .train-list tr[data-row]').first();
// the name, then the whole train under it: the wagons, with their loads, coupled on behind the engine
const order = await row.evaluate(row => { const pic = row.querySelector('.train-art'), name = row.querySelector('.train-name'); return pic && name && (name.compareDocumentPosition(pic) & Node.DOCUMENT_POSITION_FOLLOWING) ? 'name first' : 'no'; });
assert.equal(order, 'name first', 'the train drawn under its name');
const box = await row.locator('.train-art').boundingBox(), nameBox = await row.locator('.train-name').boundingBox();
assert.ok(box.y >= nameBox.y + nameBox.height - 1, 'below the name, not beside it');
assert.ok(box.y - (nameBox.y + nameBox.height) <= 3, `close under the name (${(box.y - nameBox.y - nameBox.height).toFixed(1)}px)`);
assert.ok(box.height >= 20 && box.height <= 44, `small: ${box.height}px high`);
const parts = await row.locator('.train-art svg[aria-label]').evaluateAll(elements => elements.map(element => element.getAttribute('aria-label')));
assert.deepEqual(parts.slice(0, 3), ['Coal, empty', 'Passengers, loaded', 'Mail, empty']);
assert.match(parts[3], /Grasshopper/);
await row.screenshot({ path: 'shots/train-list-row.png' });
// on a phone too
await page.setViewportSize({ width: 375, height: 700 });
await page.waitForTimeout(300);
await page.locator('#modal .train-list tr[data-row]').first().screenshot({ path: 'shots/train-list-row-phone.png' });
const overflow = await page.evaluate(() => { const row = document.querySelector('#modal .train-list tr[data-row]'); return row.scrollWidth - row.clientWidth; });
const artW = await page.locator('#modal .train-art').first().evaluate(element => element.getBoundingClientRect().right - element.closest('td').getBoundingClientRect().right);
assert.ok(artW <= 1, `the train fits a phone (${artW})`);
assert.ok(overflow <= 1, `fits a phone (overflow ${overflow})`);
assert.deepEqual(errors, []);
await browser.close();
console.log('train-list ok');
