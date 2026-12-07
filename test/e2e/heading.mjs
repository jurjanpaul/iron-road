// Refitting a train, where it heads next: "Heading for Birch ▾" above the route, a list of its stops, and a mark on
// the route line at that stop ("heading here"). Another stop chosen: with Apply the train heads there, on from where it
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
assert.equal(await p.locator('#modal [data-pick-next], #modal .heading-mark').count(), 0, 'not in Buy');
await closeModals(p);

// the refit: where it heads, above the route, and the mark at that stop
const open = async () => { await pickTrain(p, id); await p.click(`#side [data-edit="${id}"]`); await p.waitForSelector('#modal [data-buy]'); };
await open();
assert.match(await p.textContent('#modal .next-line'), new RegExp(`Heading for\\s*${await name(1)}`));
assert.equal(await p.locator('#modal .plan-stop[data-k="1"] .heading-mark').count(), 1, 'the mark at stop 2');
assert.equal(await p.locator('#modal .heading-mark').count(), 1, 'and only there');
const nextBox = await p.locator('#modal .next-line').boundingBox(), planBox = await p.locator('#modal .plan-list').boundingBox();
assert.ok(nextBox.y < planBox.y, 'above the route');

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
assert.equal(await p.locator('#modal .heading-mark').count(), 1);
assert.equal(await p.locator('#modal .route-back .heading-mark, #modal .plan-stop[data-k="0"] .heading-mark').count(), 1, 'the mark for the first stop');
assert.equal((await train()).nextIdx, 1, 'not until Apply');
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
