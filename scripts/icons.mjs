// Makes the game's icons from icons/engine.svg (the drawing, on a 64 by 64 grid) into icons/ (kept; the build copies
// them beside index.html): run after changing the drawing. The favicon (SVG, and
// ICO at 16, 32 and 48 for browsers without SVG favicons), the Apple touch icon (180, full-bleed: iOS rounds it), and
// the web app icons (192 and 512, rounded; 512 maskable, the drawing inside the safe circle).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { launch } from '../test/browser.mjs';

const INK = '#1c1a16', BRASS = '#c9a24a';
const drawing = readFileSync('icons/engine.svg', 'utf8').replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '').replace(/<!--[\s\S]*?-->/g, '');
// the drawing on a square: rounded with a brass rim (favicon, app icons) or full-bleed (touch icon, maskable),
// at a scale (the share of the square the 64-grid takes)
const icon = ({ rounded = true, scale = 1 }) => {
  const off = (64 - 64 * scale) / 2;
  const back = rounded ? `<rect x="1" y="1" width="62" height="62" rx="12" fill="${INK}" stroke="${BRASS}" stroke-width="2"/>` : `<rect width="64" height="64" fill="${INK}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${back}<g transform="translate(${off} ${off}) scale(${scale})">${drawing}</g></svg>`;
};
const FAVICON = icon({ scale: 0.86 }), FULL = icon({ rounded: false, scale: 0.8 }), MASKABLE = icon({ rounded: false, scale: 0.62 });

export async function makeIcons(out = 'icons') {
  mkdirSync(out, { recursive: true });
  writeFileSync(`${out}/favicon.svg`, FAVICON);
  const b = await launch();
  const p = await b.newPage();
  // drawn on a canvas of the size itself (a viewport cannot be made as small as 16)
  const png = async (svg, size) => Buffer.from(await p.evaluate(async ({ svg, size }) => {
    const img = new Image(); img.src = `data:image/svg+xml;base64,${btoa(svg)}`; await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, size, size);
    return c.toDataURL('image/png').split(',')[1];
  }, { svg, size }), 'base64');
  const files = {
    'apple-touch-icon.png': await png(FULL, 180),
    'icon-192.png': await png(FAVICON, 192),
    'icon-512.png': await png(FAVICON, 512),
    'icon-maskable-512.png': await png(MASKABLE, 512),
  };
  const small = await Promise.all([16, 32, 48].map(s => png(FAVICON, s)));
  // and the icon as Help shows it (the chapter on installing)
  const helpIcon = Buffer.from(await p.evaluate(async svg => {
    const img = new Image(); img.src = `data:image/svg+xml;base64,${btoa(svg)}`; await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 240; c.getContext('2d').drawImage(img, 0, 0, 240, 240);
    return c.toDataURL('image/webp', 0.9).split(',')[1];
  }, FAVICON), 'base64');
  await b.close();
  for (const [name, data] of Object.entries(files)) writeFileSync(`${out}/${name}`, data);
  writeFileSync(`${out}/favicon.ico`, ico(small, [16, 32, 48]));
  writeFileSync('help/img/app-icon.webp', helpIcon);
}

// An ICO holding PNG images (as all browsers since IE Vista-era read them).
function ico(pngs, sizes) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let at = head.length;
  pngs.forEach((data, k) => {
    const e = 6 + 16 * k, s = sizes[k];
    head.writeUInt8(s % 256, e); head.writeUInt8(s % 256, e + 1); head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(at, e + 12);
    at += data.length;
  });
  return Buffer.concat([head, ...pngs]);
}

if (import.meta.url === `file://${process.argv[1]}`) await makeIcons(process.argv[2] ?? 'icons');
