// Being taken over: warned in the newspaper as a rival buys in (a quarter of your shares, then 40%), the Finances
// button marked meanwhile; then an extra edition that says plainly the game is over, and after it a banner on the map
// that says so too, offering a new game or a saved one; the tools put away.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(page);
await page.goto(PAGE); await startGame(page); await closeModals(page);
const rival = await page.evaluate(() => { const { game, api } = window.__game; const rival = api.addRival(game); rival.cash = 0; return { id: rival.id, name: rival.name }; });
const hold = shares => page.evaluate(([id, shares]) => { const { game, api } = window.__game; game.stock.holders = { [id]: shares }; api.advance(game, 30); }, [rival.id, shares]);
const marked = () => page.$eval('#finance-btn', element => element.classList.contains('threat'));

assert.equal(await marked(), false, 'nothing to fear: no mark');
await hold(26000);
await page.waitForSelector('#modal .headline');
assert.equal(await page.textContent('#modal .headline'), `${rival.name} buys into ${await page.evaluate(() => window.__game.game.company)}`);
assert.match(await page.textContent('#modal .dek'), /more than half/);
await page.screenshot({ path: 'shots/game-over-1-warning.png' });
await closeModals(page);
assert.equal(await marked(), true, 'the Finances button marked');

await hold(41000);
await page.waitForSelector('#modal .headline');
assert.equal(await page.textContent('#modal .headline'), 'Takeover threat!');
await closeModals(page);
// with half your shares in your own hands, no one else can get a majority: the mark goes
await page.evaluate(id => { window.__game.game.stock.holders = { [id]: 41000, 0: 50000 }; }, rival.id);
await page.waitForFunction(() => !document.getElementById('finance-btn').classList.contains('threat'), null, { timeout: 5000 }).catch(() => {});
assert.equal(await marked(), false, 'not marked while you hold half');

await hold(52000);
await page.waitForSelector('#modal .over-line');
assert.match(await page.textContent('#modal .over-line'), /Game over/);
assert.match(await page.textContent('#modal .dek'), /no longer.*president|game is over/i);
await page.screenshot({ path: 'shots/game-over-2-edition.png' });
await page.click('#modal [data-close]');

// the banner, after the edition is closed
await page.waitForSelector('#over-banner:not([hidden])');
assert.match(await page.textContent('#over-banner'), /Game over/);
assert.match(await page.textContent('#over-banner'), new RegExp(rival.name.split(' ')[0]));
await page.screenshot({ path: 'shots/game-over-3-banner.png' });
// the tools put away
await page.click('.tool[data-tool="track"]');
assert.equal(await page.evaluate(() => document.body.dataset.inHand), 'inspect', 'no building');
assert.match(await page.textContent('#toast'), /game is over/i);
// the banner opens the edition again, and offers a new game and the saved ones
await page.click('#over-banner [data-edition]');
await page.waitForSelector('#modal .over-line');
await page.click('#modal [data-close]');
assert.ok(await page.locator('#over-banner [data-new]').count(), 'New game');
await page.click('#over-banner [data-saves]');
await page.waitForSelector('#modal .game-menu');
await page.click('#modal [data-close]');
await page.click('#over-banner [data-new]');
await page.waitForFunction(() => !window.__game?.game?.over && document.getElementById('over-banner')?.hidden !== false, null, { timeout: 120000 });
assert.deepEqual(errors, []);
await browser.close();
console.log('game-over ok');
