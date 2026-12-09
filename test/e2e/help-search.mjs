// Searching the help, on a phone and in a window: a field in the header; results as you type (each section with its
// chapter, title and a snippet, the words found marked) in the page's place; a result opens its section with the
// words found marked there for a moment; Back returns to the page before, the search kept; the field again shows the
// results; Enter opens the first; Escape (or emptying the field) leaves the search, a second Escape the help.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors } from '../browser.mjs';

const b = await launch();
for (const [name, opts] of [['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }], ['wide', { viewport: { width: 1280, height: 800 } }]]) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errors = collectErrors(p);
  await p.goto(PAGE);
  await startGame(p);
  await p.evaluate(() => document.getElementById('help-btn').click());
  await p.waitForSelector('#help .help-page h1');
  const field = '#help .help-head input[type="search"]';
  assert.equal(await p.getAttribute(field, 'placeholder'), 'Search the Help', `${name}: the field`);
  const inView = await p.evaluate(f => { const r = document.querySelector(f).getBoundingClientRect(); return r.width >= 120 && r.right <= innerWidth; }, field);
  assert.ok(inView, `${name}: wide enough, and in sight`);

  // results while typing
  await p.click(field);
  await p.keyboard.type('rate war', { delay: 20 });
  await p.waitForSelector('#help .search-results a');
  const results = await p.evaluate(() => [...document.querySelectorAll('#help .search-results a')].map(a => ({ href: a.getAttribute('href'), chapter: a.querySelector('.ch')?.textContent, title: a.querySelector('.t')?.textContent, marks: [...a.querySelectorAll('mark')].map(m => m.textContent.toLowerCase()) })));
  assert.equal(results[0].href, '#rivals/rate-wars', `${name}: the section about it first`);
  assert.deepEqual([results[0].chapter, results[0].title], ['Rival railroads', 'Rate wars']);
  assert.ok(results[0].marks.includes('rate') && results[0].marks.includes('war'), `${name}: the words found marked (${results[0].marks})`);
  assert.match(await p.textContent('#help .search-results .count'), /\d+ sections?/);
  assert.equal(await p.locator('#help .help-pager').count(), 0, `${name}: the results in the page's place`);
  await p.screenshot({ path: `shots/help-search-${name}.png` });

  // a result: its section, the words found marked there
  await p.click('#help .search-results a >> nth=0');
  await p.waitForSelector('#help-rivals-rate-wars');
  const opened = await p.evaluate(() => {
    const h = document.getElementById('help-rivals-rate-wars'), top = h.getBoundingClientRect().top, head = document.querySelector('#help .help-head').getBoundingClientRect().bottom;
    const marks = [...document.querySelectorAll('#help .help-page mark.found')];
    const next = h.nextElementSibling;
    return { top, head, marks: marks.length, inSection: marks.every(m => { let e = m; while (e && e.parentElement !== document.querySelector('#help .help-page')) e = e.parentElement; let s = e; while (s && s.tagName !== 'H2') s = s.previousElementSibling; return s === h; }), first: next?.querySelector('mark.found') ? true : false, field: document.querySelector('#help .help-head input').value };
  });
  assert.ok(opened.top >= opened.head - 2 && opened.top < opened.head + 80, `${name}: at its section (${JSON.stringify(opened)})`);
  assert.ok(opened.marks >= 2 && opened.inSection, `${name}: the words found marked in that section only (${JSON.stringify(opened)})`);
  assert.equal(opened.field, 'rate war', `${name}: the search kept in the field`);
  await p.waitForTimeout(4500);
  assert.equal(await p.locator('#help .help-page mark.found').count(), 0, `${name}: the marks gone after a moment`);

  // Back: the page before; the field again: the results
  await p.click('#help [data-help-back]');
  await p.waitForFunction(() => /Welcome/.test(document.querySelector('#help .help-page h1')?.textContent ?? ''));
  await p.click(field);
  await p.waitForSelector('#help .search-results a');
  // Enter opens the first; emptying the field and Escape leave the search
  await p.fill(field, 'tender');
  await p.waitForFunction(() => document.querySelector('#help .search-results a')?.getAttribute('href') === '#stock-market/tender');
  await p.press(field, 'Enter');
  await p.waitForSelector('#help-stock-market-tender');
  await p.click(field);
  await p.waitForSelector('#help .search-results a');
  await p.fill(field, '');
  await p.waitForSelector('#help .search-results', { state: 'detached' });
  assert.ok(await p.locator('#help-stock-market-tender').count(), `${name}: emptied, the page as it was`);
  await p.click(field);
  await p.keyboard.type('bonds');
  await p.waitForSelector('#help .search-results a');
  await p.keyboard.press('Escape');
  await p.waitForSelector('#help .search-results', { state: 'detached' });
  assert.equal(await p.inputValue(field), '', `${name}: Escape clears the search`);
  assert.equal(await p.locator('#help').count(), 1, `${name}: and leaves the help open`);
  await p.keyboard.press('Escape');
  await p.waitForSelector('#help', { state: 'detached' });

  // nothing found
  await p.evaluate(() => document.getElementById('help-btn').click());
  await p.waitForSelector('#help .help-page h1');
  await p.fill(field, 'xylophone');
  await p.waitForSelector('#help .search-results .count');
  assert.match(await p.textContent('#help .search-results'), /Nothing found/);
  assert.deepEqual(errors, []);
  await ctx.close();
}
await b.close();
console.log('ok');
