// News while a dialog is open. Urgent news (a rate war you are in, a rival buying into your railroad, a priority
// shipment) comes at once as a "Stop press" slip over the dialog, the game waiting: Show me closes the dialog and goes
// there, Later lets the game run on. Other news waits until the dialog is closed: then one Gazette page, "While you were
// busy" (or the one item as before). A new engine is advertised.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
await buildLine(p); // (stations 0 and 1)
await closeModals(p);
const day = () => p.evaluate(() => window.__game.game.day);
const run = () => p.evaluate(() => document.querySelector('#speed [data-speed="2"]').click());
const urgent = (station) => p.evaluate(s => { const { game, api } = window.__game; game.priority = null; api.offerPriority(game, { cargo: 'mail', from: s, to: s === 0 ? 1 : 0 }); }, station);
const news = (headline, kind = 'growth') => p.evaluate(([h, k]) => { const g = window.__game.game; g.news.push({ id: ++g.newsSeq, date: 'Jun 1831', headline: h, body: '', kind: k }); }, [headline, kind]);
const slip = '#stop-press:not([hidden])';

// a dialog open, the game running: an urgent item comes over it, and the game waits
await p.keyboard.press('b');
await p.waitForSelector('#modal .plan');
await run();
await urgent(0);
await p.waitForSelector(slip);
assert.match(await p.textContent(slip), /Stop press/i);
assert.match(await p.textContent(slip), /Priority shipment/);
assert.match(await p.textContent(slip), /paused/i, 'says the game waits');
assert.equal(await p.locator('#modal .plan').count(), 1, 'the dialog still open under it');
const d0 = await day();
await p.waitForTimeout(700);
assert.equal(await day(), d0, 'the game waits');
const top = await p.locator(slip).boundingBox();
assert.ok(top.y <= 1 && top.width >= 389, 'across the top of the screen');
await p.evaluate(() => { document.querySelector('#modal').scrollTop = 400; });
assert.ok((await p.locator(slip).boundingBox()).y <= 1, 'stays in sight as the dialog scrolls');

// Later: gone, the dialog as it was, the game runs on
await p.click(`${slip} [data-later]`);
assert.equal(await p.locator(slip).count(), 0);
assert.equal(await p.locator('#modal .plan').count(), 1, 'the dialog still open');
await p.waitForTimeout(500);
assert.ok((await day()) > d0, 'the game runs on');

// other news waits until the dialog closes: then one page, "While you were busy"
await news('Ashton grows into a town!');
await news('Coal mine near Ashton expands');
await p.evaluate(() => { const g = window.__game.game, l = g.scenario.locos.at(-1); g.news.push({ id: ++g.newsSeq, date: 'Jan 1840', headline: `Now available: the ${l.name}`, body: '', kind: 'engine', loco: l.id }); });
await p.waitForTimeout(300);
assert.equal(await p.locator(slip).count(), 0, 'no slip for news that can wait');
assert.equal(await p.locator('#modal .plan').count(), 1, 'nor a page over the dialog');
await p.click('#modal [data-close]');
await p.waitForSelector('#modal:not([hidden]) .recap');
const recap = await p.textContent('#modal .recap');
assert.match(recap, /While you were busy/);
assert.match(recap, /grows into a town/); assert.match(recap, /expands/);
// a new engine's line unfolds into its advertisement, and folds away again
const ad = '#modal .recap .news-ad';
assert.match(await p.textContent(`${ad} > summary`), /Now available: the .*See the advertisement/);
assert.ok(!(await p.isVisible(`${ad} .advert`)), 'folded');
await p.click(`${ad} > summary`);
assert.ok(await p.isVisible(`${ad} .advert .ad-pic svg`), 'unfolded: the advertisement, with its picture');
assert.ok((await p.textContent(`${ad} .advert`)).includes(await p.evaluate(() => window.__game.game.scenario.locos.at(-1).name)));
await p.screenshot({ path: 'shots/stop-press-recap-ad.png' });
await p.click(`${ad} > summary`);
assert.ok(!(await p.isVisible(`${ad} .advert`)), 'folded again');
await p.click('#modal .recap > [data-close]');
assert.equal(await p.locator('#modal:not([hidden])').count(), 0, 'one page, then done');

// Show me: the dialog closes, the station in focus
await p.keyboard.press('b');
await p.waitForSelector('#modal .plan');
await urgent(1);
await p.waitForSelector(slip);
await p.click(`${slip} [data-show-me]`);
assert.equal(await p.locator(slip).count(), 0);
assert.equal(await p.locator('#modal:not([hidden])').count(), 0, 'the dialog closed');
const name = await p.evaluate(i => window.__game.game.stations[i].name, 1);
assert.match(await p.textContent('#side'), new RegExp(name), 'the station in focus');
await p.waitForTimeout(400);
const d1 = await day(); await p.waitForTimeout(400);
assert.ok((await day()) > d1, 'and the game runs on');

// a rival buying in: Show me opens the stock market
await closeModals(p); // (news that came meanwhile: the B key opens nothing over a dialog)
await p.keyboard.press('b');
await p.waitForSelector('#modal .plan');
await p.evaluate(() => { const g = window.__game.game; g.news.push({ id: ++g.newsSeq, date: 'Jun 1831', headline: 'Takeover threat!', body: 'Buy back your own stock now.', kind: 'threat', urgent: true, show: { stocks: true } }); });
await p.waitForSelector(slip);
await p.click(`${slip} [data-show-me]`);
await p.waitForSelector('#modal:not([hidden]) .tabs');
assert.match(await p.textContent('#modal .tabs .on'), /Stock market/);
await closeModals(p);

// urgent news with no dialog open: its page, the game waiting, with Show me
await run();
await urgent(0);
await p.waitForSelector('#modal:not([hidden]) [data-show-me]');
const d2 = await day(); await p.waitForTimeout(500);
assert.equal(await day(), d2, 'the game waits while you read it');
await closeModals(p);

// a new engine: an advertisement, with its picture
await p.evaluate(() => { const g = window.__game.game, l = g.scenario.locos.at(-1); g.news.push({ id: ++g.newsSeq, date: 'Jan 1840', headline: `Now available: the ${l.name}`, body: 'To be had at any engine shop.', kind: 'engine', loco: l.id }); });
await p.waitForSelector('#modal:not([hidden]) .advert');
assert.match(await p.textContent('#modal .advert'), /Advertisement/i);
assert.ok((await p.textContent('#modal .advert')).includes(await p.evaluate(() => window.__game.game.scenario.locos.at(-1).name)), 'its name');
assert.equal(await p.locator('#modal .advert svg').count() >= 1, true, 'with its picture');
await p.screenshot({ path: 'shots/advert.png' });
await closeModals(p);

assert.deepEqual(errors, []);
await b.close();
console.log('stop-press ok');
