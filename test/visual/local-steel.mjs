import { PAGE, launch, startGame, tileOnScreen } from '../browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(PAGE);
await startGame(page, { map: 'gb', pause: false });
await page.waitForFunction(() => window.__game.game.world.region === 'gb');
const result = await page.evaluate(() => {
  const { game, scene, api } = window.__game, world = game.world;
  // a station site covering both a coal mine and a steel mill
  for (const mill of world.industries.filter(industry => industry.type === 'steelmill')) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const x = mill.x + dx, y = mill.y + dy, i = y * world.w + x;
    if (world.terrain[i] < 2 || world.industryAt[i] >= 0) continue;
    if (!world.industries.some(other => other.type === 'coalmine' && Math.max(Math.abs(other.x - x), Math.abs(other.y - y)) <= 3)) continue;
    api.placeStation(game, x, y); api.upgradeStation(game, 0);
    scene.redrawStations(); scene.centerOn((x + .5) * 32, (y + .5) * 32, 1.4);
    return { name: game.stations[0].name, supply: game.stations[0].supply, mill: mill.name };
  }
});
console.log(JSON.stringify(result));
await page.keyboard.press('i');
await page.evaluate(() => { window.__game.advance(window.__game.game, 70); });
await page.waitForTimeout(300);
const station = await page.evaluate(() => window.__game.game.stations[0]);
const pt = await tileOnScreen(page, station);
await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(600);
await page.screenshot({ path: 'shots/gb-10-local-steel.png' });
await browser.close();
