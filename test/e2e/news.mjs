// The news log: every headline so far, newest first, opened by tapping the date or from the panel.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, closeModals, collectErrors } from '../browser.mjs';
const b = await launch();
for (const [vp, mobile] of [[{ width: 1440, height: 900 }, false], [{ width: 375, height: 667 }, true]]) {
  const p = await b.newPage({ viewport: vp, isMobile: mobile, hasTouch: mobile });
  const errors = collectErrors(p);
  await p.goto(PAGE);
  await startGame(p);
  // a few years of news, read already
  await p.evaluate(() => {
    const { game, advance, api } = window.__game;
    advance(game, 360 * 3);
    api.announce(game, 'The latest headline', 'Its story.', 'news');
  });
  await closeModals(p, { max: 60, wait: 40 });
  const news = await p.evaluate(() => window.__game.game.news.map(n => ({ date: n.date, headline: n.headline })));
  assert.ok(news.length > 5);

  // tapping the date opens the log
  await (mobile ? p.tap('#date') : p.click('#date'));
  await p.waitForSelector('.news-log');
  const items = p.locator('.news-log .news-item');
  assert.equal(await items.count(), news.length, 'every headline');
  assert.match(await items.first().textContent(), /The latest headline/, 'newest first');
  assert.match(await items.first().textContent(), /Its story\./);
  assert.match(await items.last().textContent(), new RegExp(news[0].headline.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'oldest last');
  assert.match(await items.last().textContent(), new RegExp(news[0].date), 'dated');
  await p.screenshot({ path: `shots/news-log-${vp.width}.png` });
  await p.click('.news-log ~ [data-close], #modal [data-close]');
  assert.equal(await p.locator('#modal:not([hidden])').count(), 0);

  // an annual report in the archive opens that year's full report, and leads back to the archive
  await (mobile ? p.tap('#date') : p.click('#date'));
  await p.waitForSelector('.news-log');
  const report = p.locator('.news-log [data-report="1831"]');
  assert.equal(await report.count(), 1, 'the report for 1831 can be opened');
  await report.click();
  await p.waitForFunction(() => /Annual Report/i.test(document.querySelector('#modal').textContent) && /1831/.test(document.querySelector('#modal').textContent) && !document.querySelector('.news-log'));
  await p.screenshot({ path: `shots/news-report-${vp.width}.png` });
  await p.click('[data-back-news]');
  await p.waitForSelector('.news-log');
  await p.click('#modal [data-close]');

  // and the button at the bottom of the panel
  if (mobile) await p.tap('#drawer-toggle');
  await p.locator('#news-btn').scrollIntoViewIfNeeded();
  await p.waitForTimeout(400);
  await (mobile ? p.tap('#news-btn') : p.click('#news-btn'));
  await p.waitForSelector('.news-log');
  assert.equal(await p.locator('.news-log .news-item').count(), news.length);
  assert.deepEqual(errors, []);
  await p.close();
}
console.log('news log ok');
await b.close();
