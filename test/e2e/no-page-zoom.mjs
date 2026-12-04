// On a phone, pinching or double-tapping the game's furniture (panel, bar, dialogs, messages) must not zoom the page:
// the map has its own zoom. Browsers that honour it get touch-action without pinch-zoom (pan only, so lists still
// scroll); Safari on iPhone and iPad, which does not for pinches, has its gesture events cancelled.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage(), errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const seen = await p.evaluate(() => {
  const action = q => getComputedStyle(document.querySelector(q)).touchAction;
  const gesture = type => { const e = new Event(type, { cancelable: true, bubbles: true }); document.querySelector('#side').dispatchEvent(e); return e.defaultPrevented; };
  return { html: action('html'), body: action('body'), clock: action('.clock'), gesturestart: gesture('gesturestart'), gesturechange: gesture('gesturechange') };
});
assert.deepEqual(seen, { html: 'pan-x pan-y', body: 'pan-x pan-y', clock: 'auto', gesturestart: true, gesturechange: true });
assert.deepEqual(errors, []);
await b.close();
console.log('ok');
