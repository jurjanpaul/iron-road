// Rivals, rate wars, the stock market and takeovers, through the UI.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, closeModals, collectErrors, buildLine, tileOnScreen, setRoute, addWagon } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const dismiss = async () => {
  await closeModals(p, { max: 40, wait: 60, selector: '#modal:not([hidden]) .paper [data-close]' });
};
const toScreen = t => tileOnScreen(p, t);
const click = async t => { const q = await toScreen(t); await p.mouse.click(q.x, q.y); await p.waitForTimeout(250); };

// a working line of our own, then two years go by
await buildLine(p, { bigTown: true, cars: ['mail', 'passengers', 'passengers'] });
await p.evaluate(() => window.__game.advance(window.__game.game, 720));
await p.waitForTimeout(500);
await dismiss();
const rivals = await p.evaluate(() => window.__game.game.rivals.map(r => ({ id: r.id, name: r.name, stations: window.__game.game.stations.filter(s => s.owner === r.id).length })));
assert.ok(rivals.length >= 1 && rivals[0].stations >= 2, `rivals built: ${JSON.stringify(rivals)}`);
await p.screenshot({ path: 'shots/rival-01-map.png' });

// a rival station: look at it
const rs = await p.evaluate(id => { const s = window.__game.game.stations.find(s => s.owner === id); window.__game.scene.centerOn((s.x + 0.5) * 32, (s.y + 0.5) * 32, 1.5); return { x: s.x, y: s.y }; }, rivals[0].id);
await p.waitForTimeout(400);
await p.keyboard.press('i');
await click(rs);
assert.match(await p.textContent('#focus-kind'), new RegExp(`Rival .*${rivals[0].name}`));
assert.match(await p.textContent('#context'), new RegExp(`of\\s+${rivals[0].name}`));
await p.screenshot({ path: 'shots/rival-02-station.png' });
// a company's name is a link to its main station (the one that earned it most; at first its oldest)
const mainOf = id => p.evaluate(i => { const { game, api } = window.__game; const s = api.mainStation(game, i); return s && { name: s.name, x: s.x, y: s.y }; }, id);
const goesToMain = async (link, id, what) => {
  await p.evaluate(() => window.__game.scene.centerOn(0, 0, 1.5));
  await link.click();
  await p.waitForTimeout(400);
  const main = await mainOf(id);
  assert.equal(await p.textContent('#focus-name'), main.name, `${what}: its main station in focus`);
  assert.ok(await p.locator('#modal').isHidden(), `${what}: any pop-up closed`);
  const c = await p.evaluate(() => { const { scene } = window.__game; const v = scene.viewport(); return { x: (v.x + v.w / 2) / 32, y: (v.y + v.h / 2) / 32 }; });
  assert.ok(Math.hypot(c.x - main.x - 0.5, c.y - main.y - 0.5) < 2, `${what}: the map brought to it`);
};
await goesToMain(p.locator(`#context [data-company="${rivals[0].id}"]`).first(), rivals[0].id, 'from a rival station');
const earnedShown = async id => {
  const s = await p.evaluate(i => { const { game, api } = window.__game; const s = api.mainStation(game, i); return { earned: Math.round(s.earned ?? 0) }; }, id);
  const text = await p.textContent('#context');
  return { shown: /Earned so far/.test(text), right: text.includes(`$${s.earned.toLocaleString('en-US')}`) };
};
assert.equal((await earnedShown(rivals[0].id)).shown, false, "a rival's earnings are its own business");
// in the news
await p.click('#news-btn');
const newsLink = p.locator(`#modal [data-company="${rivals[0].id}"]`).first();
assert.ok(await newsLink.count(), 'the company named in the news is a link');
await goesToMain(newsLink, rivals[0].id, 'from the news');

