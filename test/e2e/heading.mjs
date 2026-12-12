// Refitting a train, where it heads next: "Heading for Birch ▾" under the route, a list of its stops; on the route
// line, a cream ring round that stop's dot, and a triangle midway on the line into it (for the first stop: halfway
// down the arrow back to it, made longer for it), its flat point as wide as the line and in line with it. Another stop chosen: with Apply the train heads there, on from where it
// is (no jump on the map; reversing only at a station). Not touched: a refit leaves where it heads alone. Not in Buy.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, pickTrain, buildStations } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const ids = await buildStations(page, 3);
await closeModals(page);
// a train calling at all three, on its way to the second
const id = await page.evaluate(ids => {
  const { game, api, advance } = window.__game;
  const train = api.buyTrain(game, api.availableLocos(game)[0].id, ['mail'], ids).train;
  for (let day = 0; day < 400 && !(train.state === 'moving' && train.nextIdx === 1 && train.seg >= 2); day += 0.05) advance(game, 0.05);
  return train.id;
}, ids);
const train = () => page.evaluate(id => { const train = window.__game.game.trains.find(candidate => candidate.id === id); return { state: train.state, nextIdx: train.nextIdx, seg: train.seg }; }, id);
assert.equal((await train()).nextIdx, 1, '(on its way to the second stop)');
const name = index => page.evaluate(id => window.__game.game.stations[id].name, ids[index]);

// Buy: nothing of this
await page.keyboard.press('b');
await page.waitForSelector('#modal .plan');
assert.equal(await page.locator('#modal [data-pick-next], #modal .plan-stop.marked, #modal .heading-tri').count(), 0, 'not in Buy');
await closeModals(page);

// the refit: where it heads, above the route, and the mark at that stop
const open = async () => { await closeModals(page); await pickTrain(page, id); await page.click(`#side [data-edit="${id}"]`); await page.waitForSelector('#modal [data-buy]'); };
await open();
// (in a wide dialog too: each train's engine at the right, Add wagon under it, and its list hanging inside the dialog)
{
  const rects = await page.evaluate(() => {
    const row = document.querySelector('#modal .plan-stop'), engineRect = row.querySelector('.train .engine').getBoundingClientRect(), addRect = row.querySelector('.add-wagon').getBoundingClientRect();
    const edge = row.querySelector('.plan-wagons').getBoundingClientRect();
    return { engine: engineRect.right, button: addRect.right, edge: edge.right };
  });
  assert.ok(Math.abs(rects.engine - rects.button) < 1.5, `Add wagon under the engine (${JSON.stringify(rects)})`);
  assert.ok(Math.abs(rects.engine - rects.edge) < 1.5, `the engine at the right (${JSON.stringify(rects)})`);
  await page.click('#modal .plan-stop .add-wagon');
  await page.waitForSelector('#modal .wagons-pop');
  const fit = await page.evaluate(() => { const sheetRect = document.querySelector('#modal .sheet').getBoundingClientRect(), popRect = document.querySelector('.wagons-pop').getBoundingClientRect(), addRect = document.querySelector('#modal .plan-stop .add-wagon').getBoundingClientRect(); return { sheet: [sheetRect.left, sheetRect.right], list: [popRect.left, popRect.right], button: addRect.right }; });
  assert.ok(fit.list[0] >= fit.sheet[0] && fit.list[1] <= fit.sheet[1], `the list inside the dialog (${JSON.stringify(fit)})`);
  assert.ok(Math.abs(fit.list[1] - fit.button) < 1.5, `hanging from the button's right edge (${JSON.stringify(fit)})`);
  await page.click('.wagons-pop [data-pick-close]');
  await page.waitForSelector('.wagons-pop', { state: 'detached' });
}
assert.match(await page.textContent('#modal .next-line'), new RegExp(`Heading for\\s*${await name(1)}`));
// the ring, and the triangle on the line between stop 1 and stop 2, in line with it and midway
const mark = () => page.evaluate(() => {
  const modal = document.querySelector('#modal'), ring = [...modal.querySelectorAll('.plan-stop.marked')].map(li => +li.dataset.k);
  const tri = modal.querySelector('.heading-tri'), triRect = tri?.getBoundingClientRect();
  const li = modal.querySelector('.plan-stop'), cs = getComputedStyle(li, '::before'), lineX = li.getBoundingClientRect().left + parseFloat(cs.left) + parseFloat(cs.width) / 2;
  const shadow = ring.length ? getComputedStyle(modal.querySelector('.plan-stop.marked .num')).boxShadow : '';
  return { ring, tris: modal.querySelectorAll('.heading-tri').length, x: triRect && triRect.left + triRect.width / 2, mid: triRect && triRect.top + triRect.height / 2, top: triRect?.top, lineX, shadow, inBack: !!tri?.closest('.route-back') };
});
const m1 = await mark();
assert.deepEqual(m1.ring, [1], 'a ring at stop 2 only');
assert.match(m1.shadow, /rgb\(2[34]\d, 2[23]\d, 2[01]\d\)/, `cream (${m1.shadow})`);
assert.equal(m1.tris, 1);
assert.ok(Math.abs(m1.x - m1.lineX) < 0.6, `the triangle in line with the line (${m1.x} vs ${m1.lineX})`);
// (measured at one moment: the dialog may still be settling)
const between = await page.evaluate(() => { const nums = [...document.querySelectorAll('#modal .plan-stop .num')].map(num => num.getBoundingClientRect()), triRect = document.querySelector('#modal .heading-tri').getBoundingClientRect(); return { mid: triRect.top + triRect.height / 2, firstBottom: nums[0].bottom, secondTop: nums[1].top }; });
assert.ok(Math.abs(between.mid - (between.firstBottom + between.secondTop) / 2) < 0.6, `midway between stop 1 and stop 2 (${JSON.stringify(between)})`);
const nextBox = await page.locator('#modal .next-line').boundingBox(), endBox = await page.locator('#modal .route-end').boundingBox();
assert.ok(nextBox.y > endBox.y + endBox.height - 1, 'under the route (and its Add stop)');

