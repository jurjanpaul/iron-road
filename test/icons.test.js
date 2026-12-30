// The game's icons, for every browser and home screen: each icon the page and its web app manifest name is in dist
// beside index.html (so it works on any static host), at the size it claims.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { LANGUAGES, addressIn } from '../src/lang/index.js';

const page = readFileSync('dist/index.html', 'utf8').slice(0, 5000);
const pngSize = file => { const bytes = readFileSync(file); return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]; };
const links = [...page.matchAll(/<link rel="([^"]+)" href="([^"]+)"[^>]*>/g)].map(match => ({ rel: match[1], href: match[2], tag: match[0] }));

test('the page names a favicon (ICO and SVG), an Apple touch icon of 180 and a manifest; all are there', () => {
  const rels = links.map(link => `${link.rel} ${link.href}`);
  for (const want of ['icon favicon.ico', 'icon favicon.svg', 'apple-touch-icon apple-touch-icon.png', 'manifest site.webmanifest']) assert.ok(rels.includes(want), want);
  for (const link of links.filter(({ rel }) => rel !== 'canonical')) assert.ok(existsSync(`dist/${link.href}`), `dist/${link.href}`);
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

test('a manifest for each other language: its own names, starting in that language; all else as the English', () => {
  const english = JSON.parse(readFileSync('dist/site.webmanifest', 'utf8'));
  for (const { tag, language } of LANGUAGES.filter(({ tag }) => tag !== 'en')) {
    const { name, short_name, description, lang, start_url, ...rest } = JSON.parse(readFileSync(`dist/site.${tag}.webmanifest`, 'utf8'));
    assert.deepEqual({ name, lang, start_url }, { name: language.say('name.full'), lang: tag, start_url: `./?lang=${tag}` });
    assert.ok(short_name !== english.short_name && short_name.length <= 12, `${tag}: a short name of its own that fits`);
    assert.notEqual(description, english.description);
    const { name: _n, short_name: _s, description: _d, lang: _l, start_url: _u, ...same } = english;
    assert.deepEqual(rest, same);
  }
});

test('search engines are told where the game is in each language', () => {
  const site = 'https://iron-road.jurjan-paul.nl/';
  const told = [...page.matchAll(/<link rel="alternate" hreflang="([\w-]+)" href="([^"]+)">/g)].map(([, tag, href]) => [tag, href]);
  assert.deepEqual(told, [...LANGUAGES.map(({ tag }) => [tag, addressIn(tag, site)]), ['x-default', site]]);
});

test('search engines are told what the site is called (or they show the domain it is under)', () => {
  const [, data] = page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) ?? [];
  assert.ok(data, 'structured data');
  assert.deepEqual(JSON.parse(data), {
    '@context': 'https://schema.org', '@type': 'WebSite',
    name: 'Magnate of the Iron Road', alternateName: ['Iron Road', ...LANGUAGES.slice(1).map(({ language }) => language.say('name.full')), 'iron-road.jurjan-paul.nl'], url: 'https://iron-road.jurjan-paul.nl/',
  });
  assert.match(page, /<meta property="og:site_name" content="Magnate of the Iron Road">/);
});

test('search engines are told the address of the game: the plain one, without a language', () => {
  assert.deepEqual(links.filter(({ rel }) => rel === 'canonical').map(({ href }) => href), ['https://iron-road.jurjan-paul.nl/']);
});

test('search engines are told that it is a game: free, for one player, in a browser, in each language', () => {
  const blocks = [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(([, data]) => JSON.parse(data));
  assert.deepEqual(blocks.map(block => block['@type']), ['WebSite', 'VideoGame'], 'beside the site, not instead of it');
  const [site, game] = blocks;
  assert.equal(game.name, site.name); assert.equal(game.url, site.url);
  assert.deepEqual(game.alternateName, LANGUAGES.slice(1).map(({ language }) => language.say('name.full')));
  assert.deepEqual(game.inLanguage, LANGUAGES.map(({ tag }) => tag));
  assert.equal(game.offers.price, 0); assert.equal(game.playMode, 'https://schema.org/SinglePlayer');
});
