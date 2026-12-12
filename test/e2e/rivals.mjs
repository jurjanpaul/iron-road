// Rivals, rate wars, the stock market and takeovers, through the UI.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, closeModals, collectErrors, buildLine, tileOnScreen, setRoute, addWagon } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const dismiss = async () => {
  await closeModals(page, { max: 40, wait: 60, selector: '#modal:not([hidden]) .paper [data-close]' });
};
const toScreen = tile => tileOnScreen(page, tile);
const click = async tile => { const point = await toScreen(tile); await page.mouse.click(point.x, point.y); await page.waitForTimeout(250); };

// a working line of our own, then two years go by
await buildLine(page, { bigTown: true, cars: ['mail', 'passengers', 'passengers'] });
await page.evaluate(() => window.__game.advance(window.__game.game, 720));
await page.waitForTimeout(500);
await dismiss();
const rivals = await page.evaluate(() => window.__game.game.rivals.map(rival => ({ id: rival.id, name: rival.name, stations: window.__game.game.stations.filter(station => station.owner === rival.id).length })));
assert.ok(rivals.length >= 1 && rivals[0].stations >= 2, `rivals built: ${JSON.stringify(rivals)}`);
await page.screenshot({ path: 'shots/rival-01-map.png' });

// a rival station: look at it
const rs = await page.evaluate(id => { const station = window.__game.game.stations.find(candidate => candidate.owner === id); window.__game.scene.centerOn((station.x + 0.5) * 32, (station.y + 0.5) * 32, 1.5); return { x: station.x, y: station.y }; }, rivals[0].id);
await page.waitForTimeout(400);
await page.keyboard.press('i');
await click(rs);
assert.match(await page.textContent('#focus-kind'), new RegExp(`Rival .*${rivals[0].name}`));
assert.match(await page.textContent('#context'), new RegExp(`of\\s+${rivals[0].name}`));
await page.screenshot({ path: 'shots/rival-02-station.png' });
// a company's name is a link to its main station (the one that earned it most; at first its oldest)
const mainOf = id => page.evaluate(owner => { const { game, api } = window.__game; const station = api.mainStation(game, owner); return station && { name: station.name, x: station.x, y: station.y }; }, id);
const goesToMain = async (link, id, what) => {
  await page.evaluate(() => window.__game.scene.centerOn(0, 0, 1.5));
  await link.click();
  await page.waitForTimeout(400);
  const main = await mainOf(id);
  assert.equal(await page.textContent('#focus-name'), main.name, `${what}: its main station in focus`);
  assert.ok(await page.locator('#modal').isHidden(), `${what}: any pop-up closed`);
  const centre = await page.evaluate(() => { const { scene } = window.__game; const view = scene.viewport(); return { x: (view.x + view.w / 2) / 32, y: (view.y + view.h / 2) / 32 }; });
  assert.ok(Math.hypot(centre.x - main.x - 0.5, centre.y - main.y - 0.5) < 2, `${what}: the map brought to it`);
};
await goesToMain(page.locator(`#context [data-company="${rivals[0].id}"]`).first(), rivals[0].id, 'from a rival station');
const earnedShown = async id => {
  const station = await page.evaluate(owner => { const { game, api } = window.__game; const station = api.mainStation(game, owner); return { earned: Math.round(station.earned ?? 0) }; }, id);
  const text = await page.textContent('#context');
  return { shown: /Earned so far/.test(text), right: text.includes(`$${station.earned.toLocaleString('en-US')}`) };
};
assert.equal((await earnedShown(rivals[0].id)).shown, false, "a rival's earnings are its own business");
// in the news
await page.click('#news-btn');
const newsLink = page.locator(`#modal [data-company="${rivals[0].id}"]`).first();
assert.ok(await newsLink.count(), 'the company named in the news is a link');
await goesToMain(newsLink, rivals[0].id, 'from the news');

