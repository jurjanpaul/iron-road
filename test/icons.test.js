// The game's icons, for every browser and home screen: each icon the page and its web app manifest name is in dist
// beside index.html (so it works on any static host), at the size it claims.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const page = readFileSync('dist/index.html', 'utf8').slice(0, 5000);
const pngSize = file => { const bytes = readFileSync(file); return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]; };
const links = [...page.matchAll(/<link rel="([^"]+)" href="([^"]+)"[^>]*>/g)].map(match => ({ rel: match[1], href: match[2], tag: match[0] }));

test('the page names a favicon (ICO and SVG), an Apple touch icon of 180 and a manifest; all are there', () => {
  const rels = links.map(link => `${link.rel} ${link.href}`);
  for (const want of ['icon favicon.ico', 'icon favicon.svg', 'apple-touch-icon apple-touch-icon.png', 'manifest site.webmanifest']) assert.ok(rels.includes(want), want);
  for (const link of links) assert.ok(existsSync(`dist/${link.href}`), `dist/${link.href}`);
  assert.deepEqual(pngSize('dist/apple-touch-icon.png'), [180, 180]);
  assert.match(page, /<meta name="theme-color" content="#[0-9a-f]{6}">/);
});

test('the page names a favicon larger than 48 (as search engines prefer): a PNG of 192, at the size it claims', () => {
  const large = links.find(link => link.rel === 'icon' && link.href === 'icon-192.png');
  assert.ok(large, 'a link to icon-192.png');
  assert.match(large.tag, / type="image\/png"/); assert.match(large.tag, / sizes="192x192"/);
  assert.deepEqual(pngSize('dist/icon-192.png'), [192, 192]);
});

test('the favicon ICO holds 16, 32 and 48', () => {
  const bytes = readFileSync('dist/favicon.ico');
  assert.equal(bytes.readUInt16LE(2), 1, 'an icon');
  const sizes = Array.from({ length: bytes.readUInt16LE(4) }, (_, k) => bytes.readUInt8(6 + 16 * k));
  assert.deepEqual(sizes, [16, 32, 48]);
});

test('the manifest: names, standalone, colours, and its icons at their sizes (192, 512, and a maskable 512)', () => {
  const manifest = JSON.parse(readFileSync('dist/site.webmanifest', 'utf8'));
  assert.equal(manifest.name, 'Magnate of the Iron Road');
  assert.ok(manifest.short_name && manifest.short_name.length <= 12, 'a short name that fits under a home-screen icon');
  assert.equal(manifest.display, 'standalone'); assert.equal(manifest.start_url, './');
  for (const icon of manifest.icons) {
    const [w, h] = pngSize(`dist/${icon.src}`);
    assert.equal(`${w}x${h}`, icon.sizes, icon.src);
  }
  assert.deepEqual(manifest.icons.map(icon => `${icon.sizes} ${icon.purpose}`), ['192x192 any', '512x512 any', '512x512 maskable']);
});
