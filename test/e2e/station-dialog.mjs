// With the Station tool, a click (or tap) on one of your own stations opens its view in a dialog, the same as in the
// panel, to upgrade it or add improvements there; the dialog keeps up. A rival's station: still a warning.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, clickTile, tapTile } from '../browser.mjs';

const browser = await launch();
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), errors = collectErrors(page);
  await page.goto(PAGE); await startGame(page);
  const line = await buildLine(page, { zoom: 1.2 });
  await closeModals(page);
  await page.evaluate(() => { window.__game.game.cash = 5e6; });
  const station = await page.evaluate(town => { const { id, name } = window.__game.game.stations.find(station => station.x === town.x && station.y === town.y); return { id, name }; }, line.from);

  await page.click('.tool[data-tool="depot"]');
  await clickTile(page, line.from);
  await page.waitForSelector('#modal .focus-view');
  assert.equal(await page.textContent('#modal h1'), station.name, 'its name at the top');
  assert.match(await page.textContent('#modal .focus-view'), /Depot · opened/, 'the panel’s view of it');
  assert.doesNotMatch(await page.textContent('#toast'), /already a station/, 'no warning');
  await page.screenshot({ path: 'shots/station-dialog-1.png' });

  // upgrade it there: done, and the dialog shows it at once
  await page.click('#modal [data-upgrade]');
  await page.waitForFunction(() => /Station · opened/.test(document.querySelector('#modal .focus-view')?.textContent ?? ''));
  assert.equal(await page.evaluate(id => window.__game.game.stations[id].type, station.id), 'station');
  // and an improvement
  const imp = await page.getAttribute('#modal button[data-imp]', 'data-imp');
  await page.click(`#modal button[data-imp="${imp}"]`);
  await page.waitForFunction(improvement => !document.querySelector(`#modal button[data-imp="${improvement}"]`), imp);
  assert.ok(await page.evaluate(([id, improvement]) => window.__game.game.stations[id].improvements.includes(improvement), [station.id, imp]), 'built');
  assert.ok(await page.locator('#modal .imp.owned').count() >= 1, 'shown as owned');
  await page.screenshot({ path: 'shots/station-dialog-2.png' });
  // closed with the Close button at its bottom: the last thing in it
  const close = await page.$eval('#modal .sheet-body', element => { const button = [...element.querySelectorAll('button')].at(-1); return { text: button.textContent.trim(), close: button.hasAttribute('data-close'), last: !button.closest('.focus-view') }; });
  assert.deepEqual(close, { text: 'Close', close: true, last: true }, 'a Close button at the bottom');
  await page.$eval('#modal .sheet-body > .fin-actions', element => element.scrollIntoView({ block: 'end' }));
  await page.screenshot({ path: 'shots/station-dialog-3-close.png' });
  await page.click('#modal .sheet-body > .fin-actions [data-close]');
  await page.waitForSelector('#modal .focus-view', { state: 'detached', timeout: 3000 });
  assert.equal(await page.evaluate(() => document.body.dataset.tool), 'depot', 'the Station tool still in hand');

  // a rival's station: a warning, no dialog
  const rival = await page.evaluate(() => {
    const { game, api, scene } = window.__game;
    const rival = api.addRival(game), city = game.world.cities.find(candidate => !game.stations.some(station => Math.hypot(station.x - candidate.x, station.y - candidate.y) < 6) && api.placeStation(game, candidate.x, candidate.y, rival.id).ok);
    scene.redrawStations(); scene.centerOn((city.x + 0.5) * 32, (city.y + 0.5) * 32, 1.2);
    return { x: city.x, y: city.y };
  });
  await page.waitForTimeout(300);
  await clickTile(page, rival);
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#modal .focus-view').count(), 0, 'no dialog for a rival’s station');
  assert.deepEqual(errors, []);
}
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage(), errors = collectErrors(page);
  await page.goto(PAGE); await startGame(page);
  const line = await buildLine(page, { zoom: 1.2 });
  await closeModals(page);
  await page.evaluate(town => window.__game.scene.centerOn((town.x + 0.5) * 32, (town.y + 6) * 32, 1.2), line.from); // (above the panel)
  await page.tap('.tool[data-tool="depot"]');
  // a tap beside it first: too close, shown in red
  await tapTile(page, { x: line.from.x + 1, y: line.from.y });
  const red = await page.evaluate(() => window.__game.scene.catchment());
  assert.ok(red && !red.ok, 'too close: the area shown in red');
  await tapTile(page, line.from);
  await page.waitForSelector('#modal .focus-view');
  await page.screenshot({ path: 'shots/station-dialog-phone.png' });
  assert.equal(await page.evaluate(() => window.__game.scene.catchment()), null, 'then the station itself: the red area gone');
  assert.deepEqual(errors, []);
  await ctx.close();
}
await browser.close();
console.log('station-dialog ok');
