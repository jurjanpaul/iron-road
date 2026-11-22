// The Stock market tab after a few years with rivals: a visual check.
import { PAGE, launch, startGame, closeModals } from '../browser.mjs';
const b = await launch();
const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
await p.goto(PAGE);
await startGame(p);
await p.evaluate(() => { const { game } = window.__game; window.__game.advance(game, 360 * 3); game.rivals[0].stock.holders[0] = 20000; game.stock.holders[game.rivals[0].id] = 30000; });
await closeModals(p, { max: 40, wait: 60 });
await p.click('#finance-btn'); await p.click('[data-tab="stocks"]'); await p.waitForTimeout(400);
await p.screenshot({ path: 'shots/stocks.png' });
await b.close();
