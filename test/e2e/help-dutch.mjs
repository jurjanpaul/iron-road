// The Help in Dutch (?lang=nl), on a computer and a phone: every chapter opens from the contents, with its pictures
// (its own, from help/nl/), nothing wider than the page and no English left in the frame around it; a dialog's ? opens
// its own chapter; and the search finds Dutch words, also at the end of a longer one.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors } from '../browser.mjs';

const browser = await launch();
for (const [name, device] of [['computer', { viewport: { width: 1280, height: 800 } }], ['phone', { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  const page = await (await browser.newContext(device)).newPage(), errors = collectErrors(page), fetched = [];
  page.on('response', response => { if (/\/help\//.test(response.url())) fetched.push(`${response.status()} ${new URL(response.url()).pathname.replace(/^.*?\/help\//, 'help/')}`); });
  await page.goto(`${PAGE}&lang=nl`);
  await page.waitForSelector('.intro');
  await page.click('.intro-sheet [data-help-here]');
  await page.waitForSelector('#help .help-page h1');
  assert.match(await page.textContent('#help .help-page h1'), /Magnaat van de IJzeren Weg/, `${name}: the introduction`);
  await page.waitForTimeout(600); // (it fades in)
  await page.screenshot({ path: `shots/help-dutch-${name}.png` });

  // every chapter
  const chapters = await page.$$eval('#help .help-toc > ol > li > a', links => links.map(link => link.getAttribute('href').slice(1)));
  assert.equal(chapters.length, 20);
  for (const chapter of chapters) {
    await page.evaluate(id => document.querySelector(`#help .help-toc a[href="#${id}"]`).click(), chapter);
    await page.waitForFunction(id => document.querySelector('#help').dataset.chapter === id, chapter);
    const found = await page.evaluate(async () => {
      const chapterPage = document.querySelector('#help .help-page'), images = [...chapterPage.querySelectorAll('img')];
      for (const image of images) image.loading = 'eager';
      await Promise.all(images.map(image => image.decode().catch(() => {})));
      const right = Math.min(innerWidth, chapterPage.getBoundingClientRect().right);
      return {
        broken: images.filter(image => !image.naturalWidth).map(image => image.src),
        // (a wide table scrolls by itself on a phone)
        wide: [...chapterPage.querySelectorAll('*:not(svg *, table *)')].filter(element => { const rect = element.getBoundingClientRect(); return rect.width && (rect.right > right + 1 || rect.left < -1); }).map(element => `${element.tagName} ${element.textContent.trim().slice(0, 30)}`),
      };
    });
    assert.deepEqual(found, { broken: [], wide: [] }, `${name}: ${chapter}`);
  }
  assert.deepEqual(fetched.filter(line => !/^(200|304) /.test(line)), [], `${name}: all there`);
  assert.ok(fetched.some(line => /help\/nl\/img\//.test(line)), `${name}: the pictures of its own`);
  assert.ok(!fetched.some(line => /help\/content\.js/.test(line)), `${name}: the English Help is not fetched`);

  // the search: a word, the end of a longer one, and one that is nowhere
  const field = '#help .help-head input[type="search"]';
  assert.equal(await page.getAttribute(field, 'placeholder'), 'Zoek in de Help');
  await page.fill(field, 'tarievenoorlog');
  await page.waitForSelector('#help .search-results a');
  assert.match(await page.textContent('#help .search-results a >> nth=0'), /[Tt]arievenoorlog/);
  await page.fill(field, 'oorlog');
  await page.waitForFunction(() => [...document.querySelectorAll('#help .search-results mark')].some(mark => /oorlog/i.test(mark.textContent)));
  await page.screenshot({ path: `shots/help-dutch-search-${name}.png` });
  await page.fill(field, 'xylofoon');
  await page.waitForFunction(() => /Niets gevonden/.test(document.querySelector('#help .search-results')?.textContent ?? ''));
  await page.click('#help [data-help-close]');

  // a dialog's ? opens its own chapter
  await startGame(page);
  await page.evaluate(() => document.getElementById('trains-btn').click());
  await page.click('#modal [data-help-here]');
  await page.waitForFunction(() => document.querySelector('#help')?.dataset.chapter === 'trains');
  assert.match(await page.textContent('#help .help-page h1'), /Treinen/);
  assert.deepEqual(errors, []);
  await page.context().close();
}
await browser.close();
console.log('help-dutch ok');
