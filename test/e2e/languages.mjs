// The language asked for in the address (?lang=nl): the title screen in Dutch, on a computer and a phone, with saved
// games too; an unknown language is English; and in the pretend language (?lang=xx) no word on the title screen is
// outside the marks ⟦ ⟧, so none is missing from the catalogues.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PAGE, launch, collectErrors, ready } from '../browser.mjs';
import { readScreen } from '../english/recorder.js';

const browser = await launch();
const COMPUTER = { viewport: { width: 1200, height: 900 } }, PHONE = { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
let page, errors;
async function open(lang, device = COMPUTER) {
  page = await (await browser.newContext({ ...device, locale: 'en-US', timezoneId: 'UTC' })).newPage();
  errors = collectErrors(page);
  await page.goto(`${PAGE}&lang=${lang}`);
  await page.waitForSelector('.intro');
}
const texts = () => page.evaluate(readScreen, { selector: '#modal' });

// what depends on the language: the page's own name and language, the texts, the numbers
await open('nl');
assert.equal(await page.evaluate(() => document.documentElement.lang), 'nl');
assert.match(await page.title(), /^Magnaat van de IJzeren Weg \(Magnate of the Iron Road\)$/);
const dutch = await texts();
for (const line of ['Kaart', 'Groot-Brittannië, 1828', 'Oostkust van de VS, 1830', 'Europa, 1900', 'Nederland, 1839', 'Maatschappij', 'Begin', 'Magnaat']) assert.ok(dutch.includes(line), `${line}: ${dutch.join(' | ')}`);
assert.match(dutch.join(' '), /kapitaal van £\s1\.000\.000, voor de helft geleend/);
await page.click('[data-map="nl"]');
assert.equal(await page.textContent('[data-capital]'), 'ƒ\u00a01.000.000', 'the capital in the currency of the map chosen, written the Dutch way');
await page.screenshot({ path: 'shots/languages-nl.png', fullPage: true });
// a company named with marks of its own is only ever text
await page.fill('#company', '<b>Goods & Co</b>');

// a game begins, is saved, and is offered again in Dutch; and the language stays in the address
await page.click('[data-map="gb"]'); await page.click('[data-begin]');
await ready(page);
await page.click('#game-btn'); await page.click('#modal [data-save]'); await page.waitForSelector('#modal .save-row');
await page.reload(); await page.waitForSelector('.intro .save-row');
const saved = (await page.evaluate(readScreen, { selector: '.intro .saves-title, .intro .saves-slot' })).join(' | ');
for (const line of [/Of ga verder met een opgeslagen spel/, /<b>Goods & Co<\/b>/, /Opgeslagen op \d+ \p{L}+\.? 20\d\d/u, /Verder/, /Exporteren/, /Verwijderen/, /Opgeslagen spel importeren…/]) assert.match(saved, line);
await page.click('[data-del]'); assert.equal(await page.textContent('[data-del]'), 'Echt verwijderen?');
await page.setInputFiles('.saves-io input[type=file]', { name: 'x.sav', mimeType: 'application/octet-stream', buffer: Buffer.from('nonsense') });
await page.waitForFunction(() => /show/.test(document.getElementById('toast').className));
assert.equal(await page.textContent('#toast'), 'Dat bestand kan niet worden geïmporteerd. Dit is geen opgeslagen spel van Magnaat van de IJzeren Weg');
await page.locator('.intro .saves-slot').scrollIntoViewIfNeeded();
await page.screenshot({ path: 'shots/languages-nl-saves.png' });
assert.deepEqual(errors, []);

// a game saved before saves were without language (test/saves; its line in the list as it was then): listed in Dutch, and
// loaded, its names and dates in Dutch and its news as it was printed
await open('nl');
await page.evaluate(text => {
  localStorage.setItem('ironhorse:save:old', text);
  localStorage.setItem('ironhorse:saves', JSON.stringify([{ id: 'old', map: 'Great Britain', company: 'Trial & Error Railway', savedAt: 1766000000000, date: 'January 1840', format: 15, version: '0.21.0' }]));
}, readFileSync('test/saves/gb.save', 'utf8'));
await page.reload(); await page.waitForSelector('.intro .save-row');
assert.equal(await page.textContent('.save-row .save-id span'), 'Groot-Brittannië · januari 1840');
await page.click('[data-load="old"]'); await ready(page); await page.click('#speed [data-speed="0"]');
assert.match(await page.textContent('#date'), /^januari 1840$/);
await page.click('#news-btn'); await page.waitForSelector('#modal .news-item time');
assert.match(await page.textContent('#modal .news-item time'), /^\p{Ll}+ 18\d\d$/u, 'the month in Dutch');
const names = await page.evaluate(() => { const { game } = window.__game; return [...game.world.cities, ...game.world.industries].map(thing => thing.name); });
assert.ok(names.includes('Londen') && names.some(name => /^Kolenmijn /.test(name)), names.slice(0, 9).join());
await page.screenshot({ path: 'shots/languages-nl-old-save.png' });
await page.click('#modal .close-x');
await page.evaluate(() => { const { game, scene } = window.__game, { x, y } = game.world.cities.find(city => city.name === 'Londen'); scene.centerOn(x * 32, y * 32, 1.2); window.__game.advance(game, 400); });
await page.waitForTimeout(1500); await page.screenshot({ path: 'shots/languages-nl-map.png' });
assert.deepEqual(errors, []);

// on a phone: nothing wider than the screen, no text cut off
await open('nl', PHONE);
const wide = await page.evaluate(() => [...document.querySelectorAll('#modal *:not(svg *, .map-art, .map-art *)')].filter(element => { const rect = element.getBoundingClientRect(); return rect.width && (rect.right > innerWidth + 1 || rect.left < -1); }).map(element => `${element.tagName}.${element.className}`));
assert.deepEqual(wide, [], 'all within the screen');
await page.screenshot({ path: 'shots/languages-nl-phone.png', fullPage: true });
await page.locator('[data-begin]').scrollIntoViewIfNeeded(); await page.screenshot({ path: 'shots/languages-nl-phone-2.png' });

// a language the game does not speak: English
await open('de');
assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
assert.ok((await texts()).includes('Great Britain, 1828'));

// no word outside the catalogues (but a company’s name, an engine’s, the languages’ own and the lettering in the drawing)
await open('xx');
const known = /^\[value\]|^FIRST CLASS$|^English$|^Nederlands$|^\[aria-label\] American, 4-4-0$/;
const missed = (await texts()).filter(line => !known.test(line) && /\p{L}/u.test(line.replace(/⟦[^⟧]*⟧/g, '').replace(/^\[[\w-]+\]/, '')));
assert.deepEqual(missed, [], 'words in no catalogue');
await browser.close();
console.log('languages ok');
