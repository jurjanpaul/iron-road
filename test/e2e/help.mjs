// The help: a ? on the title screen, at the top of the game and in every dialog. It opens over everything with a
// table of contents; links go between chapters and Back goes back; pictures load (they are beside the page, in
// help/); a dialog's ? opens its own chapter, and closing the help goes back to the dialog. The game waits meanwhile.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, clickPast } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await page.waitForSelector('.intro');

// 1. on the title screen: the ? flows with the text, right after the introduction
const place = await page.evaluate(() => {
  const helpButton = document.querySelector('.intro-sheet [data-help-here]');
  return { position: getComputedStyle(helpButton).position, after: helpButton.closest('.intro p')?.textContent.includes('The age of steam') };
});
assert.deepEqual(place, { position: 'static', after: true }, 'the title ? sits at the end of the introduction');
await page.click('.intro-sheet [data-help-here]');
await page.waitForSelector('#help .help-page h1');
assert.match(await page.textContent('#help .help-page h1'), /Welcome to Magnate of the Iron Road/, 'the introduction');
const toc = await page.$$eval('#help .help-toc > ol > li > a', as => as.map(link => link.textContent.trim()));
assert.ok(toc.length >= 15 && toc.some(title => /Differences/.test(title)), `a table of contents: ${toc.join(' · ')}`);
// a link to another chapter, and back
await page.click('#help .help-page a[href="#trains"]');
await page.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'trains');
assert.match(await page.textContent('#help .help-page h1'), /Trains/);
assert.equal(await page.isDisabled('#help [data-help-back]'), false);
await page.click('#help [data-help-back]');
await page.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'introduction');
// its pictures load
await page.waitForFunction(() => [...document.querySelectorAll('#help .help-page img')].some(image => image.complete && image.naturalWidth > 0));
await page.screenshot({ path: 'shots/help-1-intro.png' });
// the table of contents goes to a chapter; the chapter's sections are listed under it
await page.click('#help .help-toc a[href="#differences"]');
await page.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'differences');
assert.ok(await page.$('#help .help-page a[href*="myabandonware"][target="_blank"]'), 'where to play the original, in a new tab');
await page.click('#help .help-page a[href="#known-issues"]');
await page.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'known-issues');
assert.match(await page.textContent('#help .help-page'), /Beating the rivals is too easy/, 'the known issues');
assert.doesNotMatch(await page.textContent('#help .help-page'), /crash/i, 'crashes no longer among them');
await page.click('#help [data-help-back]');
await page.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'differences');
assert.ok((await page.$$('#help .help-toc li.on ol a')).length >= 2, 'its sections in the contents');
await page.keyboard.press('Escape');
assert.equal(await page.$('#help'), null, 'Esc closes it');
assert.ok(await page.isVisible('.intro'), 'the title screen still there');

// 2. in a game: the ? at the top; the game waits while it is open
await startGame(page, { pause: false });
await closeModals(page);
await buildLine(page);
await page.evaluate(() => document.querySelector('#speed [data-speed="2"]').click());
await clickPast(page, '#help-btn');
await page.waitForSelector('#help .help-page h1');
const day = await page.evaluate(() => window.__game.game.day);
await page.waitForTimeout(1500);
assert.equal(await page.evaluate(() => window.__game.game.day), day, 'the game waits');
await page.click('#help [data-help-close]');
await page.waitForTimeout(1500);
assert.ok(await page.evaluate(() => window.__game.game.day) > day, 'and goes on when it is closed');
await page.evaluate(() => document.querySelector('#speed [data-speed="0"]').click()); // (no more news from here on: a Stop press slip would cover the dialogs below)
await closeModals(page);

