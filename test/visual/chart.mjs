// The share-value chart after a few decades, on desktop and on a phone.
import { PAGE, launch, startGame, closeModals } from '../browser.mjs';
const b = await launch();
for (const [vp, mobile] of [[{ width: 1280, height: 900 }, false], [{ width: 375, height: 667 }, true]]) {
  const p = await b.newPage({ viewport: vp, isMobile: mobile, hasTouch: mobile });
  await p.goto(PAGE);
  await startGame(p);
  await p.evaluate(() => { const { game, advance } = window.__game; game.cash = 3e6; advance(game, 360 * 25); game.news.length = 0; });
  await closeModals(p, { max: 80, wait: 30 });
  await p.evaluate(() => document.getElementById('finance-btn').click());
  await p.click('[data-tab="stocks"]');
  await p.waitForTimeout(300);
  const fig = p.locator('.share-chart');
  await fig.scrollIntoViewIfNeeded();
  const box = await p.locator('.share-chart svg').boundingBox();
  await p.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.5);
  await p.waitForTimeout(200);
  await fig.screenshot({ path: `shots/chart-${vp.width}.png` });
  await p.close();
}
await b.close();
