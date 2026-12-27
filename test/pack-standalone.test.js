// The standalone build (for the self-hosted zip, not the artifact): index.html becomes a small loader that fetches
// the game from a file posing as a WebP image, unscrambles it and runs it. Obfuscation, not security — the key ships
// in the loader. This checks the packer's parts and the whole transform of a built dist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scramble, HEADER_LEN, ASSET, extractModule, loaderHtml, packStandalone } from '../scripts/pack-standalone.mjs';

test('scramble is its own inverse (XOR with the key)', () => {
  const bytes = Buffer.from('const greeting = "hello, railways";', 'utf8');
  const once = scramble(bytes);
  assert.notDeepEqual([...once], [...bytes], 'it is changed');
  assert.deepEqual([...scramble(once)], [...bytes], 'and back again');
});

test('the inline game module is taken out, its escaped </script> restored', () => {
  const html = `<body><div id="loading" hidden><p>Surveying the land…</p></div>\n<script type="module">const s='a<\\/script>b';globalThis.__ok=1;</script>\n</body>`;
  assert.equal(extractModule(html), `const s='a</script>b';globalThis.__ok=1;`);
});

test('the loader page: the game script gone, a fetch of the disguised file, the splash showing', () => {
  const html = `<head><style>.x{}</style></head><body><div id="loading" hidden><p>Surveying the land…</p></div>\n<script type="module">GAME_CODE_HERE</script>\n</body>`;
  const out = loaderHtml(html);
  assert.doesNotMatch(out, /GAME_CODE_HERE/, 'the game code is not in the page');
  assert.doesNotMatch(out, /<script type="module">/, 'no inline game module left');
  assert.match(out, /<style>\.x\{\}<\/style>/, 'the styles stay (an instant, styled splash)');
  assert.match(out, new RegExp(`fetch\\(["']${ASSET.replace(/[/.]/g, '\\$&')}["']\\)`), 'it fetches the disguised file');
  assert.match(out, /<div id="loading">/, 'the loading splash shows at once (not hidden)');
  assert.match(out, /<p>Loading…<\/p>/, 'with a boot message');
});

// (run as the page would run it, with a page as small as it needs)
test('the loader speaks the language of the address, also when the game cannot be fetched', async () => {
  const [, script] = loaderHtml('<div id="loading" hidden><p>Surveying the land…</p></div>\n<script type="module">GAME</script>\n</body>').match(/<script>([\s\S]*)<\/script>/);
  for (const [search, loading, failed] of [['', /^Loading…$/, /^Could not load the game/], ['?lang=nl', /^Laden…$/, /^Het spel kon niet worden geladen/], ['?test&lang=NL-be', /^Laden…$/, /^Het spel/], ['?lang=de', /^Loading…$/, /^Could not/]]) {
    const words = { textContent: 'Loading…' }, said = [];
    const page = { getElementById: () => ({ querySelector: () => words }) };
    await new Function('document', 'location', 'fetch', 'console', `return ${script.replace(/;$/, '')}`)(page, { search }, async () => { said.push(words.textContent); throw new Error('offline'); }, { error() {} });
    assert.match(said[0], loading, search); assert.match(words.textContent, failed, search);
  }
});

test('packStandalone: a loader page, the disguised WebP, the rest copied', () => {
  const dist = mkdtempSync(join(tmpdir(), 'dist-'));
  const out = mkdtempSync(join(tmpdir(), 'out-'));
  try {
    const js = `const s='x<\\/script>y';globalThis.__game=1;`;
    const html = `<!DOCTYPE html><head><style>body{}</style></head><body>` +
      `<div id="loading" hidden><div class="spinner"></div><p>Surveying the land…</p></div>\n` +
      `<script type="module">${js}</script>\n</body></html>`;
    writeFileSync(join(dist, 'index.html'), html);
    mkdirSync(join(dist, 'help'), { recursive: true });
    writeFileSync(join(dist, 'help', 'content.js'), 'window.__help = 1;');
    writeFileSync(join(dist, 'favicon.ico'), 'icon');

    const result = packStandalone({ distDir: dist, outDir: out });

    // the disguised asset: a WebP header, then the scrambled game
    const asset = readFileSync(join(out, ASSET));
    assert.equal(asset.subarray(0, 4).toString('ascii'), 'RIFF', 'poses as a RIFF/WebP file');
    assert.equal(asset.subarray(8, 12).toString('ascii'), 'WEBP');
    const body = Uint8Array.from(asset.subarray(HEADER_LEN));
    assert.equal(Buffer.from(scramble(body)).toString('utf8'), `const s='x</script>y';globalThis.__game=1;`, 'unscrambles to the original game code');

    // the loader page, and the rest copied unchanged
    const page = readFileSync(join(out, 'index.html'), 'utf8');
    assert.doesNotMatch(page, /__game=1/, 'the game code is not in the page');
    assert.match(page, /<style>body\{\}<\/style>/, 'the styles stay');
    assert.equal(readFileSync(join(out, 'help', 'content.js'), 'utf8'), 'window.__help = 1;', 'help copied');
    assert.equal(readFileSync(join(out, 'favicon.ico'), 'utf8'), 'icon', 'icons copied');
    assert.ok(result.payloadBytes > 0 && result.jsBytes > 0);
  } finally {
    rmSync(dist, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});
