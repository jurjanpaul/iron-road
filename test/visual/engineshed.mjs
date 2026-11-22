// A close look at stations with an engine shop, straight and on a diagonal.
import { PAGE, launch, startGame } from '../browser.mjs';
const b = await launch();
const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
await p.goto(PAGE);
await startGame(p);
const at = await p.evaluate(() => {
  const { game, api, scene } = window.__game;
  game.cash = 1e8;
  const [a, c] = game.world.cities;
  api.placeStation(game, a.x, a.y);
  api.layTrack(game, api.findBuildPath(game.world, a, c));
  api.placeStation(game, c.x, c.y);
  const B = game.stations[1];
  for (const id of ['engineshop', 'yard', 'hotel', 'postoffice']) api.buyImprovement(game, B.id, id);
  scene.redrawTrack(); scene.redrawStations();
  return [game.stations[0], B].map(s => ({ x: s.x, y: s.y }));
});
for (const [k, s] of at.entries()) {
  await p.evaluate(s => window.__game.scene.centerOn((s.x + 0.5) * 32, (s.y + 0.5) * 32, 3), s);
  await p.waitForTimeout(500);
  await p.screenshot({ path: `shots/engineshed-${k}.png`, clip: { x: 260, y: 200, width: 420, height: 400 } });
}
await b.close();
