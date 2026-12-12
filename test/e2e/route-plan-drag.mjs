// Removing stops and arranging wagons in the route-and-wagons control: a small × right of each stop's station box;
// "— no station —" first in a stop's station list; a stop dragged out over any side of the list is removed (Undo brings
// it back); a wagon dragged along its train moves there, onto another stop's train moves there, beyond the edge of the
// whole list is taken off. By mouse or touch, at once, in any direction.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, setRoute, addWagon, planOnPage, takeOff, buildStations } from '../browser.mjs';

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, hasTouch: true });
const page = await ctx.newPage();
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const ids = await buildStations(page, 5);
await page.evaluate(() => { window.__game.game.speed = 0; });
const [first, second, third, fourth] = ids;
await closeModals(page);
await page.keyboard.press('b');
await page.waitForSelector('#modal .buy');
await setRoute(page, [first, second, third, fourth]);
const stations = async () => (await planOnPage(page)).map(stop => stop.station);
const card = index => page.locator('#modal .plan-stop').nth(index);
const centre = async loc => { const rect = await loc.boundingBox(); return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }; };
const list = async () => page.locator('#modal .plan-list').boundingBox();

// a small × right of each stop's station box removes that stop (Undo brings it back); no Remove last stop; Add stop
// the full width
const xs = await page.evaluate(() => [...document.querySelectorAll('#modal .plan-stop')].map(card => {
  const unstop = card.querySelector('.unstop'), box = card.querySelector('.station-pick');
  if (!unstop) return null;
  const rect = unstop.getBoundingClientRect(), boxRect = box.getBoundingClientRect();
  return { right: rect.left >= boxRect.right - 1, row: Math.abs((rect.top + rect.bottom) / 2 - (boxRect.top + boxRect.bottom) / 2) < 3, plain: !unstop.matches('.btn') && unstop.textContent.trim() === '×' };
}));
assert.deepEqual(xs, Array(4).fill({ right: true, row: true, plain: true }), 'a plain × right of every station box');
assert.equal(await page.locator('#modal [data-remove-last]').count(), 0, 'no Remove last stop');
await card(1).locator('.unstop').click();
assert.deepEqual(await stations(), [first, third, fourth], 'stop 2 removed');
await page.click('#modal .undo-toast [data-undo]');
assert.deepEqual(await stations(), [first, second, third, fourth], 'undone');

// "— no station —" in stop 2's list removes stop 2
await page.click('#modal [data-pick-station="1"]');
await page.click('#modal .pick-pop .no-station');
assert.deepEqual(await stations(), [first, third, fourth]);
assert.match(await page.textContent('#modal .undo-toast'), /removed/);
await page.click('#modal .undo-toast [data-undo]');
assert.deepEqual(await stations(), [first, second, third, fourth]);

// a stop dragged out over each side of the list (mouse): red while outside, "Release to remove"; removed
async function dragOut(index, to) {
  const handle = await centre(card(index).locator('.handle')), listBox = await list();
  const end = { left: { x: listBox.x - 40, y: handle.y }, right: { x: listBox.x + listBox.width + 40, y: handle.y }, top: { x: handle.x, y: listBox.y - 50 }, bottom: { x: handle.x, y: listBox.y + listBox.height + 50 } }[to];
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  for (let step = 1; step <= 12; step++) await page.mouse.move(handle.x + ((end.x - handle.x) * step) / 12, handle.y + ((end.y - handle.y) * step) / 12);
  const shown = await page.evaluate(() => { const card = document.querySelector('#modal .plan-stop.dragging'); return { out: card?.classList.contains('drop-out'), text: card?.textContent.includes('Release to remove') }; });
  await page.mouse.up();
  await page.waitForTimeout(150);
  return shown;
}
for (const side of ['left', 'right', 'top', 'bottom']) {
  const before = await stations(), index = 1, gone = before[index];
  const shown = await dragOut(index, side);
  assert.deepEqual(shown, { out: true, text: true }, `${side}: red, Release to remove`);
  assert.deepEqual(await stations(), before.filter((_, j) => j !== index), `dragged out over the ${side}: removed`);
  await page.click('#modal .undo-toast [data-undo]');
  assert.deepEqual(await stations(), before, 'undone');
  void gone;
}
// dragged a little way and back: not removed
{
  const handle = await centre(card(1).locator('.handle'));
  await page.mouse.move(handle.x, handle.y); await page.mouse.down();
  await page.mouse.move(handle.x + 30, handle.y + 10, { steps: 4 }); await page.mouse.move(handle.x, handle.y, { steps: 4 });
  await page.mouse.up();
  assert.deepEqual(await stations(), [first, second, third, fourth], 'not out: nothing removed');
}

