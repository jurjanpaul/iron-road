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
  for (const name of names) {
    const licence = licenceOf(name);
    assert.ok(licence.text.length > 200, `${name}: licence text`);
    assert.match(licence.text, /copyright/i, `${name}: a copyright line`);
    assert.ok(licence.version && licence.url, `${name}: version and home`);
  }
});

test('the built Help shows each of them with its licence', async () => {
  const help = readFileSync('dist/help/content.js', 'utf8');
  for (const name of await bundledPackages()) assert.ok(help.includes(JSON.stringify(`data-package="${name}"`).slice(1, -1)), name); // (as the help's script holds it)
  assert.ok(help.includes('SIL Open Font License'), 'the fonts\' licence');
});

test('the licences as HTML: a heading per package, its text kept as written', () => {
  const html = licencesHTML(['alea']);
  assert.match(html, /<h3[^>]*data-package="alea"/);
  assert.ok(!/<script/i.test(html));
});

test('the game\'s own licence: MIT, in the name of its maker, first under Licences and beside the page', () => {
  const own = readFileSync('LICENSE', 'utf8');
  assert.match(own, /^MIT License\s+Copyright \(c\) 2026 Jurjan-Paul Medema/);
  assert.equal(readFileSync('dist/LICENSE', 'utf8'), own, 'in the zip and on the site');
  assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).license, 'MIT');
  const help = readFileSync('dist/help/content.js', 'utf8'), at = text => help.indexOf(JSON.stringify(text).slice(1, -1));
  assert.ok(at('data-package="magnate-of-the-iron-road"') > 0, 'the game\'s own entry');
  assert.ok(at('data-package="magnate-of-the-iron-road"') < at('data-package="@fontsource/eb-garamond"'), 'before the packages');
  assert.ok(help.includes('Copyright (c) 2026 Jurjan-Paul Medema'));
});
