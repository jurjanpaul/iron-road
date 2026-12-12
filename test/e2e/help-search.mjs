// Searching the help, on a phone and in a window: a field in the header; results as you type (each section with its
// chapter, title and a snippet, the words found marked) in the page's place; a result opens its section with the
// words found marked there for a moment; Back returns to the page before, the search kept; the field again shows the
// results; Enter opens the first; Escape (or emptying the field) leaves the search, a second Escape the help.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors } from '../browser.mjs';

const browser = await launch();
for (const [name, opts] of [['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }], ['wide', { viewport: { width: 1280, height: 800 } }]]) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = collectErrors(page);
  await page.goto(PAGE);
  await startGame(page);
  await page.evaluate(() => document.getElementById('help-btn').click());
  await page.waitForSelector('#help .help-page h1');
  const field = '#help .help-head input[type="search"]';
  assert.equal(await page.getAttribute(field, 'placeholder'), 'Search the Help', `${name}: the field`);
  const inView = await page.evaluate(selector => { const rect = document.querySelector(selector).getBoundingClientRect(); return rect.width >= 120 && rect.right <= innerWidth; }, field);
  assert.ok(inView, `${name}: wide enough, and in sight`);

  // results while typing
  await page.click(field);
  await page.keyboard.type('rate war', { delay: 20 });
  await page.waitForSelector('#help .search-results a');
  const results = await page.evaluate(() => [...document.querySelectorAll('#help .search-results a')].map(link => ({ href: link.getAttribute('href'), chapter: link.querySelector('.ch')?.textContent, title: link.querySelector('.t')?.textContent, marks: [...link.querySelectorAll('mark')].map(mark => mark.textContent.toLowerCase()) })));
  assert.equal(results[0].href, '#rivals/rate-wars', `${name}: the section about it first`);
  assert.deepEqual([results[0].chapter, results[0].title], ['Rival railroads', 'Rate wars']);
  assert.ok(results[0].marks.includes('rate') && results[0].marks.includes('war'), `${name}: the words found marked (${results[0].marks})`);
  assert.match(await page.textContent('#help .search-results .count'), /\d+ sections?/);
  assert.equal(await page.locator('#help .help-pager').count(), 0, `${name}: the results in the page's place`);
  await page.screenshot({ path: `shots/help-search-${name}.png` });

  // a result: its section, the words found marked there
  await page.click('#help .search-results a >> nth=0');
  await page.waitForSelector('#help-rivals-rate-wars');
  const opened = await page.evaluate(() => {
    const heading = document.getElementById('help-rivals-rate-wars'), top = heading.getBoundingClientRect().top, head = document.querySelector('#help .help-head').getBoundingClientRect().bottom;
    const marks = [...document.querySelectorAll('#help .help-page mark.found')];
    const next = heading.nextElementSibling;
    return { top, head, marks: marks.length, inSection: marks.every(mark => { let element = mark; while (element && element.parentElement !== document.querySelector('#help .help-page')) element = element.parentElement; let sibling = element; while (sibling && sibling.tagName !== 'H2') sibling = sibling.previousElementSibling; return sibling === heading; }), first: next?.querySelector('mark.found') ? true : false, field: document.querySelector('#help .help-head input').value };
  });
  assert.ok(opened.top >= opened.head - 2 && opened.top < opened.head + 80, `${name}: at its section (${JSON.stringify(opened)})`);
  assert.ok(opened.marks >= 2 && opened.inSection, `${name}: the words found marked in that section only (${JSON.stringify(opened)})`);
  assert.equal(opened.field, 'rate war', `${name}: the search kept in the field`);
  await page.waitForTimeout(4500);
  assert.equal(await page.locator('#help .help-page mark.found').count(), 0, `${name}: the marks gone after a moment`);

  // Back: the page before; the field again: the results
  await page.click('#help [data-help-back]');
  await page.waitForFunction(() => /Welcome/.test(document.querySelector('#help .help-page h1')?.textContent ?? ''));
  await page.click(field);
  await page.waitForSelector('#help .search-results a');
  // Enter opens the first; emptying the field and Escape leave the search
  await page.fill(field, 'tender');
  await page.waitForFunction(() => document.querySelector('#help .search-results a')?.getAttribute('href') === '#stock-market/tender');
  await page.press(field, 'Enter');
  await page.waitForSelector('#help-stock-market-tender');
  await page.click(field);
  await page.waitForSelector('#help .search-results a');
  await page.fill(field, '');
  await page.waitForSelector('#help .search-results', { state: 'detached' });
  assert.ok(await page.locator('#help-stock-market-tender').count(), `${name}: emptied, the page as it was`);
  await page.click(field);
  await page.keyboard.type('bonds');
  await page.waitForSelector('#help .search-results a');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#help .search-results', { state: 'detached' });
  assert.equal(await page.inputValue(field), '', `${name}: Escape clears the search`);
  assert.equal(await page.locator('#help').count(), 1, `${name}: and leaves the help open`);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#help', { state: 'detached' });

  // nothing found
  await page.evaluate(() => document.getElementById('help-btn').click());
  await page.waitForSelector('#help .help-page h1');
  await page.fill(field, 'xylophone');
  await page.waitForSelector('#help .search-results .count');
  assert.match(await page.textContent('#help .search-results'), /Nothing found/);
  assert.deepEqual(errors, []);
  await ctx.close();
}
await browser.close();
console.log('ok');
