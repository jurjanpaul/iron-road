// Feedback is seen: the outcome of an action taken in a dialog shows inside that dialog (pinned to the
// bottom of its scrolling body), and a passing message (a toast) is drawn above any open dialog, never under it.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, setRoute } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
await buildLine(page);
await closeModals(page);
const note = async kind => {
  const note = page.locator('#modal .sheet-body .dialog-note');
  await note.waitFor({ timeout: 3000 });
  assert.match(await note.getAttribute('class'), new RegExp(`\\b${kind}\\b`));
  const box = await note.boundingBox(), body = await page.locator('#modal .sheet-body').boundingBox();
  assert.ok(box.y >= body.y && box.y + box.height <= body.y + body.height + 1, 'in view inside the dialog');
  return note.textContent();
};

// a toast is drawn above an open dialog
await page.click('#finance-btn');
await page.waitForSelector('#modal .finance');
const onTop = await page.evaluate(() => {
  const toast = document.getElementById('toast');
  toast.textContent = 'A passing message'; toast.className = 'show';
  toast.style.pointerEvents = 'auto'; // (clicks pass through a toast; for this look, it must be found)
  const rect = toast.getBoundingClientRect();
  const hit = toast.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
  toast.style.pointerEvents = ''; toast.className = '';
  return hit;
});
assert.ok(onTop, 'the toast is above the dialog');

// Finances: an order that fails says why, in the dialog
// (the cash gone, and Repay pressed before the dialog shows that, as it soon does)
await page.evaluate(() => { window.__game.game.cash = 0; document.querySelector('#modal [data-repay]').click(); });
assert.match(await note('warn'), /cash/i, 'why the bond could not be repaid');
await closeModals(page);

// Buy Train: a purchase that fails says why, in the dialog (here: its engine shop gone since the dialog opened)
await page.evaluate(() => (window.__game.game.cash = 5e6));
await page.keyboard.press('b');
await page.waitForSelector('.buy [data-buy]');
await setRoute(page, [0, 1]); // the route: both stations
// (pressed before the dialog shows that, as it soon does)
await page.evaluate(() => {
  for (const station of window.__game.game.stations) station.improvements = station.improvements.filter(improvement => improvement !== 'engineshop');
  document.querySelector('.buy [data-buy]').click();
});
assert.match(await note('warn'), /engine shop/i, 'why the train could not be bought');
await closeModals(page);

// the Game menu: saving says so, in the dialog
await page.evaluate(() => (window.__game.game.cash = 5e6));
await page.click('text=Game');
await page.click('#modal [data-save]');
assert.match(await note('ok'), /saved/i);
await page.screenshot({ path: 'shots/feedback-saved.png' });

assert.deepEqual(errors, []);
await browser.close();
console.log('feedback ok');
