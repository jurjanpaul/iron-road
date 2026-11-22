import { PAGE, launch, startGame, ready } from '../browser.mjs';
const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(PAGE);
await startGame(p, { map: 'gb', pause: false });
await p.waitForFunction(() => window.__game.game.world.region === 'gb');
const r = await p.evaluate(() => {
  const { game, scene, api: m } = window.__game, w = game.world;
  // a station site covering both a coal mine and a steel mill
  for (const mill of w.industries.filter(i => i.type === 'steelmill')) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const x = mill.x + dx, y = mill.y + dy, i = y * w.w + x;
    if (w.terrain[i] < 2 || w.industryAt[i] >= 0) continue;
    if (!w.industries.some(o => o.type === 'coalmine' && Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) <= 3)) continue;
    m.placeStation(game, x, y); m.upgradeStation(game, 0);
    scene.redrawStations(); scene.centerOn((x + .5) * 32, (y + .5) * 32, 1.4);
    return { name: game.stations[0].name, supply: game.stations[0].supply, mill: mill.name };
  }
});
console.log(JSON.stringify(r));
await p.keyboard.press('i');
await p.evaluate(() => { const s = window.__game.game.stations[0]; window.__game.advance(window.__game.game, 70); });
await p.waitForTimeout(300);
const s = await p.evaluate(() => window.__game.game.stations[0]);
const pt = await p.evaluate(([x, y]) => { const { scene } = window.__game; const v = scene.viewport(); return { x: ((x + .5) * 32 - v.x) * scene.view.z, y: ((y + .5) * 32 - v.y) * scene.view.z }; }, [s.x, s.y]);
await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(600);
await p.screenshot({ path: 'shots/gb-10-local-steel.png' });
await b.close();
