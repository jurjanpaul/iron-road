// The news log: every headline so far, newest first, opened by tapping the date or from the panel.
import { misfits } from '../english/layout.js';
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, closeModals, collectErrors, aPhone } from '../browser.mjs';
const browser = await launch();
for (const [vp, mobile] of [[{ width: 1440, height: 900 }, false], [{ width: 375, height: 667 }, true]]) {
  const page = await browser.newPage(mobile ? aPhone({ ...vp, scale: 1 }) : { viewport: vp });
  const errors = collectErrors(page);
  await page.goto(PAGE);
  await startGame(page);
  // a few years of news, read already
  await page.evaluate(() => {
    const { game, advance, api } = window.__game;
    advance(game, 360 * 3);
    api.announce(game, 'The latest headline', 'Its story.', 'news');
  });
  await closeModals(page, { max: 60, wait: 40 });
  const news = await page.evaluate(() => window.__game.game.news.map(item => ({ date: item.date, headline: item.headline })));
  assert.ok(news.length > 5);

  // tapping the date opens the log
  await (mobile ? page.tap('#date') : page.click('#date'));
  await page.waitForSelector('.news-log');
  const items = page.locator('.news-log .news-item');
  assert.equal(await items.count(), news.length, 'every headline');
  assert.match(await items.first().textContent(), /The latest headline/, 'newest first');
  assert.match(await items.first().textContent(), /Its story\./);
  assert.match(await items.last().textContent(), new RegExp(news[0].headline.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'oldest last');
  assert.match(await items.last().textContent(), new RegExp(news[0].date), 'dated');
  await page.screenshot({ path: `shots/news-log-${vp.width}.png` });
  await page.click('.news-log ~ [data-close], #modal [data-close]');
  assert.equal(await page.locator('#modal:not([hidden])').count(), 0);

  // an annual report in the archive opens that year's full report, and leads back to the archive
  await (mobile ? page.tap('#date') : page.click('#date'));
  await page.waitForSelector('.news-log');
  const report = page.locator('.news-log [data-report="1831"]');
  assert.equal(await report.count(), 1, 'the report for 1831 can be opened');
  await report.click();
  await page.waitForFunction(() => /Annual Report/i.test(document.querySelector('#modal').textContent) && /1831/.test(document.querySelector('#modal').textContent) && !document.querySelector('.news-log'));
  // under your company's name, however long, whatever was typed
  assert.equal(await page.textContent('#modal .masthead > span:last-child'), await page.evaluate(() => window.__game.game.company));
  await page.screenshot({ path: `shots/news-report-${vp.width}.png` });
  const own = await page.evaluate(() => window.__game.game.company);
  for (const [k, name] of ['Koninklijke Nederlandsch-Westfaalsche Stoomspoorweg-Mij. BV', '<b>' + 'W'.repeat(56)].entries()) {
    await page.click('[data-back-news]'); await page.waitForSelector('.news-log');
    await page.evaluate(name => { window.__game.game.company = name; }, name);
    await page.click('.news-log [data-report="1831"]'); await page.waitForSelector('#modal .report');
    assert.equal(await page.textContent('#modal .masthead > span:last-child'), name);
    assert.deepEqual(await page.evaluate(misfits, '#modal .sheet'), [], `${name} fits`);
    await page.waitForTimeout(400); await page.screenshot({ path: `shots/news-report-${vp.width}-${k}.png` });
  }
  await page.evaluate(own => { window.__game.game.company = own; }, own);
  await page.click('[data-back-news]');
  await page.waitForSelector('.news-log');
  await page.click('#modal [data-close]');

  // a new engine in the archive unfolds into its advertisement, and folds away again
  await page.evaluate(() => { const game = window.__game.game, loco = game.scenario.locos[1]; game.news.push({ id: ++game.newsSeq, date: game.news.at(-1).date, headline: `Now available: the ${loco.name}`, body: 'To be had at any engine shop.', kind: 'engine', loco: loco.id }); });
  await page.waitForTimeout(600);
  await closeModals(page); // (its advertisement, as it came)
  await (mobile ? page.tap('#date') : page.click('#date'));
  await page.waitForSelector('.news-log');
  const ad = '.news-log .news-ad';
  assert.equal(await page.locator(ad).count(), 1, 'the advertisement’s line');
  assert.match(await page.textContent(`${ad} > summary`), /Now available: the .*See the advertisement/);
  assert.ok(!(await page.isVisible(`${ad} .advert`)), 'folded');
  await (mobile ? page.tap(`${ad} > summary`) : page.click(`${ad} > summary`));
  assert.ok(await page.isVisible(`${ad} .advert .ad-pic svg`), 'unfolded: the advertisement, with its picture');
  await page.screenshot({ path: `shots/news-ad-${vp.width}.png` });
  await (mobile ? page.tap(`${ad} > summary`) : page.click(`${ad} > summary`));
  assert.ok(!(await page.isVisible(`${ad} .advert`)), 'folded again');
  await page.click('#modal [data-close]');

  // and the News button under Cash, always in view
  await page.waitForTimeout(400);
  await (mobile ? page.tap('#news-btn') : page.click('#news-btn'));
  await page.waitForSelector('.news-log');
  assert.equal(await page.locator('.news-log .news-item').count(), news.length + 1, '(with the advertisement)');
  assert.deepEqual(errors, []);
  await page.close();
}
console.log('news log ok');
await browser.close();
