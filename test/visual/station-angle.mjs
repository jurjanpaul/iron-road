// Stations on straight, diagonal and bent track: each should lie along its track.
import { PAGE, launch, startGame, closeModals } from '../browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await page.goto(PAGE);
await startGame(page);
const info = await page.evaluate(() => {
  const { game, api, scene } = window.__game;
  game.cash = 1e8;
  const city = game.world.cities[0];
  const home = { x: city.x, y: city.y };
  const r0 = api.placeStation(game, home.x, home.y);
  const legs = [[12, 0], [9, 9], [0, 12], [-9, 9], [8, -12]];
  const placed = [];
  for (const [dx, dy] of legs) {
    const to = { x: home.x + dx, y: home.y + dy };
    const path = api.findBuildPath(game.world, home, to);
    if (!path) continue;
    const result = api.layTrack(game, path);
    if (!result.ok) continue;
    for (const k of [Math.floor(path.tiles.length * 0.6), path.tiles.length - 1]) {
      const [x, y] = path.tiles[k];
      const station = api.placeStation(game, x, y);
      if (station.ok) placed.push({ x, y, bits: game.world.track[y * game.world.w + x] });
    }
  }
  scene.redrawTrack(); scene.redrawStations();
  scene.centerOn((home.x + 0.5) * 32, (home.y + 2) * 32, 0.9);
  return { r0: r0.ok, placed };
});
console.log(JSON.stringify(info));
await closeModals(page, { max: 20, wait: 60 });
await page.waitForTimeout(600);
await page.screenshot({ path: 'shots/station-angles.png' });
await page.evaluate(({ placed }) => { const site = placed.find(candidate => candidate.bits === 34) ?? placed[0]; window.__game.scene.centerOn((site.x + 0.5) * 32, (site.y + 0.5) * 32, 2.6); }, info);
await page.waitForTimeout(500);
await page.screenshot({ path: 'shots/station-angle-close.png', clip: { x: 150, y: 150, width: 600, height: 500 } });
await browser.close();
