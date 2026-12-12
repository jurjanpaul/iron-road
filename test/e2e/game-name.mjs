// The game is called Magnate of the Iron Road: on the title screen (set in three lines: Magnate, a bold "of" between
// rules, the Iron Road; fitting even a narrow phone),
// in the browser tab and in the box at the top left.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors } from '../browser.mjs';


// where the title's letters, rules and engine are drawn, in CSS px, read from screenshots of the sheet (steam hidden;
// the letters without the engine, the engine without the rules, the rules alone).
// Rows and columns with ink: darker than the paper.
async function inkOf(p) {
  const frame = await p.$eval('.intro .game-title', e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x - 20), y: Math.round(r.y - 10), width: Math.round(r.width + 40), height: Math.round(r.height + 20) }; });
  const boxes = await p.evaluate(f => Object.fromEntries(['.t-magnate', '.t-road', '.t-engine', '.t-of'].map(q => {
    const r = document.querySelector(`.intro .game-title ${q}`).getBoundingClientRect();
    return [q, { top: r.top - f.y, bottom: r.bottom - f.y, left: r.left - f.x, right: r.right - f.x }];
  })), frame);
  const shot = async css => {
    await p.addStyleTag({ content: `.intro .t-engine .steam { visibility: hidden !important } ${css}` }).then(h => h.evaluate(e => e.setAttribute('data-ink', '')));
    const png = await p.screenshot({ clip: frame, animations: 'disabled' });
    await p.evaluate(() => document.querySelectorAll('style[data-ink]').forEach(e => e.remove()));
    return png.toString('base64');
  };
  const plain = await shot('.intro .t-engine { visibility: hidden !important }'), bare = await shot('.intro .t-of::before, .intro .t-of::after { visibility: hidden !important }'), rulesOnly = await shot('.intro .t-engine, .intro .t-of-text { visibility: hidden !important }');
  return p.evaluate(async ({ plain, bare, rulesOnly, boxes, w, h }) => {
    const pixels = async b64 => { const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
    const [all, noRules, rules] = await Promise.all([plain, bare, rulesOnly].map(pixels));
    const dark = (d, x, y) => { const i = (Math.round(y) * w + Math.round(x)) * 4; return d[i] + d[i + 1] + d[i + 2] < 560; };
    const rows = (d, b, x0 = b.left, x1 = b.right) => { const ys = []; for (let y = Math.ceil(b.top); y < b.bottom; y++) for (let x = Math.ceil(x0); x < x1; x++) if (dark(d, x, y)) { ys.push(y); break; } return ys; };
    const cols = (d, b, y0 = b.top, y1 = b.bottom) => { const xs = []; for (let x = Math.ceil(b.left); x < b.right; x++) for (let y = Math.ceil(y0); y < y1; y++) if (dark(d, x, y)) { xs.push(x); break; } return xs; };
    const word = b => { const xs = cols(all, b), ys = rows(all, b); return { left: xs[0], right: xs.at(-1), w: xs.at(-1) - xs[0], top: ys[0] }; };
    const M = boxes['.t-magnate'], R = boxes['.t-road'], E = boxes['.t-engine'], O = boxes['.t-of'];
    const magnate = word(M), road = word(R);
    // Magnate's baseline: the bottom of its last three letters (its g, the one below the line, is left of them)
    magnate.baseline = rows(all, M, M.left + (M.right - M.left) * 0.62, M.right).at(-1) + 1;
    // the rules, seen right of the engine: their top and bottom lines
    const ruleRows = rows(rules, { ...O, top: O.top - 20, bottom: O.bottom + 20 }, E.right + 4, E.right + 8);
    if (!ruleRows.length) throw new Error(`no rules seen: ${JSON.stringify({ O, E, w, h })}`);
    const lines = ruleRows.reduce((ls, y) => (ls.length && y - ls.at(-1).at(-1) <= 1 ? ls.at(-1).push(y) : ls.push([y]), ls), []);
    const engine = cols(noRules, { ...E, top: E.top - 10, bottom: E.bottom + 10 });
    return { magnate, road, cowcatcher: engine.at(-1), wheels: rows(noRules, E, E.left, E.left + (E.right - E.left) * 0.8).at(-1) + 1 /* (left of the cowcatcher) */, lowerRule: lines.at(-1)[0], ruleMiddle: (lines[0][0] + lines.at(-1).at(-1) + 1) / 2 };
  }, { plain, bare, rulesOnly, boxes, w: frame.width, h: frame.height });
}