// the stock market: our railroad buys a block of the rival with its own cash
await p.click('#finance-btn');
await p.click('[data-tab="stocks"]');
// on the stock market: each rival railroad with a station, a link (never yours)
for (const r of rivals) assert.ok(await p.locator(`#modal .stocks [data-company="${r.id}"]`).count(), `${r.name} a link`);
assert.equal(await p.locator('[data-company="0"]').count(), 0, 'yours is never a link');
assert.match(await p.textContent('#modal .stocks'), new RegExp(await p.evaluate(() => window.__game.game.company)), 'though named');
await goesToMain(p.locator(`#modal .stocks [data-company="${rivals[0].id}"]`).first(), rivals[0].id, 'from the stock market');
await p.click('#finance-btn');
await p.click('[data-tab="stocks"]');
// not every name, though: not in the chart's legend, nor who holds the shares
assert.equal(await p.locator('#modal .legend [data-company]').count(), 0, 'no links in the legend');
assert.equal(await p.locator('#modal .stocks small [data-company]').count(), 0, 'no links in who holds the shares');
// your own station's panel: what it has earned so far
const ownMain = await p.evaluate(() => { const { game, api } = window.__game; return api.mainStation(game, 0).id; });
await p.click('#modal [data-close]');
await p.click('#trains-btn');
await goesToMain(p.locator(`#modal .train-list [data-place="s:${ownMain}"]`).first(), 0, 'your station, from the Trains list');
assert.deepEqual(await earnedShown(0), { shown: true, right: true }, 'your station: earned so far');
const heads = await p.locator('#context h4').evaluateAll(hs => hs.map(h => h.firstChild.textContent.trim().toLowerCase()));
assert.deepEqual(heads.slice(heads.indexOf('trains calling'), heads.indexOf('trains calling') + 3), ['trains calling', 'earned so far', 'improvements'], `between Trains calling and Improvements: ${heads}`);
assert.equal(await p.locator('#context .stats').count(), 0, 'a plain item, no box');
await p.click('#finance-btn');
await p.click('[data-tab="stocks"]');
// one chart: each railroad's total share value since the start, a line each
const lines = await p.evaluate(() => window.__game.api.marketHistory(window.__game.game).length);
assert.ok(lines >= 2);
assert.equal(await p.locator('.share-chart path.series').count(), lines, 'a line per railroad');
assert.equal(await p.locator('.share-chart .legend-item').count(), lines, 'a legend');
const latest = await p.textContent('.share-chart .readout');
assert.match(latest, /\$/, 'the latest values read out below the chart');
const box = await p.locator('.share-chart svg').boundingBox();
await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
await p.waitForFunction(t => document.querySelector('.share-chart .readout').textContent !== t, latest);
assert.match(await p.textContent('.share-chart .readout'), /\$/, 'hovering reads that month');
await p.screenshot({ path: 'shots/rival-03a-chart.png' });
const cash0 = await p.evaluate(() => window.__game.game.cash);
const book0 = await p.evaluate(() => window.__game.api.bookValue(window.__game.game));
await p.click(`[data-buy="${rivals[0].id}"]`);
assert.equal(await p.evaluate(id => window.__game.game.rivals[id - 1].stock.holders[0], rivals[0].id), 10000, 'bought a block');
const BLOCK_COST = cash0 - await p.evaluate(() => window.__game.game.cash);
assert.ok(BLOCK_COST > 0, 'paid by the railroad');
assert.match(await p.textContent('.report.stocks'), /you 10%/);
assert.doesNotMatch(await p.textContent('#modal'), /fortune|personal|your own money/i, "no personal money");
assert.ok(await p.evaluate(({ b0, cost }) => window.__game.api.bookValue(window.__game.game) > b0 - 0.5 * cost, { b0: book0, cost: BLOCK_COST }), 'the block counts in book value: it lost less than half its cost');
// no public stock left: a tender offer for its treasury's shares
await p.click('#modal [data-close]');
await p.evaluate(id => { const { game } = window.__game; game.cash = 1e9; game.rivals[id - 1].stock.holders = { 0: 40000, [id]: 60000 }; }, rivals[0].id);
await p.click('#finance-btn');
await p.click('[data-tab="stocks"]');
assert.equal(await p.locator(`[data-buy="${rivals[0].id}"][disabled]`).count(), 1, 'nothing for sale to the public');
const offer = p.locator(`[data-tender="${rivals[0].id}"][data-holder="${rivals[0].id}"]`);
assert.match(await offer.textContent(), /Tender for its treasury’s 60%/);
await p.screenshot({ path: 'shots/rival-03b-tender.png' });
await offer.click();
assert.equal(await p.evaluate(id => window.__game.game.rivals[id - 1].stock.holders[0], rivals[0].id), 100000, '100% after the tender');
await p.evaluate(id => { window.__game.game.rivals[id - 1].stock.holders = { 0: 10000 }; }, rivals[0].id); // back to the story below
await p.screenshot({ path: 'shots/rival-03-stocks.png' });
await p.click('#modal [data-close]');
// your own railroad holding 90% of itself: no more treasury stock, and the row says why
await p.evaluate(() => { window.__game.game.stock.holders = { 0: 90000 }; });
await p.click('#finance-btn');
await p.click('[data-tab="stocks"]');
assert.equal(await p.locator('[data-buy="0"][disabled]').count(), 1, 'your own stock: no more to buy');
assert.match(await p.textContent('.report.stocks'), /At least 10% of its shares must stay outside its treasury/);
await p.screenshot({ path: 'shots/rival-03c-treasury.png' });
await p.evaluate(() => { window.__game.game.stock.holders = {}; });
await p.click('#modal [data-close]');

