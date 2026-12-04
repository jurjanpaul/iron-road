// The game's icons, for every browser and home screen: each icon the page and its web app manifest name is in dist
// beside index.html (so it works on any static host), at the size it claims.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const page = readFileSync('dist/index.html', 'utf8').slice(0, 5000);
const pngSize = f => { const b = readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const links = [...page.matchAll(/<link rel="([^"]+)" href="([^"]+)"[^>]*>/g)].map(m => ({ rel: m[1], href: m[2], tag: m[0] }));

test('the page names a favicon (ICO and SVG), an Apple touch icon of 180 and a manifest; all are there', () => {
  const rels = links.map(l => `${l.rel} ${l.href}`);
  for (const want of ['icon favicon.ico', 'icon favicon.svg', 'apple-touch-icon apple-touch-icon.png', 'manifest site.webmanifest']) assert.ok(rels.includes(want), want);
  for (const l of links) assert.ok(existsSync(`dist/${l.href}`), `dist/${l.href}`);
  assert.deepEqual(pngSize('dist/apple-touch-icon.png'), [180, 180]);
  assert.match(page, /<meta name="theme-color" content="#[0-9a-f]{6}">/);
});

test('the favicon ICO holds 16, 32 and 48', () => {
  const b = readFileSync('dist/favicon.ico');
  assert.equal(b.readUInt16LE(2), 1, 'an icon');
  const sizes = Array.from({ length: b.readUInt16LE(4) }, (_, k) => b.readUInt8(6 + 16 * k));
  assert.deepEqual(sizes, [16, 32, 48]);
});

test('the manifest: names, standalone, colours, and its icons at their sizes (192, 512, and a maskable 512)', () => {
  const m = JSON.parse(readFileSync('dist/site.webmanifest', 'utf8'));
  assert.equal(m.name, 'Magnate of the Iron Road');
  assert.ok(m.short_name && m.short_name.length <= 12, 'a short name that fits under a home-screen icon');
  assert.equal(m.display, 'standalone'); assert.equal(m.start_url, './');
  for (const i of m.icons) {
    const [w, h] = pngSize(`dist/${i.src}`);
    assert.equal(`${w}x${h}`, i.sizes, i.src);
  }
  assert.deepEqual(m.icons.map(i => `${i.sizes} ${i.purpose}`), ['192x192 any', '512x512 any', '512x512 maskable']);
});
