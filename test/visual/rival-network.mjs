// What rival networks look like after fifteen years, now that they link their stations.
import { PAGE, launch, startGame, closeModals } from '../browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
await page.goto(PAGE);
await startGame(page);
await page.evaluate(() => { const { game, advance } = window.__game; advance(game, 360 * 15); game.news.length = 0; });
await closeModals(page, { max: 80, wait: 30 });
await page.evaluate(() => {
  const { game, scene } = window.__game;
  const own = game.stations.filter(station => station.owner === game.rivals[0].id);
  const cx = own.reduce((sum, station) => sum + station.x, 0) / own.length, cy = own.reduce((sum, station) => sum + station.y, 0) / own.length;
  scene.centerOn((cx + 0.5) * 32, (cy + 0.5) * 32, 0.45);
});
await page.waitForTimeout(800);
await page.screenshot({ path: 'shots/rival-network-15y.png' });
await browser.close();
