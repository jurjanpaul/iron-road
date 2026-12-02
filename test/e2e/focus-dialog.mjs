// The focus tab: when it names something on the map (not the tool in hand), it holds a button (a thin outline round the
// type and name; the whole tab answers) that opens the panel's view of it in a dialog, kept up to date; for a train it also follows it. While a train is followed
// its engine stays in sight: in the part of the map not covered by the top bar or, on a phone, the panel.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, clickTile, tapTile, tileOnScreen, pickTrain } from '../browser.mjs';

const outlined = p => p.$eval('#focus', e => parseFloat(getComputedStyle(e, '::before').borderTopWidth) > 0);
// where the following train's engine is on the screen, and the part of the map in sight
const inSight = p => p.evaluate(() => {
  const { scene, ui } = window.__game, h = scene.trainHead(ui.following()), v = scene.viewport(), r = scene.app.canvas.getBoundingClientRect();
  const sx = r.left + (h.x - v.x) * scene.view.z, sy = r.top + (h.y - v.y) * scene.view.z;
  const side = document.getElementById('side').getBoundingClientRect(), bar = document.querySelector('.clock').getBoundingClientRect();
  const bottom = side.left <= r.left + 1 ? side.top : r.bottom; // (a phone: the panel across the bottom)
  return { sx, sy, top: bar.bottom, bottom, left: r.left, right: side.left <= r.left + 1 ? r.right : side.left };
});

const b = await launch();
{
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }), errors = collectErrors(p);
  await p.goto(PAGE); await startGame(p);
  const line = await buildLine(p, { zoom: 1.2 });
  await closeModals(p);

  // the tool in hand: the name is no button, and a click shows nothing new
  assert.equal(await outlined(p), false, 'a tool: no outline');
  await p.click('#focus');
  assert.equal(await p.locator('#modal .focus-view').count(), 0, 'a tool: no dialog');

  // a station: an outlined name, and its view in a dialog, the same as in the panel
  await clickTile(p, line.a);
  assert.equal(await outlined(p), true, 'a station: the tab outlined');
  await p.click('#focus-kind'); // (anywhere on the tab)
  await p.waitForSelector('#modal .focus-view');
  assert.equal(await p.textContent('#modal h1'), await p.textContent('#focus-name'));
  assert.equal(await p.$eval('#modal .focus-view', e => e.innerText), await p.$eval('#context', e => e.innerText), 'the panel’s view');
  await p.screenshot({ path: 'shots/focus-dialog-station.png' });
  await p.click('#modal [data-close]');

  // a town: the same
  const town = await p.evaluate(() => { const c = window.__game.game.world.cities.find(c => c.size === 3); return { x: c.x + 1, y: c.y }; });
  await p.evaluate(t => window.__game.scene.centerOn(t.x * 32, t.y * 32, 1.2), town);
  await p.waitForTimeout(200);
  await clickTile(p, town);
  if (await outlined(p)) {
    await p.click('#focus');
    await p.waitForSelector('#modal .focus-view');
    assert.equal(await p.$eval('#modal .focus-view', e => e.innerText), await p.$eval('#context', e => e.innerText), 'a town: the panel’s view');
    await p.click('#modal [data-close]');
  }

  // with Survey: a double click on the map does the same; a single click, or two far apart, only brings it into focus
  await p.click('.tool[data-tool="inspect"]');
  await p.evaluate(a => window.__game.scene.centerOn((a.x + 0.5) * 32, (a.y + 0.5) * 32, 1.2), line.a);
  await p.waitForTimeout(200);
  await clickTile(p, line.a);
  await p.waitForTimeout(700);
  await clickTile(p, line.a);
  await p.waitForTimeout(300);
  assert.equal(await p.locator('#modal .focus-view').count(), 0, 'two clicks far apart: no dialog');
  { const at = await tileOnScreen(p, line.a); await p.mouse.dblclick(at.x, at.y); }
  await p.waitForSelector('#modal .focus-view');
  assert.equal(await p.textContent('#modal h1'), await p.textContent('#focus-name'), 'a double click: its view');
  await p.click('#modal [data-close]');

  // a train: its view in a dialog, kept up to date, and followed, its engine in sight
  await pickTrain(p, line.train);
  await p.evaluate(a => window.__game.scene.centerOn((a.x - 25) * 32, (a.y - 15) * 32), line.a); // (look away)
  await p.evaluate(() => { window.__game.ui.stopFollowing(); });
  await p.click('#focus');
  await p.waitForSelector('#modal .focus-view');
  assert.equal(await p.evaluate(() => window.__game.ui.following()), line.train, 'followed');
  await p.evaluate(id => { window.__game.game.trains.find(t => t.id === id).name = 'The Rocket'; }, line.train);
  await p.waitForFunction(() => document.querySelector('#modal h1')?.textContent === 'The Rocket', null, { timeout: 5000 }); // (kept up to date)
  await p.screenshot({ path: 'shots/focus-dialog-train.png' });
  await p.click('#modal [data-close]');
  await p.waitForTimeout(300);
  const s = await inSight(p);
  assert.ok(s.sx > s.left && s.sx < s.right && s.sy > s.top && s.sy < s.bottom, `the engine in sight: ${JSON.stringify(s)}`);
  assert.deepEqual(errors, []);
}
{
  // a phone: the panel opened across the bottom, the followed engine above it
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage(), errors = collectErrors(p);
  await p.goto(PAGE); await startGame(p);
  const line = await buildLine(p, { zoom: 1.2 });
  await closeModals(p);
  await pickTrain(p, line.train);
  await p.waitForTimeout(600);
  for (let i = 0; i < 4; i++) {
    const s = await inSight(p);
    assert.ok(s.sy > s.top && s.sy < s.bottom, `the engine above the panel and below the bar: ${JSON.stringify(s)}`);
    await p.waitForTimeout(700);
  }
  await p.screenshot({ path: 'shots/focus-follow-phone.png' });
  await p.tap('#focus');
  await p.waitForSelector('#modal .focus-view');
  await p.click('#modal [data-close]');
  // a double tap on a station with Survey
  await p.evaluate(a => { window.__game.ui.stopFollowing(); window.__game.scene.centerOn((a.x + 0.5) * 32, (a.y + 5) * 32, 1.2); }, line.c);
  await p.waitForTimeout(300);
  await tapTile(p, line.c, { wait: 0 }); await tapTile(p, line.c, { wait: 0 });
  await p.waitForSelector('#modal .focus-view');
  assert.deepEqual(errors, []);
  await ctx.close();
}
await b.close();
console.log('focus-dialog ok');
