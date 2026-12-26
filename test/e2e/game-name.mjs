// The game is called Magnate of the Iron Road: on the title screen (set in three lines: Magnate, a bold "of" between
// rules, the Iron Road; fitting even a narrow phone),
// in the browser tab and in the box at the top left. In Dutch: Magnaat van de IJzeren Weg, set the same way.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors } from '../browser.mjs';


// where the title's letters, rules and engine are drawn, in CSS px, read from screenshots of the sheet (steam hidden;
// the letters without the engine, the engine without the rules, the rules alone).
// Rows and columns with ink: darker than the paper.
async function inkOf(page) {
  const frame = await page.$eval('.intro .game-title', element => { const rect = element.getBoundingClientRect(); return { x: Math.round(rect.x - 20), y: Math.round(rect.y - 10), width: Math.round(rect.width + 40), height: Math.round(rect.height + 20) }; });
  const boxes = await page.evaluate(frame => Object.fromEntries(['.t-magnate', '.t-road', '.t-engine', '.t-of'].map(selector => {
    const rect = document.querySelector(`.intro .game-title ${selector}`).getBoundingClientRect();
    return [selector, { top: rect.top - frame.y, bottom: rect.bottom - frame.y, left: rect.left - frame.x, right: rect.right - frame.x }];
  })), frame);
  const shot = async css => {
    await page.addStyleTag({ content: `.intro .t-engine .steam { visibility: hidden !important } ${css}` }).then(tag => tag.evaluate(element => element.setAttribute('data-ink', '')));
    const png = await page.screenshot({ clip: frame, animations: 'disabled' });
    await page.evaluate(() => document.querySelectorAll('style[data-ink]').forEach(element => element.remove()));
    return png.toString('base64');
  };
  const plain = await shot('.intro .t-engine { visibility: hidden !important }'), bare = await shot('.intro .t-of::before, .intro .t-of::after { visibility: hidden !important }'), rulesOnly = await shot('.intro .t-engine, .intro .t-of-text { visibility: hidden !important }');
  return page.evaluate(async ({ plain, bare, rulesOnly, boxes, w, h }) => {
    const pixels = async b64 => { const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
      const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; const context = canvas.getContext('2d'); context.drawImage(img, 0, 0, w, h); return context.getImageData(0, 0, w, h).data; };
    const [all, noRules, rules] = await Promise.all([plain, bare, rulesOnly].map(pixels));
    const dark = (data, x, y) => { const i = (Math.round(y) * w + Math.round(x)) * 4; return data[i] + data[i + 1] + data[i + 2] < 560; };
    const rows = (data, box, x0 = box.left, x1 = box.right) => { const ys = []; for (let y = Math.ceil(box.top); y < box.bottom; y++) for (let x = Math.ceil(x0); x < x1; x++) if (dark(data, x, y)) { ys.push(y); break; } return ys; };
    const cols = (data, box, y0 = box.top, y1 = box.bottom) => { const xs = []; for (let x = Math.ceil(box.left); x < box.right; x++) for (let y = Math.ceil(y0); y < y1; y++) if (dark(data, x, y)) { xs.push(x); break; } return xs; };
    const word = box => { const xs = cols(all, box), ys = rows(all, box); return { left: xs[0], right: xs.at(-1), w: xs.at(-1) - xs[0], top: ys[0] }; };
    const magnateBox = boxes['.t-magnate'], roadBox = boxes['.t-road'], engineBox = boxes['.t-engine'], ofBox = boxes['.t-of'];
    const magnate = word(magnateBox), road = word(roadBox);
    // Magnate's baseline: the bottom of its last three letters (its g, the one below the line, is left of them)
    magnate.baseline = rows(all, magnateBox, magnateBox.left + (magnateBox.right - magnateBox.left) * 0.62, magnateBox.right).at(-1) + 1;
    // the rules, seen right of the engine: their top and bottom lines
    const ruleRows = rows(rules, { ...ofBox, top: ofBox.top - 20, bottom: ofBox.bottom + 20 }, engineBox.right + 4, engineBox.right + 8);
    if (!ruleRows.length) throw new Error(`no rules seen: ${JSON.stringify({ ofBox, engineBox, w, h })}`);
    const lines = ruleRows.reduce((ls, y) => (ls.length && y - ls.at(-1).at(-1) <= 1 ? ls.at(-1).push(y) : ls.push([y]), ls), []);
    const engine = cols(noRules, { ...engineBox, top: engineBox.top - 10, bottom: engineBox.bottom + 10 });
    return { magnate, road, cowcatcher: engine.at(-1), wheels: rows(noRules, engineBox, engineBox.left, engineBox.left + (engineBox.right - engineBox.left) * 0.8).at(-1) + 1 /* (left of the cowcatcher) */, lowerRule: lines.at(-1)[0], ruleMiddle: (lines[0][0] + lines.at(-1).at(-1) + 1) / 2 };
  }, { plain, bare, rulesOnly, boxes, w: frame.width, h: frame.height });
}

