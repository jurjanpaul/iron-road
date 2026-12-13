// The Trains pop-up's filter, at its top: a text field on the left (its letters in order, anything between them, in a
// train's name or in a station's on its route) and on the right the station box of the train dialog (a train calling there); both set, a
// train matches both. Nothing matching: says so. Opened again, the filter is empty. On a phone too, in one row.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildStations, closeModals } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const ids = await buildStations(page, 4);
await closeModals(page);
// three trains: stations 0–1, 1–2, 2–3, with names of their own
const [first, second, third] = await page.evaluate(ids => {
  const { game, api } = window.__game;
  ['Ashford', 'Birchwood', 'Cedarton', 'Dunmore'].forEach((name, k) => { game.stations[ids[k]].name = name; }); // (names of the test's own)
  const names = ['No. 1 Alpha Express', 'No. 2 Beta Local', 'No. 12 Gamma Freight'];
  return [[0, 1], [1, 2], [2, 3]].map(([from, to], k) => {
    const train = api.buyTrain(game, api.availableLocos(game)[0].id, ['mail'], [ids[from], ids[to]]).train;
    train.name = names[k];
    return train.name;
  });
}, ids);
const stationName = id => page.evaluate(id => window.__game.game.stations[id].name, id);
// (the trains to be seen: on the screen, not just marked hidden)
const shown = () => page.$$eval('#modal .train-list tbody tr[data-row]', rows => rows.filter(row => row.getClientRects().length).map(row => row.querySelector('.train-name').textContent));
const type = async text => { await page.fill('#modal input[name="find-train"]', text); await page.waitForTimeout(100); };
const chooseStation = async id => {
  await page.click('#modal [data-pick-filter-station]');
  await page.waitForSelector('#modal .pick-pop');
  await page.click(`#modal .pick-pop [data-station-choice="${id}"]`);
  await page.waitForTimeout(100);
};
async function open() {
  await closeModals(page);
  await page.click('#trains-btn');
  await page.waitForSelector('#modal .trains-sheet');
}

await open();
assert.deepEqual(await shown(), [first, second, third], 'every train at first');

// the filter's row: the text field on the left, the station box on the right, above the list
const field = await page.locator('#modal input[name="find-train"]').boundingBox();
const box = await page.locator('#modal [data-pick-filter-station]').boundingBox();
const list = await page.locator('#modal .train-list').boundingBox();
assert.ok(field.x + field.width <= box.x, 'the text field left of the station box');
assert.ok(Math.abs(field.y + field.height / 2 - (box.y + box.height / 2)) < 4, 'in one row');
assert.ok(box.y + box.height <= list.y, 'above the list');
assert.match(await page.textContent('#modal [data-pick-filter-station]'), /Any station/);
await page.screenshot({ path: 'shots/trains-filter-1.png' });

// filtered, the dialog fits what is left (no empty space below), its top staying where it opened: nothing moves
const sheetHeight = async () => (await page.locator('#modal .sheet').boundingBox()).height;
const fieldTop = async () => (await page.locator('#modal input[name="find-train"]').boundingBox()).y;
const [fullHeight, fullTop] = [await sheetHeight(), await fieldTop()];
await type('loc');
const listBottom = (await page.locator('#modal .train-list').boundingBox()), sheetBox = await page.locator('#modal .sheet').boundingBox();
assert.ok(await sheetHeight() < fullHeight - 100, `shorter with one train left (${await sheetHeight()} < ${fullHeight})`);
assert.ok(sheetBox.y + sheetBox.height - (listBottom.y + listBottom.height) < 160, 'no empty space under the list: only the note and Close');
assert.ok(Math.abs(await fieldTop() - fullTop) < 1, `the field where it was (${await fieldTop()}, ${fullTop})`);
await type('');
assert.ok(Math.abs(await sheetHeight() - fullHeight) < 1, 'every train again: as tall as before');
assert.ok(Math.abs(await fieldTop() - fullTop) < 1, 'the field still where it was');

