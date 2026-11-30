// The game is called Magnate of the Iron Road: on the title screen (set in three lines, fitting even a narrow phone),
// in the browser tab and in the box at the top left.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors } from '../browser.mjs';

const b = await launch();
for (const vp of [{ viewport: { width: 1280, height: 900 } }, { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }]) {
  const ctx = await b.newContext(vp); const p = await ctx.newPage();
  const errors = collectErrors(p);
  await p.goto(PAGE);
  await p.waitForSelector('.intro .game-title');
  assert.equal(await p.title(), 'Magnate of the Iron Road — a Railroad Tycoon tribute');
  assert.equal(await p.getAttribute('.intro .game-title', 'aria-label'), 'Magnate of the Iron Road');
  assert.deepEqual(await p.$$eval('.intro .game-title > span', s => s.map(e => e.innerText.trim())), ['Magnate', 'of the', 'Iron Road']);
  const fit = await p.evaluate(() => {
    const sheet = document.querySelector('.intro').getBoundingClientRect();
    return [...document.querySelectorAll('.intro .game-title > span')].map(s => { const r = s.getBoundingClientRect(); return r.left >= sheet.left - 1 && r.right <= sheet.right + 1; });
  });
  assert.ok(fit.every(Boolean), `the title fits the sheet at ${vp.viewport.width} px`);
  // Magnate and Iron Road as wide as each other (their text, not their boxes), in mixed case
  const [wm, wr] = await p.evaluate(() => ['.t-magnate', '.t-road'].map(q => { const r = document.createRange(); r.selectNodeContents(document.querySelector(`.intro .game-title ${q}`)); return r.getBoundingClientRect().width; }));
  assert.ok(Math.abs(wm - wr) / wr < 0.05, `Magnate ${wm} and Iron Road ${wr} the same width`);
  assert.equal(await p.$eval('.intro .game-title', e => getComputedStyle(e).textTransform), 'none', 'no capitals');
  // an American 4-4-0, in its own colours, on the rule right of "of the", heading out (right): clear of both big lines
  const eng = await p.evaluate(() => {
    const e = document.querySelector('.intro .game-title .t-of .t-engine'), of = document.querySelector('.intro .game-title .t-of-text');
    if (!e) return null;
    const r = e.getBoundingClientRect(), o = of.getBoundingClientRect(), sheet = document.querySelector('.intro').getBoundingClientRect();
    const ink = q => { const g = document.createRange(); g.selectNodeContents(document.querySelector(q)); return g.getBoundingClientRect(); };
    // where the letters are drawn (Playfair Display: text boxes run from 1.08 of the size above the baseline; capitals
    // reach 0.71 above it): Magnate's baseline (its g, the one letter below it, is far left) and Iron Road's capitals
    const size = q => parseFloat(getComputedStyle(document.querySelector(q)).fontSize);
    const baseline = ink('.intro .game-title .t-magnate').top + 1.08 * size('.intro .game-title .t-magnate');
    const caps = ink('.intro .game-title .t-road').top + (1.08 - 0.71) * size('.intro .game-title .t-road');
    return { hidden: e.getAttribute('aria-hidden'), right: r.left > o.right, inside: r.right <= sheet.right + 1, clear: r.top >= baseline - 1 && r.bottom <= caps + 1,
      american: /American/.test(e.querySelector('svg')?.getAttribute('aria-label') ?? ''), flipped: getComputedStyle(e).transform !== 'none' };
  });
  assert.ok(eng, 'an engine on the title');
  assert.deepEqual(eng, { hidden: 'true', right: true, inside: true, clear: true, american: true, flipped: false });
  assert.ok(!(await p.locator('.intro .year').count()), 'no year in the title');
  // the engine runs on the spot: its wheels, rods and steam all moving
  const running = await p.$eval('.intro .t-engine', e => e.getAnimations({ subtree: true }).filter(a => a.playState === 'running').map(a => a.animationName));
  for (const k of ['lw-spin', 'lw-rod', 'lw-main', 'lw-head', 'lw-puff']) assert.ok(running.includes(k), `${k} running`);
  await p.waitForTimeout(1500); // (the sheet settled)
  const at = await p.$eval('.intro .t-engine', e => e.getBoundingClientRect().x);
  await p.waitForTimeout(300);
  assert.equal(await p.$eval('.intro .t-engine', e => e.getBoundingClientRect().x), at, 'the engine stays in place');
  if (vp.viewport.width > 900) {
    await startGame(p);
    // the box at the top left: the title set the same way, small, in the panel's colours
    assert.deepEqual(await p.$$eval('.brand .game-title > span', s => s.map(e => e.textContent)), ['Magnate', 'of the', 'Iron Road']);
    assert.equal(await p.getAttribute('.brand .game-title', 'aria-label'), 'Magnate of the Iron Road');
    const [bm, br] = await p.evaluate(() => ['.t-magnate', '.t-road'].map(q => { const r = document.createRange(); r.selectNodeContents(document.querySelector(`.brand .game-title ${q}`)); return r.getBoundingClientRect().width; }));
    assert.ok(Math.abs(bm - br) / br < 0.05, `in the box too, Magnate ${bm} and Iron Road ${br} the same width`);
    // no engine in the box, and no gold: the words in cream
    assert.equal(await p.locator('.brand .t-engine').count(), 0, 'no engine in the box');
    assert.equal(await p.$eval('.brand .t-magnate', e => getComputedStyle(e).color), 'rgb(243, 234, 210)', 'Magnate in cream');
    assert.equal(await p.$eval('.brand .t-road', e => getComputedStyle(e).color), 'rgb(243, 234, 210)', 'Iron Road in cream');
    assert.equal(await p.$eval('.brand .t-of', e => getComputedStyle(e, '::before').borderTopColor), 'rgb(201, 162, 74)', 'its rules in the brass of the frame');
    // the double rules drawn to the same proportions as on the title screen (not as coarse)
    const ruleRatio = q => p.$eval(q, e => { const s = getComputedStyle(e, '::before'); return parseFloat(s.height) / parseFloat(getComputedStyle(e.closest('.game-title')).getPropertyValue('--r')); });
    const small = await ruleRatio('.brand .t-of');
    assert.ok(small < 0.1, `the box's rules ${small.toFixed(3)} of its size, as fine as on the title screen (0.05)`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
}
await b.close();
console.log('game-name ok');
