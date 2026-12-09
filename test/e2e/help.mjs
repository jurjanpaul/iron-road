// The help: a ? on the title screen, at the top of the game and in every dialog. It opens over everything with a
// table of contents; links go between chapters and Back goes back; pictures load (they are beside the page, in
// help/); a dialog's ? opens its own chapter, and closing the help goes back to the dialog. The game waits meanwhile.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, clickPast } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await p.waitForSelector('.intro');

// 1. on the title screen: the ? flows with the text, right after the introduction
const place = await p.evaluate(() => {
  const q = document.querySelector('.intro-sheet [data-help-here]');
  return { position: getComputedStyle(q).position, after: q.closest('.intro p')?.textContent.includes('The age of steam') };
});
assert.deepEqual(place, { position: 'static', after: true }, 'the title ? sits at the end of the introduction');
await p.click('.intro-sheet [data-help-here]');
await p.waitForSelector('#help .help-page h1');
assert.match(await p.textContent('#help .help-page h1'), /Welcome to Magnate of the Iron Road/, 'the introduction');
const toc = await p.$$eval('#help .help-toc > ol > li > a', as => as.map(a => a.textContent.trim()));
assert.ok(toc.length >= 15 && toc.some(t => /Differences/.test(t)), `a table of contents: ${toc.join(' · ')}`);
// a link to another chapter, and back
await p.click('#help .help-page a[href="#trains"]');
await p.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'trains');
assert.match(await p.textContent('#help .help-page h1'), /Trains/);
assert.equal(await p.isDisabled('#help [data-help-back]'), false);
await p.click('#help [data-help-back]');
await p.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'introduction');
// its pictures load
await p.waitForFunction(() => [...document.querySelectorAll('#help .help-page img')].some(i => i.complete && i.naturalWidth > 0));
await p.screenshot({ path: 'shots/help-1-intro.png' });
// the table of contents goes to a chapter; the chapter's sections are listed under it
await p.click('#help .help-toc a[href="#differences"]');
await p.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'differences');
assert.ok(await p.$('#help .help-page a[href*="myabandonware"][target="_blank"]'), 'where to play the original, in a new tab');
await p.click('#help .help-page a[href="#known-issues"]');
await p.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'known-issues');
assert.match(await p.textContent('#help .help-page'), /Beating the rivals is too easy/, 'the known issues');
assert.doesNotMatch(await p.textContent('#help .help-page'), /crash/i, 'crashes no longer among them');
await p.click('#help [data-help-back]');
await p.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'differences');
assert.ok((await p.$$('#help .help-toc li.on ol a')).length >= 2, 'its sections in the contents');
await p.keyboard.press('Escape');
assert.equal(await p.$('#help'), null, 'Esc closes it');
assert.ok(await p.isVisible('.intro'), 'the title screen still there');

// 2. in a game: the ? at the top; the game waits while it is open
await startGame(p, { pause: false });
await closeModals(p);
await buildLine(p);
await p.evaluate(() => document.querySelector('#speed [data-speed="2"]').click());
await clickPast(p, '#help-btn');
await p.waitForSelector('#help .help-page h1');
const day = await p.evaluate(() => window.__game.game.day);
await p.waitForTimeout(1500);
assert.equal(await p.evaluate(() => window.__game.game.day), day, 'the game waits');
await p.click('#help [data-help-close]');
await p.waitForTimeout(1500);
assert.ok(await p.evaluate(() => window.__game.game.day) > day, 'and goes on when it is closed');
await p.evaluate(() => document.querySelector('#speed [data-speed="0"]').click()); // (no more news from here on: a Stop press slip would cover the dialogs below)
await closeModals(p);

