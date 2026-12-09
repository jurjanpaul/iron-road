// Refitting a train, where it heads next: "Heading for Birch ▾" under the route, a list of its stops; on the route
// line, a cream ring round that stop's dot, and a triangle midway on the line into it (for the first stop: halfway
// down the arrow back to it, made longer for it), its flat point as wide as the line and in line with it. Another stop chosen: with Apply the train heads there, on from where it
// is (no jump on the map; reversing only at a station). Not touched: a refit leaves where it heads alone. Not in Buy.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, pickTrain, buildStations } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const ids = await buildStations(p, 3);
await closeModals(p);
// a train calling at all three, on its way to the second
const id = await p.evaluate(ids => {
  const { game, api, advance } = window.__game;
  const t = api.buyTrain(game, api.availableLocos(game)[0].id, ['mail'], ids).train;
  for (let d = 0; d < 400 && !(t.state === 'moving' && t.nextIdx === 1 && t.seg >= 2); d += 0.05) advance(game, 0.05);
  return t.id;
}, ids);
const train = () => p.evaluate(id => { const t = window.__game.game.trains.find(t => t.id === id); return { state: t.state, nextIdx: t.nextIdx, seg: t.seg }; }, id);
assert.equal((await train()).nextIdx, 1, '(on its way to the second stop)');
const name = k => p.evaluate(i => window.__game.game.stations[i].name, ids[k]);

// Buy: nothing of this
await p.keyboard.press('b');
await p.waitForSelector('#modal .plan');
assert.equal(await p.locator('#modal [data-pick-next], #modal .plan-stop.marked, #modal .heading-tri').count(), 0, 'not in Buy');
await closeModals(p);

// the refit: where it heads, above the route, and the mark at that stop
const open = async () => { await closeModals(p); await pickTrain(p, id); await p.click(`#side [data-edit="${id}"]`); await p.waitForSelector('#modal [data-buy]'); };
await open();
// (in a wide dialog too: each train's engine at the right, Add wagon under it, and its list hanging inside the dialog)
{
  const r = await p.evaluate(() => {
    const row = document.querySelector('#modal .plan-stop'), e = row.querySelector('.train .engine').getBoundingClientRect(), b = row.querySelector('.add-wagon').getBoundingClientRect();
    const edge = row.querySelector('.plan-wagons').getBoundingClientRect();
    return { engine: e.right, button: b.right, edge: edge.right };
  });
  assert.ok(Math.abs(r.engine - r.button) < 1.5, `Add wagon under the engine (${JSON.stringify(r)})`);
  assert.ok(Math.abs(r.engine - r.edge) < 1.5, `the engine at the right (${JSON.stringify(r)})`);
  await p.click('#modal .plan-stop .add-wagon');
  await p.waitForSelector('#modal .wagons-pop');
  const fit = await p.evaluate(() => { const s = document.querySelector('#modal .sheet').getBoundingClientRect(), l = document.querySelector('.wagons-pop').getBoundingClientRect(), b = document.querySelector('#modal .plan-stop .add-wagon').getBoundingClientRect(); return { sheet: [s.left, s.right], list: [l.left, l.right], button: b.right }; });
  assert.ok(fit.list[0] >= fit.sheet[0] && fit.list[1] <= fit.sheet[1], `the list inside the dialog (${JSON.stringify(fit)})`);
  assert.ok(Math.abs(fit.list[1] - fit.button) < 1.5, `hanging from the button's right edge (${JSON.stringify(fit)})`);
  await p.click('.wagons-pop [data-pick-close]');
  await p.waitForSelector('.wagons-pop', { state: 'detached' });
}
assert.match(await p.textContent('#modal .next-line'), new RegExp(`Heading for\\s*${await name(1)}`));
// the ring, and the triangle on the line between stop 1 and stop 2, in line with it and midway
const mark = () => p.evaluate(() => {
  const m = document.querySelector('#modal'), ring = [...m.querySelectorAll('.plan-stop.marked')].map(li => +li.dataset.k);
  const tri = m.querySelector('.heading-tri'), t = tri?.getBoundingClientRect();
  const li = m.querySelector('.plan-stop'), cs = getComputedStyle(li, '::before'), lineX = li.getBoundingClientRect().left + parseFloat(cs.left) + parseFloat(cs.width) / 2;
  const shadow = ring.length ? getComputedStyle(m.querySelector('.plan-stop.marked .num')).boxShadow : '';
  return { ring, tris: m.querySelectorAll('.heading-tri').length, x: t && t.left + t.width / 2, mid: t && t.top + t.height / 2, top: t?.top, lineX, shadow, inBack: !!tri?.closest('.route-back') };
});
const m1 = await mark();
assert.deepEqual(m1.ring, [1], 'a ring at stop 2 only');
assert.match(m1.shadow, /rgb\(2[34]\d, 2[23]\d, 2[01]\d\)/, `cream (${m1.shadow})`);
assert.equal(m1.tris, 1);
assert.ok(Math.abs(m1.x - m1.lineX) < 0.6, `the triangle in line with the line (${m1.x} vs ${m1.lineX})`);
// (measured at one moment: the dialog may still be settling)
const between = await p.evaluate(() => { const d = [...document.querySelectorAll('#modal .plan-stop .num')].map(n => n.getBoundingClientRect()), t = document.querySelector('#modal .heading-tri').getBoundingClientRect(); return { mid: t.top + t.height / 2, a: d[0].bottom, b: d[1].top }; });
assert.ok(Math.abs(between.mid - (between.a + between.b) / 2) < 0.6, `midway between stop 1 and stop 2 (${JSON.stringify(between)})`);
const nextBox = await p.locator('#modal .next-line').boundingBox(), endBox = await p.locator('#modal .route-end').boundingBox();
assert.ok(nextBox.y > endBox.y + endBox.height - 1, 'under the route (and its Add stop)');