// wagons: stop 1 with mail, passengers, coal (in that order; drawn heading right, so the coal leftmost)
while ((await planOnPage(page))[0].wagons.length) await takeOff(page, 0);
for (const type of ['mail', 'passengers', 'coal']) await addWagon(page, 0, type);
const wagons = async () => (await planOnPage(page))[0].wagons;
assert.deepEqual(await wagons(), ['mail', 'passengers', 'coal']);
const wagon = index => card(0).locator('.train .w').nth(index); // (index: from the left)
// the leftmost (coal) dragged to the right, beside the engine: now first in the list (next to the engine)
{
  const from = await centre(wagon(0)), to = await centre(wagon(2));
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  for (let step = 1; step <= 10; step++) await page.mouse.move(from.x + ((to.x + 20 - from.x) * step) / 10, from.y);
  assert.equal(await page.locator('#modal .plan-stop:first-child .wagon-slot').count(), 1, 'a mark where it will go');
  await page.mouse.up();
  assert.deepEqual(await wagons(), ['coal', 'mail', 'passengers'], 'moved beside the engine');
}
// dragged onto stop 2 (its own wagons, copied from stop 1 when it was added): moved there, the mail added where the
// mark showed
const plan = async () => planOnPage(page);
const dragTo = async (fromLoc, to, steps = 12) => {
  const from = await centre(fromLoc);
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  for (let step = 1; step <= steps; step++) await page.mouse.move(from.x + ((to.x - from.x) * step) / steps, from.y + ((to.y - from.y) * step) / steps);
};
{
  const was = (await plan())[1].wagons;
  const wagonBox = await card(1).locator('.train .w').first().boundingBox(); // (stop 2's leftmost wagon)
  await dragTo(wagon(1), { x: wagonBox.x + 4, y: wagonBox.y + wagonBox.height / 2 });
  const shown = await page.evaluate(() => ({ target: !!document.querySelector('#modal .plan-stop[data-k="1"].wagon-target'), slot: !!document.querySelector('#modal .plan-stop[data-k="1"] .wagon-slot') }));
  assert.deepEqual(shown, { target: true, slot: true }, 'stop 2 marked, a mark in its train');
  await page.mouse.up();
  const now = await plan();
  assert.deepEqual(now[0].wagons, ['coal', 'passengers'], 'gone from stop 1');
  assert.deepEqual(now[1].wagons, [...was, 'mail'], 'stop 2: the mail at its back');
}
// out of its card but still over the list (between stops 2 and 3): not taken off; beyond the list's edge: taken off,
// red, "Release to take off"
{
  const listBox = await list();
  await dragTo(wagon(0), { x: listBox.x + listBox.width + 40, y: listBox.y + 40 });
  const shown = await page.evaluate(() => ({ out: !!document.querySelector('#modal .plan-stop.wagon-out'), text: !!document.querySelector('.wagon-drag')?.textContent.includes('Release to take off') }));
  assert.deepEqual(shown, { out: true, text: true }, 'beyond the list: red, Release to take off');
  await page.mouse.up();
  assert.deepEqual(await wagons(), ['coal'], 'the passengers taken off');
  // back to two for what follows
  await addWagon(page, 0, 'passengers');
}
assert.deepEqual(await wagons(), ['coal', 'passengers']);

// touch: a drag on a wagon moves the wagon at once, whichever way (not the dialog)
const cdp = await ctx.newCDPSession(page);
const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
{
  const from = await centre(wagon(0)), to = await centre(wagon(1));
  await touch('touchStart', from.x, from.y);
  for (let step = 1; step <= 10; step++) await touch('touchMove', from.x + ((to.x + 30 - from.x) * step) / 10, from.y);
  await touch('touchEnd');
  await page.waitForTimeout(150);
  assert.deepEqual(await wagons(), ['passengers', 'coal'], 'dragged sideways by touch, at once: moved');
}
{
  const from = await centre(wagon(0)), listBox = await list();
  await touch('touchStart', from.x, from.y);
  for (let step = 1; step <= 10; step++) await touch('touchMove', from.x, from.y + ((listBox.y + listBox.height + 40 - from.y) * step) / 10);
  await touch('touchEnd');
  await page.waitForTimeout(150);
  assert.deepEqual(await wagons(), ['passengers'], 'dragged down past the list by touch, at once: taken off');
}
// a stop dragged out by touch (its grip needs no holding)
{
  const handle = await centre(card(3).locator('.handle')), listBox = await list();
  await touch('touchStart', handle.x, handle.y);
  for (let step = 1; step <= 10; step++) await touch('touchMove', handle.x + ((listBox.x + listBox.width + 40 - handle.x) * step) / 10, handle.y);
  await touch('touchEnd');
  await page.waitForTimeout(150);
  assert.deepEqual(await stations(), [first, second, third], 'by touch: removed');
}
await page.screenshot({ path: 'shots/route-plan-drag.png' });

assert.deepEqual(errors, []);
await browser.close();
console.log('route-plan-drag ok');
