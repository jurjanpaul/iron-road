// The standalone build end to end: served over http (as a real host would), the loader fetches the disguised WebP,
// unscrambles the game and runs it. The game must boot, play and open its help exactly as the plain build does, with
// nothing of the game's code left in the page itself.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, rmSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { launch, ready } from '../browser.mjs';
import { packStandalone, ASSET } from '../../scripts/pack-standalone.mjs';

const OUT = 'dist-standalone-test';
const { jsBytes } = packStandalone({ distDir: 'dist', outDir: OUT });

// the loader page must not carry the game itself: no inline game module, and the big bundle is gone from it
const page = readFileSync(join(OUT, 'index.html'), 'utf8');
assert.doesNotMatch(page, /<script type="module">[\s\S]{1000,}/, 'no large inline module in the page');
const plain = readFileSync('dist/index.html', 'utf8').length;
assert.ok(page.length < plain / 3, `the loader page is a fraction of the plain one (${page.length} vs ${plain})`);
assert.match(page, /<div id="loading">/, 'the page shows the loading splash at once (not hidden)');
assert.match(page, /<meta name="color-scheme" content="dark">/, 'dark from the first paint (no white flash)');
// the disguised file looks like a WebP and carries roughly the game's bytes
const asset = readFileSync(join(OUT, ASSET));
assert.equal(asset.subarray(0, 4).toString('ascii'), 'RIFF');
assert.equal(asset.subarray(8, 12).toString('ascii'), 'WEBP');
assert.ok(Math.abs(asset.length - jsBytes) < 100, 'the asset is about the size of the game code');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  const rel = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  let file = join(OUT, rel);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { res.writeHead(404); return res.end('not found'); }
  const ext = file.slice(file.lastIndexOf('.'));
  res.writeHead(200, { 'content-type': TYPES[ext] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await launch();
let failed = null;
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 760 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => message.type() === 'error' && errors.push(message.text()));
  // the loader must request the disguised file (and nothing requests a stray game .js)
  const asked = [];
  page.on('request', request => asked.push(request.url().replace(base, '')));
  await page.goto(`${base}?test`); // (?test: open to the test, as in browser.mjs)
  // the game boots from the disguised file: the title screen appears
  await page.waitForSelector('.intro', { timeout: 90000 });
  assert.ok(asked.includes(ASSET), `the loader fetched ${ASSET} (asked: ${asked.join(', ')})`);
  // it plays like the plain build
  await page.evaluate(() => window.__boot({ seed: 'e2e', w: 100, h: 70, vary: 'e2e' }));
  await ready(page);
  await page.evaluate(() => document.querySelector('#speed [data-speed="0"]').click());
  assert.equal(await page.evaluate(() => window.__game.game.company ? 'running' : ''), 'running', 'a game is running');
  // the help still loads (its own file, fetched on demand)
  await page.evaluate(() => document.getElementById('help-btn').click());
  await page.waitForSelector('#help .help-page h1');
  assert.match(await page.textContent('#help .help-page h1'), /\w/, 'the help opened');
  await page.keyboard.press('Escape');
  // in Dutch from the address: from the first words on
  const said = [];
  await page.exposeFunction('__said', text => said.push(text));
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => window.__said(document.querySelector('#loading p').textContent)));
  await page.goto(`${base}?test&lang=nl`);
  await page.waitForSelector('.intro');
  assert.equal(said[0], 'Laden…'); assert.match(await page.title(), /^Magnaat/);
  assert.deepEqual(errors, [], 'no errors');
} catch (error) {
  failed = error;
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  rmSync(OUT, { recursive: true, force: true });
}
if (failed) throw failed;
console.log('ok');
