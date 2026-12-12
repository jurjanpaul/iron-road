// The train edit dialog: a train can be renamed there, and retired from there (no longer from the train's panel).
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, pickTrain } from '../browser.mjs';

const browser = await launch();
for (const device of [{ viewport: { width: 1280, height: 900 } }, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]) {
  const page = await browser.newPage(device);
  const errors = collectErrors(page);
  await page.goto(PAGE);
  await startGame(page);
  const line = await buildLine(page);
  await closeModals(page);
  await page.evaluate(() => { window.__game.game.speed = 0; });
  const name = () => page.evaluate(id => window.__game.game.trains.find(candidate => candidate.id === id)?.name, line.train);
  const before = await name();

  // the panel has no Retire button any more; the edit dialog has the name and Retire
  await pickTrain(page, line.train);
  assert.equal(await page.locator('#side [data-retire]').count(), 0, 'no Retire in the panel');
  await page.click(`#side [data-edit="${line.train}"]`);
  await page.waitForSelector('#modal [data-buy]');
  const field = page.locator('#modal input[name="train-name"]');
  assert.equal(await field.inputValue(), before, 'the name, ready to change');
  assert.equal(await field.getAttribute('maxlength'), '32');
  const top = await page.$eval('#modal input[name="train-name"]', element => element.getBoundingClientRect().top);
  const route = await page.$eval('#modal .plan-list', element => element.getBoundingClientRect().top);
  assert.ok(top < route, 'the name comes first, before the route');
  // Retire directly beneath the name, before the locomotive
  const retire = await page.$eval('#modal [data-retire]', element => element.getBoundingClientRect());
  const nameBox = await page.$eval('#modal .train-name-field', element => element.getBoundingClientRect());
  const engine = await page.$eval('#modal .cols h4', element => element.getBoundingClientRect().top);
  // Retire: a filled red button, glowing red like the gold ones glow gold
  const look = await page.$eval('#modal [data-retire]', element => { const style = getComputedStyle(element); return { bg: style.backgroundImage, shadow: style.boxShadow }; });
  assert.match(look.bg, /linear-gradient\(rgb\(2\d\d, \d{2,3}, \d{2,3}\), rgb\(1\d\d, \d{2}, \d{2}\)\)/, `filled red: ${look.bg}`);
  assert.match(look.shadow, /rgba\(224, 100, 84, 0\.35\)/, `a red glow: ${look.shadow}`);
  // the name field as wide as the dialog allows; the (small) button under its right end
  // (both measured at once: the dialog may still be moving into place)
  const [fieldBox, cols, retireNow] = await page.evaluate(() => { const fieldRect = document.querySelector('#modal input[name="train-name"]').getBoundingClientRect(), cols = document.querySelector('#modal .cols'), rect = cols.getBoundingClientRect(); return [{ right: fieldRect.right }, rect.right - parseFloat(getComputedStyle(cols).paddingRight), { right: document.querySelector('#modal [data-retire]').getBoundingClientRect().right }]; });
  assert.ok(Math.abs(fieldBox.right - cols) < 1.5, `the name field reaches the dialog's padding (${fieldBox.right} vs ${cols})`);
  assert.ok(Math.abs(retireNow.right - fieldBox.right) < 1.5, `Retire right-aligned with it (${retireNow.right} vs ${fieldBox.right})`);
  assert.ok(retire.height < 30, `a small button (${retire.height})`);
  assert.ok(retire.top >= nameBox.bottom && retire.top - nameBox.bottom < 16 && retire.bottom < engine, 'Retire right under the name');
  await page.waitForTimeout(500); // (faded in)
  await page.screenshot({ path: `shots/train-edit-${device.isMobile ? 'phone' : 'desk'}.png` });

  // no empty name
  await field.fill('   ');
  assert.ok(!(await page.isEnabled('#modal [data-buy]')), 'no Apply without a name');
  // a new name, applied with Apply
  await field.fill('The Night Mail');
  assert.ok(await page.isEnabled('#modal [data-buy]'));
  await page.click('#modal [data-buy]');
  await page.waitForTimeout(300);
  assert.equal(await name(), 'The Night Mail');
  await page.waitForFunction(() => /The Night Mail/.test(document.querySelector('#focus-name')?.textContent), null, { timeout: 3000 }); // the panel shows the new name
  await page.click('#trains-btn');
  assert.match(await page.textContent('#modal .train-list'), /The Night Mail/, 'and so does the Trains list');
  await closeModals(page);

  // Close leaves the name as it was
  await pickTrain(page, line.train);
  await page.click(`#side [data-edit="${line.train}"]`);
  await page.locator('#modal input[name="train-name"]').fill('Something else');
  await page.click('#modal [data-close]');
  assert.equal(await name(), 'The Night Mail', 'not renamed without Apply');

  // retiring, from the dialog: asked first
  await pickTrain(page, line.train);
  await page.click(`#side [data-edit="${line.train}"]`);
  await page.click(`#modal [data-retire="${line.train}"]`);
  await page.waitForSelector('[data-confirm-retire]');
  await page.click('[data-confirm-retire]');
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__game.game.trains.length), 0, 'retired');

  assert.deepEqual(errors, []);
  await page.close();
}
await browser.close();
console.log('train-edit ok');
