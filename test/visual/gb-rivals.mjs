// Great Britain after three years of rival building: a visual check.
import { PAGE, launch, startGame, closeModals } from '../browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(PAGE);
await startGame(page, { map: 'gb', pause: false });
await page.waitForFunction(() => window.__game.game.world.region === 'gb');
await page.click('#speed [data-speed="0"]');
await page.evaluate(() => { const { game } = window.__game; window.__game.advance(game, 360 * 3); });
await closeModals(page, { max: 40, wait: 60 });
await page.evaluate(() => { const { game, scene } = window.__game; const station = game.stations.find(candidate => candidate.owner === 1); scene.centerOn((station.x + 0.5) * 32, (station.y + 0.5) * 32, 0.55); });
await page.waitForTimeout(800);
await page.screenshot({ path: 'shots/gb-rivals.png' });
console.log(await page.evaluate(() => window.__game.game.rivals.map(rival => `${rival.name}: ${window.__game.game.stations.filter(station => station.owner === rival.id).map(station => station.name).join(', ')}`).join('\n')));
await browser.close();
