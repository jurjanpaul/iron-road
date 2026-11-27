// Feedback is seen: the outcome of an action taken in a dialog shows inside that dialog (pinned to the
// bottom of its scrolling body), and a passing message (a toast) is drawn above any open dialog, never under it.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
await buildLine(p);
await closeModals(p);
const note = async kind => {
  const n = p.locator('#modal .sheet-body .dialog-note');
  await n.waitFor({ timeout: 3000 });
  assert.match(await n.getAttribute('class'), new RegExp(`\\b${kind}\\b`));
  const box = await n.boundingBox(), body = await p.locator('#modal .sheet-body').boundingBox();
  assert.ok(box.y >= body.y && box.y + box.height <= body.y + body.height + 1, 'in view inside the dialog');
  return n.textContent();
};

// a toast is drawn above an open dialog
await p.click('#finance-btn');
await p.waitForSelector('#modal .finance');
const onTop = await p.evaluate(() => {
  const t = document.getElementById('toast');
  t.textContent = 'A passing message'; t.className = 'show';
  t.style.pointerEvents = 'auto'; // (clicks pass through a toast; for this look, it must be found)
  const r = t.getBoundingClientRect();
  const hit = t.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  t.style.pointerEvents = ''; t.className = '';
  return hit;
});
assert.ok(onTop, 'the toast is above the dialog');

// Finances: an order that fails says why, in the dialog
// (the cash gone, and Repay pressed before the dialog shows that, as it soon does)
await p.evaluate(() => { window.__game.game.cash = 0; document.querySelector('#modal [data-repay]').click(); });
assert.match(await note('warn'), /cash/i, 'why the bond could not be repaid');
await closeModals(p);

// Buy Train: a purchase that fails says why, in the dialog (here: its engine shop gone since the dialog opened)
await p.evaluate(() => (window.__game.game.cash = 5e6));
await p.keyboard.press('b');
await p.waitForSelector('.buy [data-buy]');
for (const stop of await p.locator('.buy [data-stop]').all()) await stop.click(); // the route: both stations
// (pressed before the dialog shows that, as it soon does)
await p.evaluate(() => {
  for (const s of window.__game.game.stations) s.improvements = s.improvements.filter(i => i !== 'engineshop');
  document.querySelector('.buy [data-buy]').click();
});
assert.match(await note('warn'), /engine shop/i, 'why the train could not be bought');
await closeModals(p);

// the Game menu: saving says so, in the dialog
await p.evaluate(() => (window.__game.game.cash = 5e6));
await p.click('text=Game');
await p.click('#modal [data-save]');
assert.match(await note('ok'), /saved/i);
await p.screenshot({ path: 'shots/feedback-saved.png' });

assert.deepEqual(errors, []);
await b.close();
console.log('feedback ok');