const browser = await launch();
const NAMES = {
  en: { tab: 'Magnate of the Iron Road — a Railroad Tycoon tribute', name: 'Magnate of the Iron Road', lines: ['Magnate', 'of', 'the Iron Road'], last: 0.7307 },
  nl: { tab: 'Magnaat van de IJzeren Weg (Magnate of the Iron Road)', name: 'Magnaat van de IJzeren Weg', lines: ['Magnaat', 'van', 'de IJzeren Weg'], last: 0.687 },
};
for (const [lang, { tab, name, lines, last }] of Object.entries(NAMES)) for (const vp of [{ viewport: { width: 1280, height: 900 } }, { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }]) {
  const ctx = await browser.newContext(vp); const page = await ctx.newPage();
  const errors = collectErrors(page);
  await page.goto(`${PAGE}&lang=${lang}`);
  await page.waitForSelector('.intro .game-title');
  assert.equal(await page.title(), tab);
  assert.equal(await page.getAttribute('.intro .game-title', 'aria-label'), name);
  assert.deepEqual(await page.$$eval('.intro .game-title > span', elements => elements.map(element => element.innerText.trim())), lines);
  const fit = await page.evaluate(() => {
    const sheet = document.querySelector('.intro').getBoundingClientRect();
    return [...document.querySelectorAll('.intro .game-title > span')].map(span => { const rect = span.getBoundingClientRect(); return rect.left >= sheet.left - 1 && rect.right <= sheet.right + 1; });
  });
  assert.ok(fit.every(Boolean), `the title fits the sheet at ${vp.viewport.width} px`);
  // Magnate and Iron Road as wide as each other (their text, not their boxes), in mixed case
  const [wm, wr] = await page.evaluate(() => ['.t-magnate', '.t-road'].map(selector => { const range = document.createRange(); range.selectNodeContents(document.querySelector(`.intro .game-title ${selector}`)); return range.getBoundingClientRect().width; }));
  assert.ok(Math.abs(wm - wr) / wr < 0.05, `Magnate ${wm} and Iron Road ${wr} the same width`);
  assert.equal(await page.$eval('.intro .game-title', element => getComputedStyle(element).textTransform), 'none', 'no capitals');
  // an American 4-4-0, in its own colours, heading out (right), on the rule right of "of", in front of it, without
  // a rail of its own
  const eng = await page.evaluate(() => {
    const element = document.querySelector('.intro .game-title .t-of .t-engine'), of = document.querySelector('.intro .game-title .t-of-text');
    if (!element) return null;
    const rect = element.getBoundingClientRect(), ofRect = of.getBoundingClientRect(), sheet = document.querySelector('.intro').getBoundingClientRect();
    const track = element.closest('.t-track');
    return { hidden: track?.getAttribute('aria-hidden') ?? null, right: rect.left > ofRect.right, inside: rect.right <= sheet.right + 1,
      american: /American/.test(element.querySelector('svg')?.getAttribute('aria-label') ?? ''), flipped: getComputedStyle(element).transform !== 'none',
      front: getComputedStyle(track).zIndex === '1', rail: element.querySelectorAll('svg rect[width="200"]').length };
  });
  assert.ok(eng, 'an engine on the title');
  assert.deepEqual(eng, { hidden: 'true', right: true, inside: true, american: true, flipped: false, front: true, rail: 0 });
  assert.ok(!(await page.locator('.intro .year').count()), 'no year in the title');
  // the engine runs on the spot: its wheels, rods and steam all moving
  const running = await page.$eval('.intro .t-engine', element => element.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running').map(animation => animation.animationName));
  for (const k of ['lw-spin', 'lw-rod', 'lw-main', 'lw-head', 'lw-puff']) assert.ok(running.includes(k), `${k} running`);
  await page.waitForTimeout(1500); // (the sheet settled)
  // measured on the picture itself (what the eye sees, not what the text boxes say): Magnate and the Iron Road as wide;
  // the cowcatcher ending where Road's d ends; the wheels on the lower rule; the rules between the two big lines, the gaps
  // in proportion to the lines' sizes
  const ink = await inkOf(page);
  assert.ok(Math.abs(ink.magnate.w - ink.road.w) / ink.road.w < 0.05, `Magnate ${ink.magnate.w} and the Iron Road ${ink.road.w} as wide`);
  assert.ok(Math.abs(ink.cowcatcher - ink.road.right) <= 2, `the cowcatcher ends at ${ink.cowcatcher}, the d at ${ink.road.right}`);
  assert.ok(Math.abs(ink.wheels - ink.lowerRule) <= 1.5, `the wheels (to ${ink.wheels}) on the lower rule (from ${ink.lowerRule})`);
  const up = ink.ruleMiddle - ink.magnate.baseline, down = ink.road.top - ink.ruleMiddle, sizes = last / 1.172;
  // (allowing a pixel of rounding either way: where the title lands on a fraction of a pixel, the rules snap to a
  // different pixel row than the letters)
  const [least, most] = [(down - 1) / (up + 1), (down + 1) / (up - 1)];
  assert.ok(most > sizes * 0.9 && least < sizes * 1.15, `the gaps ${up} above and ${down} below the rules in proportion to the lines (${(down / up).toFixed(2)})`);
  const at = await page.$eval('.intro .t-engine', element => element.getBoundingClientRect().x);
  await page.waitForTimeout(300);
  assert.equal(await page.$eval('.intro .t-engine', element => element.getBoundingClientRect().x), at, 'the engine stays in place');
  if (vp.viewport.width > 900) {
    await startGame(page);
    // the box at the top left: the title set the same way, small, in the panel's colours
    assert.deepEqual(await page.$$eval('.brand .game-title > span', elements => elements.map(element => element.textContent)), lines);
    assert.equal(await page.getAttribute('.brand .game-title', 'aria-label'), name);
    const [bm, br] = await page.evaluate(() => ['.t-magnate', '.t-road'].map(selector => { const range = document.createRange(); range.selectNodeContents(document.querySelector(`.brand .game-title ${selector}`)); return range.getBoundingClientRect().width; }));
    assert.ok(Math.abs(bm - br) / br < 0.05, `in the box too, Magnate ${bm} and Iron Road ${br} the same width`);
    // no engine in the box, and no gold: the words in cream
    assert.equal(await page.locator('.brand .t-engine').count(), 0, 'no engine in the box');
    assert.equal(await page.$eval('.brand .t-magnate', element => getComputedStyle(element).color), 'rgb(243, 234, 210)', 'Magnate in cream');
    assert.equal(await page.$eval('.brand .t-road', element => getComputedStyle(element).color), 'rgb(243, 234, 210)', 'Iron Road in cream');
    assert.equal(await page.$eval('.brand .t-of', element => getComputedStyle(element, '::before').borderTopColor), 'rgb(201, 162, 74)', 'its rules in the brass of the frame');
    // the double rules drawn to the same proportions as on the title screen (not as coarse)
    const ruleRatio = selector => page.$eval(selector, element => { const style = getComputedStyle(element, '::before'); return parseFloat(style.height) / parseFloat(getComputedStyle(element.closest('.game-title')).getPropertyValue('--r')); });
    const small = await ruleRatio('.brand .t-of');
    assert.ok(small < 0.1, `the box's rules ${small.toFixed(3)} of its size, as fine as on the title screen (0.05)`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
}
await browser.close();
console.log('game-name ok');
