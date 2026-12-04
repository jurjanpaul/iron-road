// The Trains pop-up: a small picture of each train's engine before its name, and its wagons with their loads.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, pickTrain } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const line = await buildLine(p, { cars: ['mail', 'passengers', 'coal'] });
await p.evaluate(id => { const t = window.__game.game.trains.find(t => t.id === id); t.wagons[1].load = { type: 'passengers', from: 0, loadedDay: 0 }; }, line.train);
await pickTrain(p);
const row = p.locator('#modal .train-list tr[data-row]').first();
// the name, then the whole train under it: the wagons, with their loads, coupled on behind the engine
const order = await row.evaluate(r => { const pic = r.querySelector('.train-art'), name = r.querySelector('.train-name'); return pic && name && (name.compareDocumentPosition(pic) & Node.DOCUMENT_POSITION_FOLLOWING) ? 'name first' : 'no'; });
assert.equal(order, 'name first', 'the train drawn under its name');
const box = await row.locator('.train-art').boundingBox(), nameBox = await row.locator('.train-name').boundingBox();
assert.ok(box.y >= nameBox.y + nameBox.height - 1, 'below the name, not beside it');
assert.ok(box.y - (nameBox.y + nameBox.height) <= 3, `close under the name (${(box.y - nameBox.y - nameBox.height).toFixed(1)}px)`);
assert.ok(box.height >= 20 && box.height <= 44, `small: ${box.height}px high`);
const parts = await row.locator('.train-art svg[aria-label]').evaluateAll(s => s.map(e => e.getAttribute('aria-label')));
assert.deepEqual(parts.slice(0, 3), ['Coal, empty', 'Passengers, loaded', 'Mail, empty']);
assert.match(parts[3], /Grasshopper/);
await row.screenshot({ path: 'shots/train-list-row.png' });
// on a phone too
await p.setViewportSize({ width: 375, height: 700 });
await p.waitForTimeout(300);
await p.locator('#modal .train-list tr[data-row]').first().screenshot({ path: 'shots/train-list-row-phone.png' });
const overflow = await p.evaluate(() => { const r = document.querySelector('#modal .train-list tr[data-row]'); return r.scrollWidth - r.clientWidth; });
const artW = await p.locator('#modal .train-art').first().evaluate(e => e.getBoundingClientRect().right - e.closest('td').getBoundingClientRect().right);
assert.ok(artW <= 1, `the train fits a phone (${artW})`);
assert.ok(overflow <= 1, `fits a phone (overflow ${overflow})`);
assert.deepEqual(errors, []);
await b.close();
console.log('train-list ok');
