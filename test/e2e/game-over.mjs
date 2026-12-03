// Being taken over: warned in the newspaper as a rival buys in (a quarter of your shares, then 40%), the Finances
// button marked meanwhile; then an extra edition that says plainly the game is over, and after it a banner on the map
// that says so too, offering a new game or a saved one; the tools put away.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(p);
await p.goto(PAGE); await startGame(p); await closeModals(p);
const rival = await p.evaluate(() => { const { game, api } = window.__game; const r = api.addRival(game); r.cash = 0; return { id: r.id, name: r.name }; });
const hold = n => p.evaluate(([id, n]) => { const { game, api } = window.__game; game.stock.holders = { [id]: n }; api.advance(game, 30); }, [rival.id, n]);
const marked = () => p.$eval('#finance-btn', e => e.classList.contains('threat'));

assert.equal(await marked(), false, 'nothing to fear: no mark');
await hold(26000);
await p.waitForSelector('#modal .headline');
assert.equal(await p.textContent('#modal .headline'), `${rival.name} buys into ${await p.evaluate(() => window.__game.game.company)}`);
assert.match(await p.textContent('#modal .dek'), /more than half/);
await p.screenshot({ path: 'shots/game-over-1-warning.png' });
await closeModals(p);
assert.equal(await marked(), true, 'the Finances button marked');

await hold(41000);
await p.waitForSelector('#modal .headline');
assert.equal(await p.textContent('#modal .headline'), 'Takeover threat!');
await closeModals(p);
// with half your shares in your own hands, no one else can get a majority: the mark goes
await p.evaluate(id => { window.__game.game.stock.holders = { [id]: 41000, 0: 50000 }; }, rival.id);
await p.waitForFunction(() => !document.getElementById('finance-btn').classList.contains('threat'), null, { timeout: 5000 }).catch(() => {});
assert.equal(await marked(), false, 'not marked while you hold half');

await hold(52000);
await p.waitForSelector('#modal .over-line');
assert.match(await p.textContent('#modal .over-line'), /Game over/);
assert.match(await p.textContent('#modal .dek'), /no longer.*president|game is over/i);
await p.screenshot({ path: 'shots/game-over-2-edition.png' });
await p.click('#modal [data-close]');

// the banner, after the edition is closed
await p.waitForSelector('#over-banner:not([hidden])');
assert.match(await p.textContent('#over-banner'), /Game over/);
assert.match(await p.textContent('#over-banner'), new RegExp(rival.name.split(' ')[0]));
await p.screenshot({ path: 'shots/game-over-3-banner.png' });
// the tools put away
await p.click('.tool[data-tool="track"]');
assert.equal(await p.evaluate(() => document.body.dataset.tool), 'inspect', 'no building');
assert.match(await p.textContent('#toast'), /game is over/i);
// the banner opens the edition again, and offers a new game and the saved ones
await p.click('#over-banner [data-edition]');
await p.waitForSelector('#modal .over-line');
await p.click('#modal [data-close]');
assert.ok(await p.locator('#over-banner [data-new]').count(), 'New game');
await p.click('#over-banner [data-saves]');
await p.waitForSelector('#modal .game-menu');
await p.click('#modal [data-close]');
await p.click('#over-banner [data-new]');
await p.waitForFunction(() => !window.__game?.game?.over && document.getElementById('over-banner')?.hidden !== false, null, { timeout: 120000 });
assert.deepEqual(errors, []);
await b.close();
console.log('game-over ok');
