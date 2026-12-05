// Every package the game carries in its bundle has its licence shown in the Help's credits, as the licences ask:
// worked out from the bundle itself (esbuild's metafile), so a new package cannot slip in without its notice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { packagesOf, licenceOf, licencesHTML, bundledPackages } from '../scripts/licences.mjs';

test('the packages in a bundle: those with code or data in the output, once each', () => {
  const metafile = { outputs: { 'x.js': { inputs: {
    'node_modules/pixi.js/lib/a.mjs': { bytesInOutput: 10 }, 'node_modules/pixi.js/lib/b.mjs': { bytesInOutput: 3 },
    'node_modules/@fontsource/eb-garamond/files/x.woff2': { bytesInOutput: 5 }, 'node_modules/unused/index.js': { bytesInOutput: 0 },
    'src/main.js': { bytesInOutput: 100 },
  } } } };
  assert.deepEqual(packagesOf(metafile), ['@fontsource/eb-garamond', 'pixi.js']);
});

test('every package in the game has its licence text, version and home', async () => {
  const names = await bundledPackages();
  assert.ok(names.includes('pixi.js') && names.includes('@fontsource/playfair-display'), names.join());
  assert.ok(!names.includes('tiny-lru'), 'not tiny-lru (our own cache instead)');
  for (const n of names) {
    const l = licenceOf(n);
    assert.ok(l.text.length > 200, `${n}: licence text`);
    assert.match(l.text, /copyright/i, `${n}: a copyright line`);
    assert.ok(l.version && l.url, `${n}: version and home`);
  }
});

test('the built Help shows each of them with its licence', async () => {
  const help = readFileSync('dist/help/content.js', 'utf8');
  for (const n of await bundledPackages()) assert.ok(help.includes(JSON.stringify(`data-package="${n}"`).slice(1, -1)), n); // (as the help's script holds it)
  assert.ok(help.includes('SIL Open Font License'), 'the fonts\' licence');
});

test('the licences as HTML: a heading per package, its text kept as written', () => {
  const html = licencesHTML(['alea']);
  assert.match(html, /<h3[^>]*data-package="alea"/);
  assert.ok(!/<script/i.test(html));
});