const b = await launch();
for (const vp of [{ viewport: { width: 1280, height: 900 } }, { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }]) {
  const ctx = await b.newContext(vp); const p = await ctx.newPage();
  const errors = collectErrors(p);
  await p.goto(PAGE);
  await p.waitForSelector('.intro .game-title');
  assert.equal(await p.title(), 'Magnate of the Iron Road — a Railroad Tycoon tribute');
  assert.equal(await p.getAttribute('.intro .game-title', 'aria-label'), 'Magnate of the Iron Road');
  assert.deepEqual(await p.$$eval('.intro .game-title > span', s => s.map(e => e.innerText.trim())), ['Magnate', 'of', 'the Iron Road']);
  const fit = await p.evaluate(() => {
    const sheet = document.querySelector('.intro').getBoundingClientRect();
    return [...document.querySelectorAll('.intro .game-title > span')].map(s => { const r = s.getBoundingClientRect(); return r.left >= sheet.left - 1 && r.right <= sheet.right + 1; });
  });
  assert.ok(fit.every(Boolean), `the title fits the sheet at ${vp.viewport.width} px`);
  // Magnate and Iron Road as wide as each other (their text, not their boxes), in mixed case
  const [wm, wr] = await p.evaluate(() => ['.t-magnate', '.t-road'].map(q => { const r = document.createRange(); r.selectNodeContents(document.querySelector(`.intro .game-title ${q}`)); return r.getBoundingClientRect().width; }));
  assert.ok(Math.abs(wm - wr) / wr < 0.05, `Magnate ${wm} and Iron Road ${wr} the same width`);
  assert.equal(await p.$eval('.intro .game-title', e => getComputedStyle(e).textTransform), 'none', 'no capitals');
  // an American 4-4-0, in its own colours, heading out (right), on the rule right of "of", in front of it, without
  // a rail of its own
  const eng = await p.evaluate(() => {
    const e = document.querySelector('.intro .game-title .t-of .t-engine'), of = document.querySelector('.intro .game-title .t-of-text');
    if (!e) return null;
    const r = e.getBoundingClientRect(), o = of.getBoundingClientRect(), sheet = document.querySelector('.intro').getBoundingClientRect();
    const track = e.closest('.t-track');
    return { hidden: track?.getAttribute('aria-hidden') ?? null, right: r.left > o.right, inside: r.right <= sheet.right + 1,
      american: /American/.test(e.querySelector('svg')?.getAttribute('aria-label') ?? ''), flipped: getComputedStyle(e).transform !== 'none',
      front: getComputedStyle(track).zIndex === '1', rail: e.querySelectorAll('svg rect[width="200"]').length };
  });
  assert.ok(eng, 'an engine on the title');
  assert.deepEqual(eng, { hidden: 'true', right: true, inside: true, american: true, flipped: false, front: true, rail: 0 });
  assert.ok(!(await p.locator('.intro .year').count()), 'no year in the title');
  // the engine runs on the spot: its wheels, rods and steam all moving
  const running = await p.$eval('.intro .t-engine', e => e.getAnimations({ subtree: true }).filter(a => a.playState === 'running').map(a => a.animationName));
  for (const k of ['lw-spin', 'lw-rod', 'lw-main', 'lw-head', 'lw-puff']) assert.ok(running.includes(k), `${k} running`);
  await p.waitForTimeout(1500); // (the sheet settled)
  // measured on the picture itself (what the eye sees, not what the text boxes say): Magnate and the Iron Road as wide;
  // the cowcatcher ending where Road's d ends; the wheels on the lower rule; the rules between the two big lines, the gaps
  // in proportion to the lines' sizes
  const ink = await inkOf(p);
  assert.ok(Math.abs(ink.magnate.w - ink.road.w) / ink.road.w < 0.05, `Magnate ${ink.magnate.w} and the Iron Road ${ink.road.w} as wide`);
  assert.ok(Math.abs(ink.cowcatcher - ink.road.right) <= 2, `the cowcatcher ends at ${ink.cowcatcher}, the d at ${ink.road.right}`);
  assert.ok(Math.abs(ink.wheels - ink.lowerRule) <= 1.5, `the wheels (to ${ink.wheels}) on the lower rule (from ${ink.lowerRule})`);
  const up = ink.ruleMiddle - ink.magnate.baseline, down = ink.road.top - ink.ruleMiddle, sizes = 0.7307 / 1.172;
  // (allowing a pixel of rounding either way: where the title lands on a fraction of a pixel, the rules snap to a
  // different pixel row than the letters)
  const [least, most] = [(down - 1) / (up + 1), (down + 1) / (up - 1)];
  assert.ok(most > sizes * 0.9 && least < sizes * 1.15, `the gaps ${up} above and ${down} below the rules in proportion to the lines (${(down / up).toFixed(2)})`);
  const at = await p.$eval('.intro .t-engine', e => e.getBoundingClientRect().x);
  await p.waitForTimeout(300);
  assert.equal(await p.$eval('.intro .t-engine', e => e.getBoundingClientRect().x), at, 'the engine stays in place');
  if (vp.viewport.width > 900) {
    await startGame(p);
    // the box at the top left: the title set the same way, small, in the panel's colours
    assert.deepEqual(await p.$$eval('.brand .game-title > span', s => s.map(e => e.textContent)), ['Magnate', 'of', 'the Iron Road']);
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
