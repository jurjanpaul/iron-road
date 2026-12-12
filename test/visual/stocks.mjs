// The Stock market tab after a few years with rivals: a visual check.
import { PAGE, launch, startGame, closeModals } from '../browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
await page.goto(PAGE);
await startGame(page);
await page.evaluate(() => { const { game } = window.__game; window.__game.advance(game, 360 * 3); game.rivals[0].stock.holders[0] = 20000; game.stock.holders[game.rivals[0].id] = 30000; });
await closeModals(page, { max: 40, wait: 60 });
await page.click('#finance-btn'); await page.click('[data-tab="stocks"]'); await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/stocks.png' });
await browser.close();
