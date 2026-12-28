// At any zoom the map can be scrolled until each of its edges reaches the middle of the screen,
// so nothing at the edge stays hidden under the top bar or the bottom panel.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, aPhone } from '../browser.mjs';
const browser = await launch();
for (const [vp, mobile] of [[{ width: 1440, height: 900 }, false], [{ width: 375, height: 667 }, true]]) {
  const page = await browser.newPage(mobile ? aPhone({ ...vp, scale: 1 }) : { viewport: vp });
  await page.goto(PAGE);
  await startGame(page, { pause: false });
  for (const zoom of ['min', 1.2]) {
    const edges = await page.evaluate(z => {
      const { scene } = window.__game;
      scene.centerOn(scene.W / 2, scene.H / 2, z === 'min' ? 0.01 : z);
      const sw = scene.app.screen.width, sh = scene.app.screen.height, k = scene.view.z;
      const at = () => { const view = scene.viewport(); return { left: -view.x * k, top: -view.y * k, right: (scene.W - view.x) * k, bottom: (scene.H - view.y) * k }; };
      scene.pan(1e6, 1e6); const tl = at();
      scene.pan(-1e7, -1e7); const br = at();
      return { sw, sh, tl, br };
    }, zoom);
    const near = (actual, expected) => Math.abs(actual - expected) < 2;
    assert.ok(near(edges.tl.left, edges.sw / 2) && near(edges.tl.top, edges.sh / 2), `${vp.width}px, zoom ${zoom}: top-left corner reaches the middle ${JSON.stringify(edges.tl)}`);
    assert.ok(near(edges.br.right, edges.sw / 2) && near(edges.br.bottom, edges.sh / 2), `${vp.width}px, zoom ${zoom}: bottom-right corner reaches the middle ${JSON.stringify(edges.br)}`);
  }
  await page.evaluate(() => { const { scene } = window.__game; scene.centerOn(0, scene.H, 0.01); });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `shots/edges-${vp.width}.png` });
  await page.close();
}
console.log('scroll edges ok');
await browser.close();
