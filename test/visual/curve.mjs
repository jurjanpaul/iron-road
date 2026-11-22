import { PAGE, launch, startGame } from '../browser.mjs';
const b = await launch();
const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
await p.goto(PAGE);
await startGame(p);
const pair = await p.evaluate(() => {
  const { game } = window.__game; const cs = game.world.cities;
  for (const a of cs) for (const c of cs) { const dx = c.x - a.x, dy = c.y - a.y; if (dx > 6 && Math.abs(dy) > 6 && Math.hypot(dx, dy) < 16) return { a: { x: a.x, y: a.y }, c: { x: c.x, y: c.y } }; }
});
const pt = t => p.evaluate(([x, y]) => { const { scene } = window.__game; const v = scene.viewport(); return { x: ((x + .5) * 32 - v.x) * scene.view.z, y: ((y + .5) * 32 - v.y) * scene.view.z }; }, [t.x, t.y]);
await p.evaluate(({ a, c }) => window.__game.scene.centerOn((a.x + c.x + 1) * 16, (a.y + c.y + 1) * 16, 1.5), pair);
await p.keyboard.press('s'); let q = await pt(pair.a); await p.mouse.click(q.x, q.y);
q = await pt(pair.c); await p.mouse.move(q.x, q.y); await p.waitForTimeout(300);
await p.screenshot({ path: 'shots/11-preview.png' });
await p.mouse.click(q.x, q.y); await p.waitForTimeout(300);
await p.screenshot({ path: 'shots/12-curves.png' });
await b.close();
