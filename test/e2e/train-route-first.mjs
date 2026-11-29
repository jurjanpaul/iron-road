// A train's route comes before its wagons: in its panel and in the Buy and Refit dialogs. And each train in the Trains
// pop-up has its own "Change route & cars" button, which opens the Refit dialog straight away.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, pickTrain } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const line = await buildLine(p);
await closeModals(p);

// the order of the parts, from top to bottom, by what is found where
const before = (root, a, b2) => p.evaluate(([root, a, b2]) => {
  const r = document.querySelector(root), x = r.querySelector(a), y = r.querySelector(b2);
  return !!(x && y && (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING));
}, [root, a, b2]);

// the Trains pop-up: a button per train
await p.click('#trains-btn');
const edit = p.locator(`#modal .train-list [data-edit="${line.train}"]`);
assert.equal(await edit.count(), 1, 'a Change route & cars button for the train');
assert.match(await edit.textContent(), /Change route & cars/);
await edit.click();
await p.waitForSelector('#modal [data-buy]');
assert.match(await p.textContent('#modal header h1'), /^Refit /, 'the Refit dialog opens');
// in it, the route before the wagons
assert.ok(await before('#modal', '.route-list', '.consist-pic'), 'Refit: the route before the consist');
const heads = await p.$$eval('#modal h4', hs => hs.map(h => h.firstChild.textContent.trim()));
assert.ok(heads.indexOf('Route') < heads.indexOf('Consist'), heads.join(', '));
await closeModals(p);

// the Buy dialog too
await p.click('#tools [data-tool="train"]');
await p.waitForSelector('#modal [data-buy]');
const buyHeads = await p.$$eval('#modal h4', hs => hs.map(h => h.firstChild.textContent.trim()));
assert.ok(buyHeads.indexOf('Route') < buyHeads.indexOf('Consist'), buyHeads.join(', '));
await closeModals(p);

// the train's panel: its route before its wagons and their load
await pickTrain(p, line.train);
await p.waitForTimeout(300);
assert.ok(await before('#context', 'ol.route', '.consist'), 'panel: the route before the wagons');

assert.deepEqual(errors, []);
await b.close();
console.log('train-route-first ok');