// the stock market: our railroad buys a block of the rival with its own cash
await page.click('#finance-btn');
await page.click('[data-tab="stocks"]');
// on the stock market: each rival railroad with a station, a link (never yours)
for (const rival of rivals) assert.ok(await page.locator(`#modal .stocks [data-company="${rival.id}"]`).count(), `${rival.name} a link`);
assert.equal(await page.locator('[data-company="0"]').count(), 0, 'yours is never a link');
assert.match(await page.textContent('#modal .stocks'), new RegExp(await page.evaluate(() => window.__game.game.company)), 'though named');
await goesToMain(page.locator(`#modal .stocks [data-company="${rivals[0].id}"]`).first(), rivals[0].id, 'from the stock market');
await page.click('#finance-btn');
await page.click('[data-tab="stocks"]');
// not every name, though: not in the chart's legend, nor who holds the shares
assert.equal(await page.locator('#modal .legend [data-company]').count(), 0, 'no links in the legend');
assert.equal(await page.locator('#modal .stocks small [data-company]').count(), 0, 'no links in who holds the shares');
// your own station's panel: what it has earned so far
const ownMain = await page.evaluate(() => { const { game, api } = window.__game; return api.mainStation(game, 0).id; });
await page.click('#modal [data-close]');
await page.click('#trains-btn');
await goesToMain(page.locator(`#modal .train-list [data-place="s:${ownMain}"]`).first(), 0, 'your station, from the Trains list');
assert.deepEqual(await earnedShown(0), { shown: true, right: true }, 'your station: earned so far');
const heads = await page.locator('#context h4').evaluateAll(hs => hs.map(heading => heading.firstChild.textContent.trim().toLowerCase()));
assert.deepEqual(heads.slice(heads.indexOf('trains calling'), heads.indexOf('trains calling') + 3), ['trains calling', 'earned so far', 'improvements'], `between Trains calling and Improvements: ${heads}`);
assert.equal(await page.locator('#context .stats').count(), 0, 'a plain item, no box');
await page.click('#finance-btn');
await page.click('[data-tab="stocks"]');
// one chart: each railroad's total share value since the start, a line each
const lines = await page.evaluate(() => window.__game.api.marketHistory(window.__game.game).length);
assert.ok(lines >= 2);
assert.equal(await page.locator('.share-chart path.series').count(), lines, 'a line per railroad');
assert.equal(await page.locator('.share-chart .legend-item').count(), lines, 'a legend');
const latest = await page.textContent('.share-chart .readout');
assert.match(latest, /\$/, 'the latest values read out below the chart');
const box = await page.locator('.share-chart svg').boundingBox();
await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
await page.waitForFunction(text => document.querySelector('.share-chart .readout').textContent !== text, latest);
assert.match(await page.textContent('.share-chart .readout'), /\$/, 'hovering reads that month');
await page.screenshot({ path: 'shots/rival-03a-chart.png' });
const cash0 = await page.evaluate(() => window.__game.game.cash);
const book0 = await page.evaluate(() => window.__game.api.bookValue(window.__game.game));
await page.click(`[data-buy="${rivals[0].id}"]`);
assert.equal(await page.evaluate(id => window.__game.game.rivals[id - 1].stock.holders[0], rivals[0].id), 10000, 'bought a block');
const BLOCK_COST = cash0 - await page.evaluate(() => window.__game.game.cash);
assert.ok(BLOCK_COST > 0, 'paid by the railroad');
assert.match(await page.textContent('.report.stocks'), /you 10%/);
assert.doesNotMatch(await page.textContent('#modal'), /fortune|personal|your own money/i, "no personal money");
assert.ok(await page.evaluate(({ b0, cost }) => window.__game.api.bookValue(window.__game.game) > b0 - 0.5 * cost, { b0: book0, cost: BLOCK_COST }), 'the block counts in book value: it lost less than half its cost');
// no public stock left: a tender offer for its treasury's shares
await page.click('#modal [data-close]');
await page.evaluate(id => { const { game } = window.__game; game.cash = 1e9; game.rivals[id - 1].stock.holders = { 0: 40000, [id]: 60000 }; }, rivals[0].id);
await page.click('#finance-btn');
await page.click('[data-tab="stocks"]');
assert.equal(await page.locator(`[data-buy="${rivals[0].id}"][disabled]`).count(), 1, 'nothing for sale to the public');
const offer = page.locator(`[data-tender="${rivals[0].id}"][data-holder="${rivals[0].id}"]`);
assert.match(await offer.textContent(), /Tender for its treasury’s 60%/);
await page.screenshot({ path: 'shots/rival-03b-tender.png' });
await offer.click();
assert.equal(await page.evaluate(id => window.__game.game.rivals[id - 1].stock.holders[0], rivals[0].id), 100000, '100% after the tender');
await page.evaluate(id => { window.__game.game.rivals[id - 1].stock.holders = { 0: 10000 }; }, rivals[0].id); // back to the story below
await page.screenshot({ path: 'shots/rival-03-stocks.png' });
await page.click('#modal [data-close]');
// your own railroad holding 90% of itself: no more treasury stock, and the row says why
await page.evaluate(() => { window.__game.game.stock.holders = { 0: 90000 }; });
await page.click('#finance-btn');
await page.click('[data-tab="stocks"]');
assert.equal(await page.locator('[data-buy="0"][disabled]').count(), 1, 'your own stock: no more to buy');
assert.match(await page.textContent('.report.stocks'), /At least 10% of its shares must stay outside its treasury/);
await page.screenshot({ path: 'shots/rival-03c-treasury.png' });
await page.evaluate(() => { window.__game.game.stock.holders = {}; });
await page.click('#modal [data-close]');