// the text: its letters in order in a train's name, anything between them
await type('loc');
assert.deepEqual(await shown(), [second]);
await type('GAMMA fr');
assert.deepEqual(await shown(), [third], 'case ignored; more than one word');
await type('xprs');
assert.deepEqual(await shown(), [first], 'inside a word, with gaps');
await type('zzz');
assert.deepEqual(await shown(), [], 'nothing matching: no train');
assert.match(await page.textContent('#modal .train-filter-none'), /No train matches/);
// … or in a station's on its route
await type('dnmr');
assert.deepEqual(await shown(), [third], 'Dunmore, on its route');
await type('');
assert.deepEqual(await shown(), [first, second, third], 'cleared: every train');
assert.equal(await page.locator('#modal .train-filter-none').count() && await page.isVisible('#modal .train-filter-none'), false);

// the station box: the train dialog's list of stations (with its search field); a train calling there
await page.click('#modal [data-pick-filter-station]');
await page.waitForSelector('#modal .pick-pop.stations-pop');
assert.equal(await page.locator('#modal .pick-pop input[name="find-station"]').count(), 1, 'with its search field');
assert.match(await page.textContent('#modal .pick-pop .choices li:first-child'), /any station/);
await page.screenshot({ path: 'shots/trains-filter-2.png' });
await page.fill('#modal .pick-pop input[name="find-station"]', (await stationName(ids[1])).slice(0, 4));
await page.press('#modal .pick-pop input[name="find-station"]', 'Enter');
await page.waitForTimeout(100);
assert.equal(await page.locator('#modal .pick-pop').count(), 0, 'chosen: the list closes');
assert.deepEqual(await shown(), [first, second], 'the trains calling at station 1');
assert.match(await page.textContent('#modal [data-pick-filter-station]'), new RegExp(await stationName(ids[1])));
// both set: both must match
await type('alp');
assert.deepEqual(await shown(), [first]);
await type('gam');
assert.deepEqual(await shown(), [], 'Gamma does not call at station 1');
assert.ok(await page.isVisible('#modal .train-filter-none'), 'says so');
await page.screenshot({ path: 'shots/trains-filter-3.png' });
await type('');
// Escape closes the list, not the dialog
await page.click('#modal [data-pick-filter-station]');
await page.waitForSelector('#modal .pick-pop');
await page.keyboard.press('Escape');
await page.waitForTimeout(100);
assert.equal(await page.locator('#modal .pick-pop').count(), 0, 'the list closed');
assert.equal(await page.locator('#modal .trains-sheet').count(), 1, 'the dialog still open');
// "— any station —" undoes it
await chooseStation(ids[3]);
assert.deepEqual(await shown(), [third]);
await page.click('#modal [data-pick-filter-station]');
await page.click('#modal .pick-pop [data-any-station]');
await page.waitForTimeout(100);
assert.deepEqual(await shown(), [first, second, third]);

// a small × clears each, shown only while it is set: the field's inside it, at its right; the station box's just
// right of the box, outside it
assert.equal(await page.isVisible('#modal [data-clear-find]'), false, 'nothing typed: no ×');
assert.equal(await page.isVisible('#modal [data-clear-station]'), false, 'no station: no ×');
await type('alp');
await chooseStation(ids[0]);
assert.deepEqual(await shown(), [first]);
const fieldNow = await page.locator('#modal .train-find').boundingBox(), clearFind = await page.locator('#modal [data-clear-find]').boundingBox();
assert.ok(clearFind.x >= fieldNow.x && clearFind.x + clearFind.width <= fieldNow.x + fieldNow.width && clearFind.x > fieldNow.x + fieldNow.width / 2, 'the field\'s ×: inside it, at the right');
const boxNow = await page.locator('#modal [data-pick-filter-station]').boundingBox(), clearStation = await page.locator('#modal [data-clear-station]').boundingBox();
assert.ok(clearStation.x >= boxNow.x + boxNow.width, 'the station\'s ×: right of the box, outside it');
assert.ok(Math.abs(clearStation.y + clearStation.height / 2 - (boxNow.y + boxNow.height / 2)) < 4, 'beside it');
await page.screenshot({ path: 'shots/trains-filter-4.png' });
await page.click('#modal [data-clear-station]');
await page.waitForTimeout(100);
assert.deepEqual(await shown(), [first], 'the station cleared, the text kept');
assert.match(await page.textContent('#modal [data-pick-filter-station]'), /Any station/);
assert.equal(await page.isVisible('#modal [data-clear-station]'), false);
await page.click('#modal [data-clear-find]');
await page.waitForTimeout(100);
assert.equal(await page.inputValue('#modal input[name="find-train"]'), '');
assert.deepEqual(await shown(), [first, second, third], 'both cleared');
assert.equal(await page.isVisible('#modal [data-clear-find]'), false);
assert.equal(await page.locator('#modal .trains-sheet').count(), 1, 'the dialog still open');

