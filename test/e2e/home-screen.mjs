// On an iPhone, in a page saved to the Home Screen, the game's frame reaches the status bar's height below the screen:
// there the folded panel leaves that much room below the tab and the cash. Not in a frame, or in a normal tab: no room.
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PAGE, launch, collectErrors } from '../browser.mjs';

const browser = await launch();
const dir = mkdtempSync(join(tmpdir(), 'frame-'));
const host = join(dir, 'host.html');
writeFileSync(host, `<!doctype html><meta name="viewport" content="width=device-width"><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style><iframe src="${PAGE}"></iframe>`);

async function folded({ framed, standalone }) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  if (standalone) await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }));
  const page = await ctx.newPage(), errors = collectErrors(page);
  await page.goto(framed ? 'file://' + host : PAGE);
  const frame = framed ? await (await page.waitForSelector('iframe')).contentFrame() : page.mainFrame();
  await frame.waitForSelector('.intro', { timeout: 60000 });
  await frame.tap('text=Begin');
  await frame.waitForFunction(() => window.__game?.game && document.getElementById('loading').hidden, null, { timeout: 180000 });
  // (the panel eases into place: read it once it has stopped moving, also on a busy machine)
  const read = () => frame.evaluate(() => window.innerHeight - document.querySelector('#side .ledger').getBoundingClientRect().bottom);
  let below = await read();
  for (let k = 0; k < 40; k++) { await frame.waitForTimeout(150); const now = await read(); if (Math.abs(now - below) < 0.1 && k > 3) break; below = now; }
  assert.deepEqual(errors, []);
  await ctx.close();
  return below;
}
const plain = await folded({ framed: false, standalone: false });
assert.ok(plain >= 0 && plain <= 12, `a normal tab: the tab and cash at the bottom (${plain}px below them)`);
const tab = await folded({ framed: true, standalone: false });
assert.ok(Math.abs(tab - plain) < 1, `framed in a normal tab: the same (${tab} vs ${plain})`);
const home = await folded({ framed: true, standalone: true });
assert.ok(Math.abs(home - plain - 20) < 1.5, `framed on the Home Screen: 20pt more room on a 375×667 iPhone (${home} vs ${plain})`);
await browser.close();
console.log('ok');
