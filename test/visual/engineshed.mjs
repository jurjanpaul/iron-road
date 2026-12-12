// A close look at stations with an engine shop, straight and on a diagonal.
import { PAGE, launch, startGame } from '../browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await page.goto(PAGE);
await startGame(page);
const at = await page.evaluate(() => {
  const { game, api, scene } = window.__game;
  game.cash = 1e8;
  const [first, second] = game.world.cities;
  api.placeStation(game, first.x, first.y);
  api.layTrack(game, api.findBuildPath(game.world, first, second));
  api.placeStation(game, second.x, second.y);
  const shed = game.stations[1];
  for (const id of ['engineshop', 'yard', 'hotel', 'postoffice']) api.buyImprovement(game, shed.id, id);
  scene.redrawTrack(); scene.redrawStations();
  return [game.stations[0], shed].map(station => ({ x: station.x, y: station.y }));
});
for (const [k, station] of at.entries()) {
  await page.evaluate(station => window.__game.scene.centerOn((station.x + 0.5) * 32, (station.y + 0.5) * 32, 3), station);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `shots/engineshed-${k}.png`, clip: { x: 260, y: 200, width: 420, height: 400 } });
}
await browser.close();
