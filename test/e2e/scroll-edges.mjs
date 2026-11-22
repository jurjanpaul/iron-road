// At any zoom the map can be scrolled until each of its edges reaches the middle of the screen,
// so nothing at the edge stays hidden under the top bar or the bottom panel.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame } from '../browser.mjs';
const b = await launch();
for (const [vp, mobile] of [[{ width: 1440, height: 900 }, false], [{ width: 375, height: 667 }, true]]) {
  const p = await b.newPage({ viewport: vp, isMobile: mobile, hasTouch: mobile });
  await p.goto(PAGE);
  await startGame(p, { pause: false });
  for (const zoom of ['min', 1.2]) {
    const edges = await p.evaluate(z => {
      const { scene } = window.__game;
      scene.centerOn(scene.W / 2, scene.H / 2, z === 'min' ? 0.01 : z);
      const sw = scene.app.screen.width, sh = scene.app.screen.height, k = scene.view.z;
      const at = () => { const v = scene.viewport(); return { left: -v.x * k, top: -v.y * k, right: (scene.W - v.x) * k, bottom: (scene.H - v.y) * k }; };
      scene.pan(1e6, 1e6); const tl = at();
      scene.pan(-1e7, -1e7); const br = at();
      return { sw, sh, tl, br };
    }, zoom);
    const near = (a, x) => Math.abs(a - x) < 2;
    assert.ok(near(edges.tl.left, edges.sw / 2) && near(edges.tl.top, edges.sh / 2), `${vp.width}px, zoom ${zoom}: top-left corner reaches the middle ${JSON.stringify(edges.tl)}`);
    assert.ok(near(edges.br.right, edges.sw / 2) && near(edges.br.bottom, edges.sh / 2), `${vp.width}px, zoom ${zoom}: bottom-right corner reaches the middle ${JSON.stringify(edges.br)}`);
  }
  await p.evaluate(() => { const { scene } = window.__game; scene.centerOn(0, scene.H, 0.01); });
  await p.waitForTimeout(400);
  await p.screenshot({ path: `shots/edges-${vp.width}.png` });
  await p.close();
}
console.log('scroll edges ok');
await b.close();
