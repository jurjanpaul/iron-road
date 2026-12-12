// A train's route comes before its wagons: in its panel, and each stop's station before its wagons in the Buy and
// Refit dialogs. And each train in the Trains
// pop-up has its own "Change route & cars" button, which opens the Refit dialog straight away.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, pickTrain } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const line = await buildLine(page);
await closeModals(page);

// the order of the parts, from top to bottom, by what is found where
const before = (root, first, second) => page.evaluate(([root, first, second]) => {
  const rootElement = document.querySelector(root), firstElement = rootElement.querySelector(first), secondElement = rootElement.querySelector(second);
  return !!(firstElement && secondElement && (firstElement.compareDocumentPosition(secondElement) & Node.DOCUMENT_POSITION_FOLLOWING));
}, [root, first, second]);

// the Trains pop-up: a button per train
await page.click('#trains-btn');
const edit = page.locator(`#modal .train-list [data-edit="${line.train}"]`);
assert.equal(await edit.count(), 1, 'a Change route & cars button for the train');
assert.match(await edit.textContent(), /Change route & cars/);
await edit.click();
await page.waitForSelector('#modal [data-buy]');
assert.equal(await page.textContent('#modal header h1'), 'Refit', 'the Refit dialog opens');
// in it, each stop's station before its wagons
assert.ok(await before('#modal', '.plan-stop .plan-head', '.plan-stop .plan-wagons'), 'Refit: the station before the wagons');
const heads = await page.$$eval('#modal h4', hs => hs.map(heading => heading.firstChild.textContent.trim()));
assert.ok(heads.includes('Route and wagons'), heads.join(', '));
await closeModals(page);

// the Buy dialog too
await page.click('#tools [data-tool="train"]');
await page.waitForSelector('#modal [data-buy]');
const buyHeads = await page.$$eval('#modal h4', hs => hs.map(heading => heading.firstChild.textContent.trim()));
assert.ok(buyHeads.includes('Route and wagons'), buyHeads.join(', '));
await closeModals(page);

// the train's panel: its route before its wagons and their load
await pickTrain(page, line.train);
await page.waitForTimeout(300);
assert.ok(await before('#context', 'ol.route', '.consist'), 'panel: the route before the wagons');

assert.deepEqual(errors, []);
await browser.close();
console.log('train-route-first ok');