// kept up to date: the train calls at stop 2 and leaves for stop 3 while the dialog is open; the ring moves on
await page.evaluate(id => { const { game, advance } = window.__game, train = game.trains.find(candidate => candidate.id === id); for (let day = 0; day < 400 && !(train.state === 'moving' && train.nextIdx === 2); day += 0.05) advance(game, 0.05); }, id);
await page.waitForTimeout(1200);
assert.deepEqual((await mark()).ring, [2], 'live: on to stop 3');
assert.match(await page.textContent('#modal .next-line'), new RegExp(`Heading for\\s*${await name(2)}`));
await closeModals(page); // (and what news came meanwhile)
// (back to where it was: on its way to stop 2)
await page.evaluate(id => { const { game, advance } = window.__game, train = game.trains.find(candidate => candidate.id === id); for (let day = 0; day < 800 && !(train.state === 'moving' && train.nextIdx === 1 && train.seg >= 2); day += 0.05) advance(game, 0.05); }, id);
await open();
assert.deepEqual((await mark()).ring, [1]);

// the list: the route's stops, in order, numbered; the one it heads for marked
await page.click('#modal [data-pick-next]');
await page.waitForSelector('#modal .next-pop');
const items = await page.$$eval('#modal .next-pop [data-next-choice]', bs => bs.map(button => button.textContent.replace(/\s+/g, ' ').trim()));
assert.equal(items.length, 3);
assert.match(items[0], new RegExp(`^1 ${await name(0)}`));
assert.equal(await page.getAttribute('#modal .next-pop .hl', 'data-next-choice'), '1');
await page.screenshot({ path: 'shots/heading-list.png' });
// back to the first: the mark moves; nothing happens until Apply
await page.click('#modal .next-pop [data-next-choice="0"]');
assert.match(await page.textContent('#modal .next-line'), new RegExp(`Heading for\\s*${await name(0)}`));
const m0 = await mark();
assert.deepEqual(m0.ring, [0], 'the ring at the first stop');
assert.ok(m0.inBack, 'the triangle on the way back');
assert.ok(Math.abs(m0.x - m0.lineX) < 0.6, `in line with the line (${m0.x} vs ${m0.lineX})`);
const back = await page.evaluate(() => { const dotRect = document.querySelector('#modal .add-stop-row .dot').getBoundingClientRect(), backRect = document.querySelector('#modal .route-back .dot svg').getBoundingClientRect(), triRect = document.querySelector('#modal .heading-tri').getBoundingClientRect(); return { open: dotRect.bottom, top: backRect.top, h: backRect.height, mid: triRect.top + triRect.height / 2 }; });
assert.ok(back.h > 40, `the arrow made longer for it (${back.h})`);
const curl = back.top + 35; // (where its stem curls)
assert.ok(Math.abs(back.mid - (back.open + curl) / 2) < 0.6, `halfway down the arrow's stem (${JSON.stringify(back)})`);
assert.equal((await train()).nextIdx, 1, 'not until Apply');
// chosen: kept, even as the train goes on meanwhile
await page.evaluate(id => { const { game, advance } = window.__game, train = game.trains.find(candidate => candidate.id === id); for (let day = 0; day < 400 && !(train.state === 'moving' && train.nextIdx === 2); day += 0.05) advance(game, 0.05); }, id);
await page.waitForTimeout(1200);
assert.deepEqual((await mark()).ring, [0], 'chosen: kept');
await page.screenshot({ path: 'shots/heading-changed.png' });
const head = await page.evaluate(id => ({ ...window.__game.scene.trainHead(id) }), id);
await page.click('#modal [data-buy]');
await page.waitForTimeout(400);
const now = await train();
assert.equal(now.state, 'moving'); assert.equal(now.nextIdx, 0, 'Applied: heading for the first stop');
const head2 = await page.evaluate(id => ({ ...window.__game.scene.trainHead(id) }), id);
assert.ok(Math.hypot(head2.x - head.x, head2.y - head.y) < 8, `no jump on the map (${JSON.stringify([head, head2])})`);
// a refit without touching it: left alone
await open();
assert.match(await page.textContent('#modal .next-line'), new RegExp(`Heading for\\s*${await name(0)}`));
await page.click('#modal [data-buy]');
await page.waitForTimeout(300);
assert.equal((await train()).nextIdx, 0, 'left alone');

assert.deepEqual(errors, []);
await browser.close();
console.log('heading ok');