// a rate war: with the track tool, lay a line from our station into a rival's station
const target = await page.evaluate(() => {
  const { game, scene, api } = window.__game;
  game.cash = 5e7;
  const from = game.stations[0];
  const theirs = game.stations.filter(station => station.owner !== 0 && api.findBuildPath(game.world, from, station, 0))
    .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
  const reach = Math.max(Math.abs(theirs.x - from.x), Math.abs(theirs.y - from.y)) + 4;
  scene.centerOn((from.x + theirs.x + 1) * 16, (from.y + theirs.y + 1) * 16, Math.min(1.5, 700 / (reach * 32)));
  return { from: { x: from.x, y: from.y, id: from.id }, to: { x: theirs.x, y: theirs.y, id: theirs.id, owner: theirs.owner } };
});
await page.waitForTimeout(400);
await page.keyboard.press('t');
await click(target.from);
await click(target.to);
// (the rival may be fighting for one of ours already: the war we look for is the one we started)
const war = await page.evaluate(() => window.__game.game.rateWars.filter(war => war.owners[0] === 0).map(war => ({ stations: war.stations, owners: war.owners })));
assert.equal(war.length, 1, 'a rate war started');
assert.deepEqual([war[0].stations[1], war[0].owners[0], war[0].owners[1]], [target.to.id, 0, target.to.owner], 'we challenge their station');
await page.waitForTimeout(300);
await dismiss();
await page.keyboard.press('i');
await page.evaluate(([x, y]) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, 1.5), [target.to.x, target.to.y]);
await page.waitForTimeout(300);
await click(target.to);
assert.match(await page.textContent('#context'), /Rate war for/);
await page.screenshot({ path: 'shots/rival-04-ratewar.png' });
// during the war our trains may call at the contested station
await page.keyboard.press('b');
await page.waitForSelector('.buy');
await setRoute(page, [target.from.id]);
await page.click('#modal [data-add-stop]');
const contested = page.locator(`#modal [data-station-choice="${target.to.id}"]`);
assert.match(await contested.textContent(), /rate war/);
await contested.click();
await addWagon(page, 0, 'mail');
await page.screenshot({ path: 'shots/rival-04b-route.png' });
await page.click('[data-buy]');
const bought = await page.evaluate(id => window.__game.game.trains.at(-1).route.some(stop => stop.station === id), target.to.id);
assert.ok(bought, 'a train to the contested station');
await dismiss();
// the war is fought for a year; then the loser's line into the station disappears
const end = await page.evaluate(id => {
  const { game } = window.__game;
  const station = game.stations[id];
  station.type = 'terminal'; station.improvements.push('hotel', 'restaurant', 'postoffice'); // they win
  window.__game.advance(game, 30 * 13);
  const ours = game.world.trackOwner.reduce((count, owner) => count + (owner === 0), 0);
  return { wars: game.rateWars.filter(war => war.stations.includes(id)).length, all: JSON.stringify(game.rateWars.map(war => war.stations)), owner: station.owner, linkedToUs: [...Array(8).keys()].some(dir => {
    if (!(game.world.track[station.y * game.world.w + station.x] & (1 << dir))) return false;
    const DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
    return game.world.trackOwner[(station.y + DIRS[dir][1]) * game.world.w + station.x + DIRS[dir][0]] === 0;
  }), ours };
}, target.to.id);
assert.equal(end.wars, 0, `the war over that station is over (${end.all})`);
assert.notEqual(end.owner, 0, 'they kept their station');
assert.equal(end.linkedToUs, false, 'our line into it is gone');
await dismiss();
await page.evaluate(([x, y]) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, 1.2), [target.to.x, target.to.y]);
await page.waitForTimeout(500);
await page.screenshot({ path: 'shots/rival-05-war-lost.png' });

