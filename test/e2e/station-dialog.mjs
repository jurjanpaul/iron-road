// With the Station tool, a click (or tap) on one of your own stations opens its view in a dialog, the same as in the
// panel, to upgrade it or add improvements there; the dialog keeps up. A rival's station: still a warning.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, clickTile, tapTile } from '../browser.mjs';

const b = await launch();
{
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }), errors = collectErrors(p);
  await p.goto(PAGE); await startGame(p);
  const line = await buildLine(p, { zoom: 1.2 });
  await closeModals(p);
  await p.evaluate(() => { window.__game.game.cash = 5e6; });
  const station = await p.evaluate(a => window.__game.game.stations.find(s => s.x === a.x && s.y === a.y), line.a);

  await p.click('.tool[data-tool="depot"]');
  await clickTile(p, line.a);
  await p.waitForSelector('#modal .focus-view');
  assert.equal(await p.textContent('#modal h1'), station.name, 'its name at the top');
  assert.match(await p.textContent('#modal .focus-view'), /Depot · opened/, 'the panel’s view of it');
  assert.doesNotMatch(await p.textContent('#toast'), /already a station/, 'no warning');
  await p.screenshot({ path: 'shots/station-dialog-1.png' });

  // upgrade it there: done, and the dialog shows it at once
  await p.click('#modal [data-upgrade]');
  await p.waitForFunction(() => /Station · opened/.test(document.querySelector('#modal .focus-view')?.textContent ?? ''));
  assert.equal(await p.evaluate(id => window.__game.game.stations[id].type, station.id), 'station');
  // and an improvement
  const imp = await p.getAttribute('#modal button[data-imp]', 'data-imp');
  await p.click(`#modal button[data-imp="${imp}"]`);
  await p.waitForFunction(i => !document.querySelector(`#modal button[data-imp="${i}"]`), imp);
  assert.ok(await p.evaluate(([id, i]) => window.__game.game.stations[id].improvements.includes(i), [station.id, imp]), 'built');
  assert.ok(await p.locator('#modal .imp.owned').count() >= 1, 'shown as owned');
  await p.screenshot({ path: 'shots/station-dialog-2.png' });
  // closed with the Close button at its bottom: the last thing in it
  const close = await p.$eval('#modal .sheet-body', e => { const b = [...e.querySelectorAll('button')].at(-1); return { text: b.textContent.trim(), close: b.hasAttribute('data-close'), last: !b.closest('.focus-view') }; });
  assert.deepEqual(close, { text: 'Close', close: true, last: true }, 'a Close button at the bottom');
  await p.$eval('#modal .sheet-body > .fin-actions', e => e.scrollIntoView({ block: 'end' }));
  await p.screenshot({ path: 'shots/station-dialog-3-close.png' });
  await p.click('#modal .sheet-body > .fin-actions [data-close]');
  await p.waitForSelector('#modal .focus-view', { state: 'detached', timeout: 3000 });
  assert.equal(await p.evaluate(() => document.body.dataset.tool), 'depot', 'the Station tool still in hand');

  // a rival's station: a warning, no dialog
  const rival = await p.evaluate(() => {
    const { game, api, scene } = window.__game;
    const r = api.addRival(game), c = game.world.cities.find(c => !game.stations.some(s => Math.hypot(s.x - c.x, s.y - c.y) < 6) && api.placeStation(game, c.x, c.y, r.id).ok);
    scene.redrawStations(); scene.centerOn((c.x + 0.5) * 32, (c.y + 0.5) * 32, 1.2);
    return { x: c.x, y: c.y };
  });
  await p.waitForTimeout(300);
  await clickTile(p, rival);
  await p.waitForTimeout(300);
  assert.equal(await p.locator('#modal .focus-view').count(), 0, 'no dialog for a rival’s station');
  assert.deepEqual(errors, []);
}
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage(), errors = collectErrors(p);
  await p.goto(PAGE); await startGame(p);
  const line = await buildLine(p, { zoom: 1.2 });
  await closeModals(p);
  await p.evaluate(a => window.__game.scene.centerOn((a.x + 0.5) * 32, (a.y + 6) * 32, 1.2), line.a); // (above the panel)
  await p.tap('.tool[data-tool="depot"]');
  // a tap beside it first: too close, shown in red
  await tapTile(p, { x: line.a.x + 1, y: line.a.y });
  const red = await p.evaluate(() => window.__game.scene.catchment());
  assert.ok(red && !red.ok, 'too close: the area shown in red');
  await tapTile(p, line.a);
  await p.waitForSelector('#modal .focus-view');
  await p.screenshot({ path: 'shots/station-dialog-phone.png' });
  assert.equal(await p.evaluate(() => window.__game.scene.catchment()), null, 'then the station itself: the red area gone');
  assert.deepEqual(errors, []);
  await ctx.close();
}
await b.close();
console.log('station-dialog ok');
