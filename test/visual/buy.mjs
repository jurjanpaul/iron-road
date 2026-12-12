// The Buy a Train dialog with locomotive pictures, early and late in the game, on both maps.
import { PAGE, launch, ready } from '../browser.mjs';
const browser = await launch();
for (const [map, year, vp] of [['us', 1890, { width: 1280, height: 900 }], ['gb', 1850, { width: 1280, height: 900 }], ['us', 1890, { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: vp });
  await page.goto(PAGE);
  await page.waitForSelector('.intro', { timeout: 60000 });
  if (map === 'gb') await page.click('[data-map="gb"]');
  await page.click('text=Begin');
  await ready(page);
  await page.click('#speed [data-speed="0"]');
  await page.evaluate(y => {
    const { game, api } = window.__game; game.date.year = y; game.cash = 1e7;
    const [first, second] = game.world.cities; api.placeStation(game, first.x, first.y);
    const path = api.findBuildPath(game.world, first, second); api.layTrack(game, path); api.placeStation(game, second.x, second.y);
  }, year);
  await page.keyboard.press('b'); await page.waitForTimeout(400);
  if (!(await page.locator('.engine-pick').count())) { await page.click('[data-tool="train"]').catch(() => {}); await page.waitForTimeout(400); }
  await page.screenshot({ path: `shots/buy-${map}-${vp.width}.png` });
  console.log(map, vp.width, await page.locator('.plan-stop .engine svg').count(), 'pictures');
  await page.close();
}
await browser.close();