// opened again: the filter empty
await chooseStation(ids[0]);
await type('alp');
await open();
assert.equal(await page.inputValue('#modal input[name="find-train"]'), '');
assert.match(await page.textContent('#modal [data-pick-filter-station]'), /Any station/);
assert.deepEqual(await shown(), [first, second, third]);

// a train's name still brings it into focus, filtered or not
await type('beta');
await page.click(`#modal .train-list .train-name:text("${second}")`);
await page.waitForTimeout(200);
assert.match(await page.textContent('#focus-name'), /Beta Local/);

// on a phone: the field and the box in one row, within the dialog
await page.setViewportSize({ width: 390, height: 844 });
await open();
// (under load the dialog may be measured before it is laid out at the new width: wait for the field and box to settle)
await page.waitForFunction(() => {
  const [field, box] = ['#modal input[name="find-train"]', '#modal [data-pick-filter-station]'].map(sel => document.querySelector(sel)?.getBoundingClientRect());
  return field && box && field.width > 0 && field.right <= box.left + 1;
}, null, { timeout: 5000 }).catch(() => {}); // (the assertions below say what is wrong, if it never settles)
const sheet = await page.locator('#modal .sheet').boundingBox();
const phoneField = await page.locator('#modal input[name="find-train"]').boundingBox();
const phoneBox = await page.locator('#modal [data-pick-filter-station]').boundingBox();
assert.ok(phoneField.x + phoneField.width <= phoneBox.x && Math.abs(phoneField.y - phoneBox.y) < 8, 'one row');
assert.ok(phoneField.x >= sheet.x && phoneBox.x + phoneBox.width <= sheet.x + sheet.width, 'within the dialog');
assert.ok(phoneField.width >= 120, 'room to type');
await page.screenshot({ path: 'shots/trains-filter-phone.png' });
// filtering works there as well (rows drawn in a phone's layout): by number, by name; nothing matching, no train
await type('2');
assert.deepEqual(await shown(), [second, third], 'on a phone: No. 2 and No. 12');
await type('1');
assert.deepEqual(await shown(), [first, third], 'on a phone: No. 1 and No. 12');
await type('gam');
assert.deepEqual(await shown(), [third], 'on a phone: by name');
{ // (and nothing but the note and Close under that one train: no empty space to scroll into)
  const list = await page.locator('#modal .train-list').boundingBox(), paper = await page.locator('#modal .sheet').boundingBox();
  assert.ok(paper.y + paper.height - (list.y + list.height) < 180, `on a phone: no empty space under the list (${paper.y + paper.height - (list.y + list.height)} px)`);
}
await type('zzz');
assert.deepEqual(await shown(), [], 'on a phone: nothing matching, none shown');
assert.ok(await page.isVisible('#modal .train-filter-none'), 'and it says so');
await page.screenshot({ path: 'shots/trains-filter-phone-none.png' });
await type('');
assert.deepEqual(await shown(), [first, second, third]);
// the game's own names: "No. 4 …"; its number finds it
await page.evaluate(() => { const { game, api } = window.__game; api.buyTrain(game, api.availableLocos(game)[0].id, ['mail'], [game.stations[0].id, game.stations[1].id]); });
await open();
const own = await page.evaluate(() => window.__game.game.trains.at(-1).name);
assert.match(own, /^No\. 4 /);
await type('no. 4');
assert.deepEqual(await shown(), [own], '"No. 4"');

assert.deepEqual(errors, []);
await browser.close();
console.log('trains-filter ok');