// a rate war: with the track tool, lay a line from our station into a rival's station
const target = await p.evaluate(() => {
  const { game, scene, api: m } = window.__game;
  game.cash = 5e7;
  const from = game.stations[0];
  const theirs = game.stations.filter(s => s.owner !== 0 && m.findBuildPath(game.world, from, s, 0))
    .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
  const d = Math.max(Math.abs(theirs.x - from.x), Math.abs(theirs.y - from.y)) + 4;
  scene.centerOn((from.x + theirs.x + 1) * 16, (from.y + theirs.y + 1) * 16, Math.min(1.5, 700 / (d * 32)));
  return { from: { x: from.x, y: from.y, id: from.id }, to: { x: theirs.x, y: theirs.y, id: theirs.id, owner: theirs.owner } };
});
await p.waitForTimeout(400);
await p.keyboard.press('t');
await click(target.from);
await click(target.to);
// (the rival may be fighting for one of ours already: the war we look for is the one we started)
const war = await p.evaluate(() => window.__game.game.rateWars.filter(w => w.owners[0] === 0).map(w => ({ stations: w.stations, owners: w.owners })));
assert.equal(war.length, 1, 'a rate war started');
assert.deepEqual([war[0].stations[1], war[0].owners[0], war[0].owners[1]], [target.to.id, 0, target.to.owner], 'we challenge their station');
await p.waitForTimeout(300);
await dismiss();
await p.keyboard.press('i');
await p.evaluate(([x, y]) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, 1.5), [target.to.x, target.to.y]);
await p.waitForTimeout(300);
await click(target.to);
assert.match(await p.textContent('#context'), /Rate war for/);
await p.screenshot({ path: 'shots/rival-04-ratewar.png' });
// during the war our trains may call at the contested station
await p.keyboard.press('b');
await p.waitForSelector('.buy');
await setRoute(p, [target.from.id]);
await p.click('#modal [data-add-stop]');
const contested = p.locator(`#modal [data-station-choice="${target.to.id}"]`);
assert.match(await contested.textContent(), /rate war/);
await contested.click();
await addWagon(p, 0, 'mail');
await p.screenshot({ path: 'shots/rival-04b-route.png' });
await p.click('[data-buy]');
const bought = await p.evaluate(id => window.__game.game.trains.at(-1).route.some(s => s.station === id), target.to.id);
assert.ok(bought, 'a train to the contested station');
await dismiss();
// the war is fought for a year; then the loser's line into the station disappears
const end = await p.evaluate(id => {
  const { game } = window.__game;
  const s = game.stations[id];
  s.type = 'terminal'; s.improvements.push('hotel', 'restaurant', 'postoffice'); // they win
  window.__game.advance(game, 30 * 13);
  const ours = game.world.trackOwner.reduce((n, o) => n + (o === 0), 0);
  return { wars: game.rateWars.filter(w => w.stations.includes(id)).length, all: JSON.stringify(game.rateWars.map(w => w.stations)), owner: s.owner, linkedToUs: [...Array(8).keys()].some(d => {
    if (!(game.world.track[s.y * game.world.w + s.x] & (1 << d))) return false;
    const DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
    return game.world.trackOwner[(s.y + DIRS[d][1]) * game.world.w + s.x + DIRS[d][0]] === 0;
  }), ours };
}, target.to.id);
assert.equal(end.wars, 0, `the war over that station is over (${end.all})`);
assert.notEqual(end.owner, 0, 'they kept their station');
assert.equal(end.linkedToUs, false, 'our line into it is gone');
await dismiss();
await p.evaluate(([x, y]) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, 1.2), [target.to.x, target.to.y]);
await p.waitForTimeout(500);
await p.screenshot({ path: 'shots/rival-05-war-lost.png' });

