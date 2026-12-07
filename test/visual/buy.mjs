// The Buy a Train dialog with locomotive pictures, early and late in the game, on both maps.
import { PAGE, launch, ready } from '../browser.mjs';
const b = await launch();
for (const [map, year, vp] of [['us', 1890, { width: 1280, height: 900 }], ['gb', 1850, { width: 1280, height: 900 }], ['us', 1890, { width: 390, height: 844 }]]) {
  const p = await b.newPage({ viewport: vp });
  await p.goto(PAGE);
  await p.waitForSelector('.intro', { timeout: 60000 });
  if (map === 'gb') await p.click('[data-map="gb"]');
  await p.click('text=Begin');
  await ready(p);
  await p.click('#speed [data-speed="0"]');
  await p.evaluate(y => {
    const { game, api } = window.__game; game.date.year = y; game.cash = 1e7;
    const [a, c] = game.world.cities; api.placeStation(game, a.x, a.y);
    const path = api.findBuildPath(game.world, a, c); api.layTrack(game, path); api.placeStation(game, c.x, c.y);
  }, year);
  await p.keyboard.press('b'); await p.waitForTimeout(400);
  if (!(await p.locator('.engine-pick').count())) { await p.click('[data-tool="train"]').catch(() => {}); await p.waitForTimeout(400); }
  await p.screenshot({ path: `shots/buy-${map}-${vp.width}.png` });
  console.log(map, vp.width, await p.locator('.plan-stop .engine svg').count(), 'pictures');
  await p.close();
}
await b.close();
