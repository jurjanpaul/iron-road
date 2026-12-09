// The train edit dialog: a train can be renamed there, and retired from there (no longer from the train's panel).
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, pickTrain } from '../browser.mjs';

const b = await launch();
for (const device of [{ viewport: { width: 1280, height: 900 } }, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]) {
  const p = await b.newPage(device);
  const errors = collectErrors(p);
  await p.goto(PAGE);
  await startGame(p);
  const line = await buildLine(p);
  await closeModals(p);
  await p.evaluate(() => { window.__game.game.speed = 0; });
  const name = () => p.evaluate(id => window.__game.game.trains.find(t => t.id === id)?.name, line.train);
  const before = await name();

  // the panel has no Retire button any more; the edit dialog has the name and Retire
  await pickTrain(p, line.train);
  assert.equal(await p.locator('#side [data-retire]').count(), 0, 'no Retire in the panel');
  await p.click(`#side [data-edit="${line.train}"]`);
  await p.waitForSelector('#modal [data-buy]');
  const field = p.locator('#modal input[name="train-name"]');
  assert.equal(await field.inputValue(), before, 'the name, ready to change');
  assert.equal(await field.getAttribute('maxlength'), '32');
  const top = await p.$eval('#modal input[name="train-name"]', e => e.getBoundingClientRect().top);
  const route = await p.$eval('#modal .plan-list', e => e.getBoundingClientRect().top);
  assert.ok(top < route, 'the name comes first, before the route');
  // Retire directly beneath the name, before the locomotive
  const retire = await p.$eval('#modal [data-retire]', e => e.getBoundingClientRect());
  const nameBox = await p.$eval('#modal .train-name-field', e => e.getBoundingClientRect());
  const engine = await p.$eval('#modal .cols h4', e => e.getBoundingClientRect().top);
  // Retire: a filled red button, glowing red like the gold ones glow gold
  const look = await p.$eval('#modal [data-retire]', e => { const c = getComputedStyle(e); return { bg: c.backgroundImage, shadow: c.boxShadow }; });
  assert.match(look.bg, /linear-gradient\(rgb\(2\d\d, \d{2,3}, \d{2,3}\), rgb\(1\d\d, \d{2}, \d{2}\)\)/, `filled red: ${look.bg}`);
  assert.match(look.shadow, /rgba\(224, 100, 84, 0\.35\)/, `a red glow: ${look.shadow}`);
  // the name field as wide as the dialog allows; the (small) button under its right end
  // (both measured at once: the dialog may still be moving into place)
  const [fieldBox, cols, retireNow] = await p.evaluate(() => { const f = document.querySelector('#modal input[name="train-name"]').getBoundingClientRect(), e = document.querySelector('#modal .cols'), r = e.getBoundingClientRect(); return [{ right: f.right }, r.right - parseFloat(getComputedStyle(e).paddingRight), { right: document.querySelector('#modal [data-retire]').getBoundingClientRect().right }]; });
  assert.ok(Math.abs(fieldBox.right - cols) < 1.5, `the name field reaches the dialog's padding (${fieldBox.right} vs ${cols})`);
  assert.ok(Math.abs(retireNow.right - fieldBox.right) < 1.5, `Retire right-aligned with it (${retireNow.right} vs ${fieldBox.right})`);
  assert.ok(retire.height < 30, `a small button (${retire.height})`);
  assert.ok(retire.top >= nameBox.bottom && retire.top - nameBox.bottom < 16 && retire.bottom < engine, 'Retire right under the name');
  await p.waitForTimeout(500); // (faded in)
  await p.screenshot({ path: `shots/train-edit-${device.isMobile ? 'phone' : 'desk'}.png` });

  // no empty name
  await field.fill('   ');
  assert.ok(!(await p.isEnabled('#modal [data-buy]')), 'no Apply without a name');
  // a new name, applied with Apply
  await field.fill('The Night Mail');
  assert.ok(await p.isEnabled('#modal [data-buy]'));
  await p.click('#modal [data-buy]');
  await p.waitForTimeout(300);
  assert.equal(await name(), 'The Night Mail');
  await p.waitForFunction(() => /The Night Mail/.test(document.querySelector('#focus-name')?.textContent), null, { timeout: 3000 }); // the panel shows the new name
  await p.click('#trains-btn');
  assert.match(await p.textContent('#modal .train-list'), /The Night Mail/, 'and so does the Trains list');
  await closeModals(p);

  // Close leaves the name as it was
  await pickTrain(p, line.train);
  await p.click(`#side [data-edit="${line.train}"]`);
  await p.locator('#modal input[name="train-name"]').fill('Something else');
  await p.click('#modal [data-close]');
  assert.equal(await name(), 'The Night Mail', 'not renamed without Apply');

  // retiring, from the dialog: asked first
  await pickTrain(p, line.train);
  await p.click(`#side [data-edit="${line.train}"]`);
  await p.click(`#modal [data-retire="${line.train}"]`);
  await p.waitForSelector('[data-confirm-retire]');
  await p.click('[data-confirm-retire]');
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.__game.game.trains.length), 0, 'retired');

  assert.deepEqual(errors, []);
  await p.close();
}
await b.close();
console.log('train-edit ok');
