// What rival networks look like after fifteen years, now that they link their stations.
import { PAGE, launch, startGame, closeModals } from '../browser.mjs';
const b = await launch();
const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
await p.goto(PAGE);
await startGame(p);
await p.evaluate(() => { const { game, advance } = window.__game; advance(game, 360 * 15); game.news.length = 0; });
await closeModals(p, { max: 80, wait: 30 });
await p.evaluate(() => {
  const { game, scene } = window.__game;
  const own = game.stations.filter(s => s.owner === game.rivals[0].id);
  const cx = own.reduce((n, s) => n + s.x, 0) / own.length, cy = own.reduce((n, s) => n + s.y, 0) / own.length;
  scene.centerOn((cx + 0.5) * 32, (cy + 0.5) * 32, 0.45);
});
await p.waitForTimeout(800);
await p.screenshot({ path: 'shots/rival-network-15y.png' });
await b.close();
