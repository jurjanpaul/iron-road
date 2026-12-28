// News while a dialog is open. Urgent news (a rate war you are in, a rival buying into your railroad, a priority
// shipment) comes at once as a "Stop press" slip over the dialog, the game waiting: Show me closes the dialog and goes
// there, Later lets the game run on. Other news waits until the dialog is closed: then one Gazette page, "While you were
// busy" (or the one item as before). A new engine is advertised.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, aPhone } from '../browser.mjs';

const browser = await launch();
const ctx = await browser.newContext(aPhone({ scale: 1 }));
const page = await ctx.newPage();
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
await buildLine(page); // (stations 0 and 1)
await closeModals(page);
const day = () => page.evaluate(() => window.__game.game.day);
const run = () => page.evaluate(() => document.querySelector('#speed [data-speed="2"]').click());
// the clock stopped and no dialog open, so that no news of the game's own (a first train arriving) comes in between
async function stopClock() {
  await page.evaluate(() => document.querySelector('#speed [data-speed="0"]').click());
  await closeModals(page);
}
// a dialog open, then the game running
async function openDialog() {
  await stopClock();
  await page.keyboard.press('b');
  await page.waitForSelector('#modal .plan');
  await run();
}
const urgent = (station) => page.evaluate(stationId => { const { game, api } = window.__game; game.priority = null; api.offerPriority(game, { cargo: 'mail', from: stationId, to: stationId === 0 ? 1 : 0 }); }, station);
const news = (headline, kind = 'growth') => page.evaluate(([headline, kind]) => { const game = window.__game.game; game.news.push({ id: ++game.newsSeq, date: { month: 5, year: 1831 }, headline, body: '', kind }); }, [headline, kind]);
const slip = '#stop-press:not([hidden])';

// a dialog open, the game running: an urgent item comes over it, and the game waits
await openDialog();
await urgent(0);
await page.waitForSelector(slip);
assert.match(await page.textContent(slip), /Stop press/i);
assert.match(await page.textContent(slip), /Priority shipment/);
assert.match(await page.textContent(slip), /paused/i, 'says the game waits');
assert.equal(await page.locator('#modal .plan').count(), 1, 'the dialog still open under it');
const d0 = await day();
await page.waitForTimeout(700);
assert.equal(await day(), d0, 'the game waits');
const top = await page.locator(slip).boundingBox();
assert.ok(top.y <= 1 && top.width >= 389, 'across the top of the screen');
await page.evaluate(() => { document.querySelector('#modal').scrollTop = 400; });
assert.ok((await page.locator(slip).boundingBox()).y <= 1, 'stays in sight as the dialog scrolls');

// Later: gone, the dialog as it was, the game runs on
await page.click(`${slip} [data-later]`);
assert.equal(await page.locator(slip).count(), 0);
assert.equal(await page.locator('#modal .plan').count(), 1, 'the dialog still open');
await page.waitForTimeout(500);
assert.ok((await day()) > d0, 'the game runs on');

// other news waits until the dialog closes: then one page, "While you were busy"
await news('Ashton grows into a town!');
await news('Coal mine near Ashton expands');
await page.evaluate(() => { const game = window.__game.game, loco = game.scenario.locos.at(-1); game.news.push({ id: ++game.newsSeq, date: { month: 0, year: 1840 }, headline: `Now available: the ${loco.name}`, body: '', kind: 'engine', loco: loco.id }); });
await page.waitForTimeout(300);
assert.equal(await page.locator(slip).count(), 0, 'no slip for news that can wait');
assert.equal(await page.locator('#modal .plan').count(), 1, 'nor a page over the dialog');
await page.click('#modal [data-close]');
await page.waitForSelector('#modal:not([hidden]) .recap');
const recap = await page.textContent('#modal .recap');
assert.match(recap, /While you were busy/);
assert.match(recap, /grows into a town/); assert.match(recap, /expands/);
// a new engine's line unfolds into its advertisement, and folds away again
const ad = '#modal .recap .news-ad';
assert.match(await page.textContent(`${ad} > summary`), /Now available: the .*See the advertisement/);
assert.ok(!(await page.isVisible(`${ad} .advert`)), 'folded');
await page.click(`${ad} > summary`);
assert.ok(await page.isVisible(`${ad} .advert .ad-pic svg`), 'unfolded: the advertisement, with its picture');
assert.ok((await page.textContent(`${ad} .advert`)).includes(await page.evaluate(() => window.__game.game.scenario.locos.at(-1).name)));
await page.screenshot({ path: 'shots/stop-press-recap-ad.png' });
await page.click(`${ad} > summary`);
assert.ok(!(await page.isVisible(`${ad} .advert`)), 'folded again');
await page.click('#modal .recap > [data-close]');
assert.equal(await page.locator('#modal:not([hidden])').count(), 0, 'one page, then done');

// Show me: the dialog closes, the station in focus
await openDialog();
await urgent(1);
await page.waitForSelector(slip);
await page.click(`${slip} [data-show-me]`);
assert.equal(await page.locator(slip).count(), 0);
assert.equal(await page.locator('#modal:not([hidden])').count(), 0, 'the dialog closed');
const name = await page.evaluate(id => window.__game.game.stations[id].name, 1);
await page.waitForFunction(name => document.querySelector('#side').textContent.includes(name), name, { timeout: 5000 }); // the station in focus (the panel shows it a frame later)
await page.waitForTimeout(400);
const d1 = await day(); await page.waitForTimeout(400);
assert.ok((await day()) > d1, 'and the game runs on');

// a rival buying in: Show me opens the stock market
await openDialog();
await page.evaluate(() => { const game = window.__game.game; game.news.push({ id: ++game.newsSeq, date: { month: 5, year: 1831 }, headline: 'Takeover threat!', body: 'Buy back your own stock now.', kind: 'threat', urgent: true, show: { stocks: true } }); });
await page.waitForSelector(slip);
await page.click(`${slip} [data-show-me]`);
await page.waitForSelector('#modal:not([hidden]) .tabs');
assert.match(await page.textContent('#modal .tabs .on'), /Stock market/);

// urgent news with no dialog open: its page, the game waiting, with Show me
await stopClock();
await urgent(0);
await page.waitForSelector('#modal:not([hidden]) [data-show-me]');
await run();
const d2 = await day(); await page.waitForTimeout(500);
assert.equal(await day(), d2, 'the game waits while you read it');
await stopClock();

// a new engine: an advertisement, with its picture
await page.evaluate(() => { const game = window.__game.game, loco = game.scenario.locos.at(-1); game.news.push({ id: ++game.newsSeq, date: { month: 0, year: 1840 }, headline: `Now available: the ${loco.name}`, body: 'To be had at any engine shop.', kind: 'engine', loco: loco.id }); });
await page.waitForSelector('#modal:not([hidden]) .advert');
assert.match(await page.textContent('#modal .advert'), /Advertisement/i);
assert.ok((await page.textContent('#modal .advert')).includes(await page.evaluate(() => window.__game.game.scenario.locos.at(-1).name)), 'its name');
assert.equal(await page.locator('#modal .advert svg').count() >= 1, true, 'with its picture');
await page.screenshot({ path: 'shots/advert.png' });
await closeModals(page);

assert.deepEqual(errors, []);
await browser.close();
console.log('stop-press ok');
