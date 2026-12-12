import { PAGE, launch, startGame, tileOnScreen } from '../browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await page.goto(PAGE);
await startGame(page);
const pair = await page.evaluate(() => {
  const { game } = window.__game; const cs = game.world.cities;
  for (const from of cs) for (const to of cs) { const dx = to.x - from.x, dy = to.y - from.y; if (dx > 6 && Math.abs(dy) > 6 && Math.hypot(dx, dy) < 16) return { from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y } }; }
});
const pt = tile => tileOnScreen(page, tile);
await page.evaluate(({ from, to }) => window.__game.scene.centerOn((from.x + to.x + 1) * 16, (from.y + to.y + 1) * 16, 1.5), pair);
await page.keyboard.press('s'); let point = await pt(pair.from); await page.mouse.click(point.x, point.y);
point = await pt(pair.to); await page.mouse.move(point.x, point.y); await page.waitForTimeout(300);
await page.screenshot({ path: 'shots/11-preview.png' });
await page.mouse.click(point.x, point.y); await page.waitForTimeout(300);
await page.screenshot({ path: 'shots/12-curves.png' });
await browser.close();