// a takeover: with a majority, the Take over button merges the rival into us
await page.evaluate(id => { const stock = window.__game.game.rivals[id - 1].stock; stock.holders[0] = Math.ceil(stock.shares * 0.6); }, rivals[0].id);
await page.click('#finance-btn');
await page.click('[data-tab="stocks"]');
// with a majority it can be operated at arm's length…
await page.click(`[data-operate="${rivals[0].id}"]`);
await page.waitForSelector('.operate');
assert.match(await page.textContent('.operate'), new RegExp(rivals[0].name));
const before = await page.evaluate(id => [window.__game.game.cash, window.__game.game.rivals[id - 1].cash], rivals[0].id);
await page.evaluate(id => { window.__game.game.rivals[id - 1].cash = Math.max(window.__game.game.rivals[id - 1].cash, 300000); }, rivals[0].id);
const theirs0 = await page.evaluate(id => window.__game.game.rivals[id - 1].cash, rivals[0].id);
await page.click('[data-op-take="100000"]');
assert.deepEqual(await page.evaluate(id => [window.__game.game.cash, window.__game.game.rivals[id - 1].cash], rivals[0].id), [before[0] + 100000, theirs0 - 100000], 'took $100,000 from its treasury');
// order it to build: From and To start empty, and the order waits for both
const value = sel => page.locator(sel).evaluate(element => element.value);
const cleared = async when => {
  assert.deepEqual([await value('#op-from'), await value('#op-to')], ['', ''], `From and To empty ${when}`);
  assert.ok(await page.locator('[data-op-build]').isDisabled(), `no order to give ${when}`);
};
await cleared('to begin with');
const pickFrom = () => page.selectOption('#op-from', { index: 1 }); // the first town (after the empty choice)
await pickFrom();
assert.equal(await value('#op-to'), '', 'To still empty once From is chosen');
assert.ok(await page.locator('[data-op-build]').isDisabled());
const towns = '#op-to option:not([value=""])';
const options = await page.locator(towns).count();
const alphabetical = async sel => { const names = await page.locator(sel).evaluateAll(els => els.map(element => element.textContent.split(' · ')[0])); assert.deepEqual(names, [...names].sort((x, y) => x.localeCompare(y)), `${sel} alphabetical`); };
await alphabetical('#op-from option:not([value=""])');
// the nearest towns and the towns and cities further afield: one list, alphabetical, with distances in miles
assert.equal(await page.locator('#op-to optgroup').count(), 0, 'one list, not groups');
await alphabetical(towns);
assert.ok(await page.locator(towns).evaluateAll(els => els.every(element => / · \d+ miles/.test(element.textContent))), 'each with its distance');
const pickTo = index => page.selectOption('#op-to', { index: index + 1 });
await pickTo(0);
assert.ok(await page.locator('[data-op-build]').isEnabled(), 'From and To chosen: the order can be given');
assert.ok(options > 0, 'towns to build to');
await page.screenshot({ path: 'shots/rival-04d-operate.png' });
// the outcome shows right there, under the button: why not…
await page.evaluate(id => { window.__game.game.rivals[id - 1].cash = 0; }, rivals[0].id);
await page.click('[data-op-build]');
const failed = page.locator('.operate .op-result');
assert.ok(await failed.isVisible(), 'the outcome is shown in the dialog');
await cleared('after a failed order');
assert.match(await failed.getAttribute('class'), /\bwarn\b/);
assert.match(await failed.textContent(), /cash|way|room|linked|yours/i, 'and why it could not');
// …or what was built
const counts = id => page.evaluate(owner => [window.__game.game.stations.filter(station => station.owner === owner).length, window.__game.game.rateWars.length], id);
const [stationsBefore, warsBefore] = await counts(rivals[0].id);
await page.evaluate(id => { window.__game.game.rivals[id - 1].cash = 5e6; }, rivals[0].id);
let built = false;
for (let k = 0; k < Math.min(options, 6) && !built; k++) {
  await pickFrom(); await pickTo(k);
  await page.click('[data-op-build]');
  const [st, wars] = await counts(rivals[0].id);
  built = st > stationsBefore || wars > warsBefore; // a new station, or a new rate war
}
assert.ok(built, 'it built where it was ordered to');
await page.screenshot({ path: 'shots/rival-04e-operate-built.png' });
const done = page.locator('.operate .op-result');
assert.match(await done.getAttribute('class'), /\bok\b/);
assert.match(await done.textContent(), /built|rate war/i, `what was built: ${await done.textContent()}`);
await cleared('after a successful order');
await page.screenshot({ path: 'shots/rival-04e-operate-built.png' });
await page.click('[data-op-back]');
// a railroad you control: its stations show what they earned too
await goesToMain(page.locator(`#modal .stocks [data-company="${rivals[0].id}"]`).first(), rivals[0].id, 'controlled, from the stock market');
assert.deepEqual(await earnedShown(rivals[0].id), { shown: true, right: true }, 'a controlled railroad\'s station: earned so far');
await page.click('#finance-btn');
await page.click('[data-tab="stocks"]');
// …or taken over
await page.click(`[data-take="${rivals[0].id}"]`);
// first what it brings, and a chance to think again
const facts = await page.evaluate(id => { const { game, api } = window.__game; return api.takeoverSummary(game, id); }, rivals[0].id);
const confirmText = await page.textContent('.takeover-confirm');
assert.match(confirmText, new RegExp(rivals[0].name));
assert.match(confirmText, /cannot be undone/i);
assert.match(confirmText, new RegExp(`\\$${facts.cash.toLocaleString('en-US')}`), 'its cash');
assert.match(confirmText, new RegExp(`\\$${facts.bonds.toLocaleString('en-US')}`), 'its bonds');
assert.match(confirmText, new RegExp(`${facts.stations} station`), 'its stations');
assert.equal(await page.locator('.takeover-confirm [data-company]').count(), 0, 'no links in the takeover confirmation');
await page.screenshot({ path: 'shots/rival-04c-takeover-confirm.png' });
await page.click('[data-cancel-take]');
assert.equal(await page.evaluate(id => window.__game.game.rivals[id - 1].active, rivals[0].id), true, 'cancel changes nothing');
await page.click(`[data-take="${rivals[0].id}"]`);
await page.click('[data-confirm-take]');
await dismiss();
const after = await page.evaluate(id => ({ theirs: window.__game.game.stations.filter(station => station.owner === id).length, track: window.__game.game.world.trackOwner.filter(owner => owner === id).length }), rivals[0].id);
assert.deepEqual(after, { theirs: 0, track: 0 }, 'their railway is ours');
// a railroad without stations: its name is no link
await page.click('#news-btn');
assert.equal(await page.locator(`#modal [data-company="${rivals[0].id}"]`).count(), 0, 'no link for a railroad with no station');
assert.match(await page.textContent('#modal'), new RegExp(rivals[0].name), 'though still named');
await dismiss(); await closeModals(page);
await page.evaluate(() => window.__game.scene.centerOn(window.__game.scene.W / 2, window.__game.scene.H / 2, 0.3));
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/rival-05-takeover.png' });

// taken over: a rival railroad buys a majority of ours
await page.evaluate(() => {
  const { game } = window.__game;
  const rival = game.rivals.find(candidate => candidate.active);
  game.stock.holders[rival.id] = Math.ceil(game.stock.shares * 0.6); // (a majority, however many shares: they may have split)
  window.__game.advance(game, 31);
});
// close any other news until the one that matters (which can be closed too, now: so stop there)
const overShown = () => page.evaluate(() => /taken over!/i.test(document.querySelector('#modal:not([hidden])')?.textContent ?? ''));
for (let i = 0; i < 60 && !(await overShown()); i++) {
  if (await page.locator('#modal:not([hidden]) .close-x').count()) await page.click('#modal .close-x', { noWaitAfter: true });
  await page.waitForTimeout(300);
}
assert.ok(await overShown(), 'the takeover makes the front page');
await page.screenshot({ path: 'shots/rival-06-over.png' });
assert.ok(await page.locator('#modal [data-new]').count(), 'offers a new game');
assert.deepEqual(errors, []);
console.log('rivals ok', JSON.stringify(rivals));
await browser.close();