// kept up to date: the train calls at stop 2 and leaves for stop 3 while the dialog is open; the ring moves on
await p.evaluate(id => { const { game, advance } = window.__game, t = game.trains.find(t => t.id === id); for (let d = 0; d < 400 && !(t.state === 'moving' && t.nextIdx === 2); d += 0.05) advance(game, 0.05); }, id);
await p.waitForTimeout(1200);
assert.deepEqual((await mark()).ring, [2], 'live: on to stop 3');
assert.match(await p.textContent('#modal .next-line'), new RegExp(`Heading for\\s*${await name(2)}`));
await closeModals(p); // (and what news came meanwhile)
// (back to where it was: on its way to stop 2)
await p.evaluate(id => { const { game, advance } = window.__game, t = game.trains.find(t => t.id === id); for (let d = 0; d < 800 && !(t.state === 'moving' && t.nextIdx === 1 && t.seg >= 2); d += 0.05) advance(game, 0.05); }, id);
await open();
assert.deepEqual((await mark()).ring, [1]);

// the list: the route's stops, in order, numbered; the one it heads for marked
await p.click('#modal [data-pick-next]');
await p.waitForSelector('#modal .next-pop');
const items = await p.$$eval('#modal .next-pop [data-next-choice]', bs => bs.map(b => b.textContent.replace(/\s+/g, ' ').trim()));
assert.equal(items.length, 3);
assert.match(items[0], new RegExp(`^1 ${await name(0)}`));
assert.equal(await p.getAttribute('#modal .next-pop .hl', 'data-next-choice'), '1');
await p.screenshot({ path: 'shots/heading-list.png' });
// back to the first: the mark moves; nothing happens until Apply
await p.click('#modal .next-pop [data-next-choice="0"]');
assert.match(await p.textContent('#modal .next-line'), new RegExp(`Heading for\\s*${await name(0)}`));
const m0 = await mark();
assert.deepEqual(m0.ring, [0], 'the ring at the first stop');
assert.ok(m0.inBack, 'the triangle on the way back');
assert.ok(Math.abs(m0.x - m0.lineX) < 0.6, `in line with the line (${m0.x} vs ${m0.lineX})`);
const back = await p.evaluate(() => { const o = document.querySelector('#modal .add-stop-row .dot').getBoundingClientRect(), r = document.querySelector('#modal .route-back .dot svg').getBoundingClientRect(), t = document.querySelector('#modal .heading-tri').getBoundingClientRect(); return { open: o.bottom, top: r.top, h: r.height, mid: t.top + t.height / 2 }; });
assert.ok(back.h > 40, `the arrow made longer for it (${back.h})`);
const curl = back.top + 35; // (where its stem curls)
assert.ok(Math.abs(back.mid - (back.open + curl) / 2) < 0.6, `halfway down the arrow's stem (${JSON.stringify(back)})`);
assert.equal((await train()).nextIdx, 1, 'not until Apply');
// chosen: kept, even as the train goes on meanwhile
await p.evaluate(id => { const { game, advance } = window.__game, t = game.trains.find(t => t.id === id); for (let d = 0; d < 400 && !(t.state === 'moving' && t.nextIdx === 2); d += 0.05) advance(game, 0.05); }, id);
await p.waitForTimeout(1200);
assert.deepEqual((await mark()).ring, [0], 'chosen: kept');
await p.screenshot({ path: 'shots/heading-changed.png' });
const head = await p.evaluate(id => ({ ...window.__game.scene.trainHead(id) }), id);
await p.click('#modal [data-buy]');
await p.waitForTimeout(400);
const now = await train();
assert.equal(now.state, 'moving'); assert.equal(now.nextIdx, 0, 'Applied: heading for the first stop');
const head2 = await p.evaluate(id => ({ ...window.__game.scene.trainHead(id) }), id);
assert.ok(Math.hypot(head2.x - head.x, head2.y - head.y) < 8, `no jump on the map (${JSON.stringify([head, head2])})`);
// a refit without touching it: left alone
await open();
assert.match(await p.textContent('#modal .next-line'), new RegExp(`Heading for\\s*${await name(0)}`));
await p.click('#modal [data-buy]');
await p.waitForTimeout(300);
assert.equal((await train()).nextIdx, 0, 'left alone');

assert.deepEqual(errors, []);
await b.close();
console.log('heading ok');
