// The focus tab: when it names something on the map (not the tool in hand), it holds a button (a thin outline round the
// type and name; the whole tab answers) that opens the panel's view of it in a dialog, kept up to date; for a train it also follows it. While a train is followed
// its engine stays in sight: in the part of the map not covered by the top bar or, on a phone, the panel.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, clickTile, tapTile, tileOnScreen, pickTrain } from '../browser.mjs';

const outlined = page => page.$eval('#focus', element => parseFloat(getComputedStyle(element, '::before').borderTopWidth) > 0);
// where the following train's engine is on the screen, and the part of the map in sight
const inSight = page => page.evaluate(() => {
  const { scene, ui } = window.__game, head = scene.trainHead(ui.following()), view = scene.viewport(), rect = scene.app.canvas.getBoundingClientRect();
  const sx = rect.left + (head.x - view.x) * scene.view.z, sy = rect.top + (head.y - view.y) * scene.view.z;
  const side = document.getElementById('side').getBoundingClientRect(), bar = document.querySelector('.clock').getBoundingClientRect();
  const bottom = side.left <= rect.left + 1 ? side.top : rect.bottom; // (a phone: the panel across the bottom)
  return { sx, sy, top: bar.bottom, bottom, left: rect.left, right: side.left <= rect.left + 1 ? rect.right : side.left };
});

const browser = await launch();
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), errors = collectErrors(page);
  await page.goto(PAGE); await startGame(page);
  const line = await buildLine(page, { zoom: 1.2 });
  await closeModals(page);

  // the tool in hand: the name is no button, and a click shows nothing new
  assert.equal(await outlined(page), false, 'a tool: no outline');
  await page.click('#focus');
  assert.equal(await page.locator('#modal .focus-view').count(), 0, 'a tool: no dialog');

  // a station: an outlined name, and its view in a dialog, the same as in the panel
  await clickTile(page, line.from);
  assert.equal(await outlined(page), true, 'a station: the tab outlined');
  await page.click('#focus-kind'); // (anywhere on the tab)
  await page.waitForSelector('#modal .focus-view');
  assert.equal(await page.textContent('#modal h1'), await page.textContent('#focus-name'));
  assert.equal(await page.$eval('#modal .focus-view', element => element.innerText), await page.$eval('#context', element => element.innerText), 'the panel’s view');
  await page.screenshot({ path: 'shots/focus-dialog-station.png' });
  await page.click('#modal [data-close]');

  // a town: the same
  const town = await page.evaluate(() => { const city = window.__game.game.world.cities.find(city => city.size === 3); return { x: city.x + 1, y: city.y }; });
  await page.evaluate(tile => window.__game.scene.centerOn(tile.x * 32, tile.y * 32, 1.2), town);
  await page.waitForTimeout(200);
  await clickTile(page, town);
  if (await outlined(page)) {
    await page.click('#focus');
    await page.waitForSelector('#modal .focus-view');
    assert.equal(await page.$eval('#modal .focus-view', element => element.innerText), await page.$eval('#context', element => element.innerText), 'a town: the panel’s view');
    await page.click('#modal [data-close]');
  }

  // with Survey: a double click on the map does the same; a single click, or two far apart, only brings it into focus
  await page.click('.tool[data-tool="inspect"]');
  await page.evaluate(tile => window.__game.scene.centerOn((tile.x + 0.5) * 32, (tile.y + 0.5) * 32, 1.2), line.from);
  await page.waitForTimeout(200);
  await clickTile(page, line.from);
  await page.waitForTimeout(700);
  await clickTile(page, line.from);
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#modal .focus-view').count(), 0, 'two clicks far apart: no dialog');
  { const at = await tileOnScreen(page, line.from); await page.mouse.dblclick(at.x, at.y); }
  await page.waitForSelector('#modal .focus-view');
  assert.equal(await page.textContent('#modal h1'), await page.textContent('#focus-name'), 'a double click: its view');
  await page.click('#modal [data-close]');

  // a train: its view in a dialog, kept up to date, and followed, its engine in sight
  await pickTrain(page, line.train);
  await page.evaluate(tile => window.__game.scene.centerOn((tile.x - 25) * 32, (tile.y - 15) * 32), line.from); // (look away)
  await page.evaluate(() => { window.__game.ui.stopFollowing(); });
  await page.click('#focus');
  await page.waitForSelector('#modal .focus-view');
  assert.equal(await page.evaluate(() => window.__game.ui.following()), line.train, 'followed');
  await page.evaluate(id => { window.__game.game.trains.find(candidate => candidate.id === id).name = 'The Rocket'; }, line.train);
  await page.waitForFunction(() => document.querySelector('#modal h1')?.textContent === 'The Rocket', null, { timeout: 5000 }); // (kept up to date)
  await page.screenshot({ path: 'shots/focus-dialog-train.png' });
  await page.click('#modal [data-close]');
  await page.waitForTimeout(300);
  const sight = await inSight(page);
  assert.ok(sight.sx > sight.left && sight.sx < sight.right && sight.sy > sight.top && sight.sy < sight.bottom, `the engine in sight: ${JSON.stringify(sight)}`);
  assert.deepEqual(errors, []);
}
{
  // a phone: the panel opened across the bottom, the followed engine above it
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage(), errors = collectErrors(page);
  await page.goto(PAGE); await startGame(page);
  const line = await buildLine(page, { zoom: 1.2 });
  await closeModals(page);
  await pickTrain(page, line.train);
  await page.waitForTimeout(600);
  for (let i = 0; i < 4; i++) {
    const sight = await inSight(page);
    assert.ok(sight.sy > sight.top && sight.sy < sight.bottom, `the engine above the panel and below the bar: ${JSON.stringify(sight)}`);
    await page.waitForTimeout(700);
  }
  await page.screenshot({ path: 'shots/focus-follow-phone.png' });
  await page.tap('#focus');
  await page.waitForSelector('#modal .focus-view');
  await page.click('#modal [data-close]');
  // a double tap on a station with Survey
  await page.evaluate(tile => { window.__game.ui.stopFollowing(); window.__game.scene.centerOn((tile.x + 0.5) * 32, (tile.y + 5) * 32, 1.2); }, line.to);
  await page.waitForTimeout(300);
  // (beside another heavy test the two taps may come more than half a second apart, which is no double tap: again, then)
  for (let i = 0; i < 10 && !(await page.locator('#modal .focus-view').count()); i++) {
    await tapTile(page, line.to, { wait: 0 }); await tapTile(page, line.to, { wait: 500 });
  }
  await page.waitForSelector('#modal .focus-view');
  assert.deepEqual(errors, []);
  await ctx.close();
}
await browser.close();
console.log('focus-dialog ok');
