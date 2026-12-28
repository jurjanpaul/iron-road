// The share-value chart after a few decades, on desktop and on a phone.
import { PAGE, launch, startGame, closeModals, aPhone } from '../browser.mjs';
const browser = await launch();
for (const [vp, mobile] of [[{ width: 1280, height: 900 }, false], [{ width: 375, height: 667 }, true]]) {
  const page = await browser.newPage(mobile ? aPhone({ ...vp, scale: 1 }) : { viewport: vp });
  await page.goto(PAGE);
  await startGame(page);
  await page.evaluate(() => { const { game, advance } = window.__game; game.cash = 3e6; advance(game, 360 * 25); game.news.length = 0; });
  await closeModals(page, { max: 80, wait: 30 });
  await page.evaluate(() => document.getElementById('finance-btn').click());
  await page.click('[data-tab="stocks"]');
  await page.waitForTimeout(300);
  const fig = page.locator('.share-chart');
  await fig.scrollIntoViewIfNeeded();
  const box = await page.locator('.share-chart svg').boundingBox();
  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.5);
  await page.waitForTimeout(200);
  await fig.screenshot({ path: `shots/chart-${vp.width}.png` });
  await page.close();
}
await browser.close();