// 3. a dialog's ? opens its chapter; closing the help goes back to the dialog
await clickPast(p, '#tools [data-tool="train"]');
await p.waitForSelector('.buy [data-buy]');
await p.click('#modal [data-help-here]');
await p.waitForFunction(() => document.querySelector('#help')?.dataset.chapter === 'trains');
// (the book scrolls as a whole, its bar with Back and × staying at the top: the section just under that bar)
const inView = await p.evaluate(() => { const h = document.querySelector('#help-trains-buying'), bar = document.querySelector('#help .help-head'); return h && h.getBoundingClientRect().top >= bar.getBoundingClientRect().bottom - 2 && h.getBoundingClientRect().top - bar.getBoundingClientRect().bottom < 60; });
// nothing scrolls inside the book but its contents, and only when they are taller than the window
assert.equal(await p.evaluate(() => { const e = document.querySelector('#help .help-page'); return e.scrollHeight - e.clientHeight; }), 0, 'the page does not scroll inside the book');
assert.ok(await p.evaluate(() => { const e = document.getElementById('help'); return e.scrollHeight > e.clientHeight; }), 'the book scrolls as a whole');
assert.ok(inView, 'at the section on buying a train');
await p.screenshot({ path: 'shots/help-2-buying.png' });
await p.keyboard.press('Escape');
assert.equal(await p.$('#help'), null);
assert.ok(await p.isVisible('.buy [data-buy]'), 'the dialog still open under it');
await p.click('#modal [data-close]');
// Finances: the stock market tab opens the stock market chapter
await clickPast(p, '#finance-btn');
await p.click('[data-tab="stocks"]');
await p.click('#modal [data-help-here]');
await p.waitForFunction(() => document.querySelector('#help')?.dataset.chapter === 'stock-market');
await p.click('#help [data-help-close]');
await p.click('#modal [data-close]');

// 4. on a phone: the page alone, the contents behind a button
await p.setViewportSize({ width: 390, height: 844 });
await clickPast(p, '#help-btn');
await p.waitForSelector('#help .help-page h1');
assert.equal(await p.isVisible('#help .help-toc'), false, 'contents hidden');
await p.click('#help [data-help-toc]');
assert.ok(await p.isVisible('#help .help-toc'), 'shown by the button');
await p.click('#help .help-toc a[href="#track"]');
await p.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'track');
assert.equal(await p.isVisible('#help .help-toc'), false, 'and hidden again on going to a chapter');
// opened from far down a chapter, the contents are the page itself, under the bar from their first line: nothing
// pinned at a measured distance from the top (in the app on an iPhone that put Welcome behind the bar)
await p.evaluate(() => { document.querySelector('#help').scrollTop = 1500; });
const down = await p.evaluate(() => document.querySelector('#help').scrollTop);
assert.ok(down > 500, 'far down the chapter');
await p.click('#help [data-help-toc]');
const opened = await p.evaluate(() => {
  const t = document.querySelector('#help .help-toc'), w = t.querySelector('li:first-child > a');
  return { position: getComputedStyle(t).position, chapter: getComputedStyle(document.querySelector('#help .help-page')).display,
    scroll: document.querySelector('#help').scrollTop, welcome: w.getBoundingClientRect().top, bar: document.querySelector('#help .help-head').getBoundingClientRect().bottom };
});
assert.equal(opened.position, 'static', 'the contents in the page');
assert.equal(opened.chapter, 'none', 'in place of the chapter');
assert.equal(opened.scroll, 0, 'from the top');
assert.ok(opened.welcome > opened.bar, `Welcome below the bar (${opened.welcome} > ${opened.bar})`);
await p.click('#help .help-toc > ol > li:first-child > a');
await p.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'introduction');
// and closing them with the button goes back to where you were
await p.click('#help .help-page a[href="#trains"]');
await p.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'trains');
await p.evaluate(() => { document.querySelector('#help').scrollTop = 900; });
const at = await p.evaluate(() => document.querySelector('#help').scrollTop);
await p.click('#help [data-help-toc]');
await p.click('#help [data-help-toc]');
assert.equal(await p.evaluate(() => document.querySelector('#help').scrollTop), at, 'back where you were');
await p.screenshot({ path: 'shots/help-3-phone.png' });

assert.deepEqual(errors, []);
await b.close();
console.log('help ok');
