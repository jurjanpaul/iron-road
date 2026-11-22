// Great Britain after three years of rival building: a visual check.
import { PAGE, launch, startGame, ready, closeModals } from '../browser.mjs';
const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(PAGE);
await startGame(p, { map: 'gb', pause: false });
await p.waitForFunction(() => window.__game.game.world.region === 'gb');
await p.click('#speed [data-speed="0"]');
await p.evaluate(() => { const { game } = window.__game; window.__game.advance(game, 360 * 3); });
await closeModals(p, { max: 40, wait: 60 });
await p.evaluate(() => { const { game, scene } = window.__game; const s = game.stations.find(s => s.owner === 1); scene.centerOn((s.x + 0.5) * 32, (s.y + 0.5) * 32, 0.55); });
await p.waitForTimeout(800);
await p.screenshot({ path: 'shots/gb-rivals.png' });
console.log(await p.evaluate(() => window.__game.game.rivals.map(r => `${r.name}: ${window.__game.game.stations.filter(s => s.owner === r.id).map(s => s.name).join(', ')}`).join('\n')));
await b.close();