// 3. a dialog's ? opens its chapter; closing the help goes back to the dialog
await clickPast(page, '#tools [data-tool="train"]');
await page.waitForSelector('.buy [data-buy]');
await page.click('#modal [data-help-here]');
await page.waitForFunction(() => document.querySelector('#help')?.dataset.chapter === 'trains');
// (the book scrolls as a whole, its bar with Back and × staying at the top: the section just under that bar)
const inView = await page.evaluate(() => { const heading = document.querySelector('#help-trains-buying'), bar = document.querySelector('#help .help-head'); return heading && heading.getBoundingClientRect().top >= bar.getBoundingClientRect().bottom - 2 && heading.getBoundingClientRect().top - bar.getBoundingClientRect().bottom < 60; });
// nothing scrolls inside the book but its contents, and only when they are taller than the window
assert.equal(await page.evaluate(() => { const helpPage = document.querySelector('#help .help-page'); return helpPage.scrollHeight - helpPage.clientHeight; }), 0, 'the page does not scroll inside the book');
assert.ok(await page.evaluate(() => { const helpRoot = document.getElementById('help'); return helpRoot.scrollHeight > helpRoot.clientHeight; }), 'the book scrolls as a whole');
assert.ok(inView, 'at the section on buying a train');
await page.screenshot({ path: 'shots/help-2-buying.png' });
await page.keyboard.press('Escape');
assert.equal(await page.$('#help'), null);
assert.ok(await page.isVisible('.buy [data-buy]'), 'the dialog still open under it');
await page.click('#modal [data-close]');
// Finances: the stock market tab opens the stock market chapter
await clickPast(page, '#finance-btn');
await page.click('[data-tab="stocks"]');
await page.click('#modal [data-help-here]');
await page.waitForFunction(() => document.querySelector('#help')?.dataset.chapter === 'stock-market');
await page.click('#help [data-help-close]');
await page.click('#modal [data-close]');

// 4. on a phone: the page alone, the contents behind a button
await page.setViewportSize({ width: 390, height: 844 });
await clickPast(page, '#help-btn');
await page.waitForSelector('#help .help-page h1');
assert.equal(await page.isVisible('#help .help-toc'), false, 'contents hidden');
await page.click('#help [data-help-toc]');
assert.ok(await page.isVisible('#help .help-toc'), 'shown by the button');
await page.click('#help .help-toc a[href="#track"]');
await page.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'track');
assert.equal(await page.isVisible('#help .help-toc'), false, 'and hidden again on going to a chapter');
// opened from far down a chapter, the contents are the page itself, under the bar from their first line: nothing
// pinned at a measured distance from the top (in the app on an iPhone that put Welcome behind the bar)
await page.evaluate(() => { document.querySelector('#help').scrollTop = 1500; });
const down = await page.evaluate(() => document.querySelector('#help').scrollTop);
assert.ok(down > 500, 'far down the chapter');
await page.click('#help [data-help-toc]');
const opened = await page.evaluate(() => {
  const toc = document.querySelector('#help .help-toc'), firstLink = toc.querySelector('li:first-child > a');
  return { position: getComputedStyle(toc).position, chapter: getComputedStyle(document.querySelector('#help .help-page')).display,
    scroll: document.querySelector('#help').scrollTop, welcome: firstLink.getBoundingClientRect().top, bar: document.querySelector('#help .help-head').getBoundingClientRect().bottom };
});
assert.equal(opened.position, 'static', 'the contents in the page');
assert.equal(opened.chapter, 'none', 'in place of the chapter');
assert.equal(opened.scroll, 0, 'from the top');
assert.ok(opened.welcome > opened.bar, `Welcome below the bar (${opened.welcome} > ${opened.bar})`);
await page.click('#help .help-toc > ol > li:first-child > a');
await page.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'introduction');
// and closing them with the button goes back to where you were
await page.click('#help .help-page a[href="#trains"]');
await page.waitForFunction(() => document.querySelector('#help').dataset.chapter === 'trains');
await page.evaluate(() => { document.querySelector('#help').scrollTop = 900; });
const at = await page.evaluate(() => document.querySelector('#help').scrollTop);
await page.click('#help [data-help-toc]');
await page.click('#help [data-help-toc]');
assert.equal(await page.evaluate(() => document.querySelector('#help').scrollTop), at, 'back where you were');
await page.screenshot({ path: 'shots/help-3-phone.png' });

assert.deepEqual(errors, []);
await browser.close();
console.log('help ok');