// a takeover: with a majority, the Take over button merges the rival into us
await p.evaluate(id => { const s = window.__game.game.rivals[id - 1].stock; s.holders[0] = Math.ceil(s.shares * 0.6); }, rivals[0].id);
await p.click('#finance-btn');
await p.click('[data-tab="stocks"]');
// with a majority it can be operated at arm's length…
await p.click(`[data-operate="${rivals[0].id}"]`);
await p.waitForSelector('.operate');
assert.match(await p.textContent('.operate'), new RegExp(rivals[0].name));
const before = await p.evaluate(id => [window.__game.game.cash, window.__game.game.rivals[id - 1].cash], rivals[0].id);
await p.evaluate(id => { window.__game.game.rivals[id - 1].cash = Math.max(window.__game.game.rivals[id - 1].cash, 300000); }, rivals[0].id);
const theirs0 = await p.evaluate(id => window.__game.game.rivals[id - 1].cash, rivals[0].id);
await p.click('[data-op-take="100000"]');
assert.deepEqual(await p.evaluate(id => [window.__game.game.cash, window.__game.game.rivals[id - 1].cash], rivals[0].id), [before[0] + 100000, theirs0 - 100000], 'took $100,000 from its treasury');
// order it to build: From and To start empty, and the order waits for both
const value = sel => p.locator(sel).evaluate(e => e.value);
const cleared = async when => {
  assert.deepEqual([await value('#op-from'), await value('#op-to')], ['', ''], `From and To empty ${when}`);
  assert.ok(await p.locator('[data-op-build]').isDisabled(), `no order to give ${when}`);
};
await cleared('to begin with');
const pickFrom = () => p.selectOption('#op-from', { index: 1 }); // the first town (after the empty choice)
await pickFrom();
assert.equal(await value('#op-to'), '', 'To still empty once From is chosen');
assert.ok(await p.locator('[data-op-build]').isDisabled());
const towns = '#op-to option:not([value=""])';
const options = await p.locator(towns).count();
const alphabetical = async sel => { const names = await p.locator(sel).evaluateAll(els => els.map(e => e.textContent.split(' · ')[0])); assert.deepEqual(names, [...names].sort((x, y) => x.localeCompare(y)), `${sel} alphabetical`); };
await alphabetical('#op-from option:not([value=""])');
// the nearest towns and the towns and cities further afield: one list, alphabetical, with distances in miles
assert.equal(await p.locator('#op-to optgroup').count(), 0, 'one list, not groups');
await alphabetical(towns);
assert.ok(await p.locator(towns).evaluateAll(els => els.every(e => / · \d+ miles/.test(e.textContent))), 'each with its distance');
const pickTo = k => p.selectOption('#op-to', { index: k + 1 });
await pickTo(0);
assert.ok(await p.locator('[data-op-build]').isEnabled(), 'From and To chosen: the order can be given');
assert.ok(options > 0, 'towns to build to');
await p.screenshot({ path: 'shots/rival-04d-operate.png' });
// the outcome shows right there, under the button: why not…
await p.evaluate(id => { window.__game.game.rivals[id - 1].cash = 0; }, rivals[0].id);
await p.click('[data-op-build]');
const failed = p.locator('.operate .op-result');
assert.ok(await failed.isVisible(), 'the outcome is shown in the dialog');
await cleared('after a failed order');
assert.match(await failed.getAttribute('class'), /\bwarn\b/);
assert.match(await failed.textContent(), /cash|way|room|linked|yours/i, 'and why it could not');
// …or what was built
const counts = id => p.evaluate(i => [window.__game.game.stations.filter(s => s.owner === i).length, window.__game.game.rateWars.length], id);
const [stationsBefore, warsBefore] = await counts(rivals[0].id);
await p.evaluate(id => { window.__game.game.rivals[id - 1].cash = 5e6; }, rivals[0].id);
let built = false;
for (let k = 0; k < Math.min(options, 6) && !built; k++) {
  await pickFrom(); await pickTo(k);
  await p.click('[data-op-build]');
  const [st, wars] = await counts(rivals[0].id);
  built = st > stationsBefore || wars > warsBefore; // a new station, or a new rate war
}
assert.ok(built, 'it built where it was ordered to');
await p.screenshot({ path: 'shots/rival-04e-operate-built.png' });
const done = p.locator('.operate .op-result');
assert.match(await done.getAttribute('class'), /\bok\b/);
assert.match(await done.textContent(), /built|rate war/i, `what was built: ${await done.textContent()}`);
await cleared('after a successful order');
await p.screenshot({ path: 'shots/rival-04e-operate-built.png' });
await p.click('[data-op-back]');
// a railroad you control: its stations show what they earned too
await goesToMain(p.locator(`#modal .stocks [data-company="${rivals[0].id}"]`).first(), rivals[0].id, 'controlled, from the stock market');
assert.deepEqual(await earnedShown(rivals[0].id), { shown: true, right: true }, 'a controlled railroad\'s station: earned so far');
await p.click('#finance-btn');
await p.click('[data-tab="stocks"]');
// …or taken over
await p.click(`[data-take="${rivals[0].id}"]`);
// first what it brings, and a chance to think again
const facts = await p.evaluate(id => { const { game, api } = window.__game; return api.takeoverSummary(game, id); }, rivals[0].id);
const confirmText = await p.textContent('.takeover-confirm');
assert.match(confirmText, new RegExp(rivals[0].name));
assert.match(confirmText, /cannot be undone/i);
assert.match(confirmText, new RegExp(`\\$${facts.cash.toLocaleString('en-US')}`), 'its cash');
assert.match(confirmText, new RegExp(`\\$${facts.bonds.toLocaleString('en-US')}`), 'its bonds');
assert.match(confirmText, new RegExp(`${facts.stations} station`), 'its stations');
assert.equal(await p.locator('.takeover-confirm [data-company]').count(), 0, 'no links in the takeover confirmation');
await p.screenshot({ path: 'shots/rival-04c-takeover-confirm.png' });
await p.click('[data-cancel-take]');
assert.equal(await p.evaluate(id => window.__game.game.rivals[id - 1].active, rivals[0].id), true, 'cancel changes nothing');
await p.click(`[data-take="${rivals[0].id}"]`);
await p.click('[data-confirm-take]');
await dismiss();
const after = await p.evaluate(id => ({ theirs: window.__game.game.stations.filter(s => s.owner === id).length, track: window.__game.game.world.trackOwner.filter(o => o === id).length }), rivals[0].id);
assert.deepEqual(after, { theirs: 0, track: 0 }, 'their railway is ours');
// a railroad without stations: its name is no link
await p.click('#news-btn');
assert.equal(await p.locator(`#modal [data-company="${rivals[0].id}"]`).count(), 0, 'no link for a railroad with no station');
assert.match(await p.textContent('#modal'), new RegExp(rivals[0].name), 'though still named');
await dismiss(); await closeModals(p);
await p.evaluate(() => window.__game.scene.centerOn(window.__game.scene.W / 2, window.__game.scene.H / 2, 0.3));
await p.waitForTimeout(400);
await p.screenshot({ path: 'shots/rival-05-takeover.png' });

// taken over: a rival railroad buys a majority of ours
await p.evaluate(() => {
  const { game } = window.__game;
  const r = game.rivals.find(x => x.active);
  game.stock.holders[r.id] = Math.ceil(game.stock.shares * 0.6); // (a majority, however many shares: they may have split)
  window.__game.advance(game, 31);
});
// close any other news until the one that matters (which can be closed too, now: so stop there)
const overShown = () => p.evaluate(() => /taken over!/i.test(document.querySelector('#modal:not([hidden])')?.textContent ?? ''));
for (let i = 0; i < 60 && !(await overShown()); i++) {
  if (await p.locator('#modal:not([hidden]) .close-x').count()) await p.click('#modal .close-x', { noWaitAfter: true });
  await p.waitForTimeout(300);
}
assert.ok(await overShown(), 'the takeover makes the front page');
await p.screenshot({ path: 'shots/rival-06-over.png' });
assert.ok(await p.locator('#modal [data-new]').count(), 'offers a new game');
assert.deepEqual(errors, []);
console.log('rivals ok', JSON.stringify(rivals));
await b.close();
