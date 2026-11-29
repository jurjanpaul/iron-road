// The help's pictures of every wagon (help/img/wagon-<cargo>.webp) and every industry's square
// (help/img/works-<industry>.webp), drawn by the game's own art. Run again when the art changes:
// node scripts/cargo-pictures.mjs
import { build } from 'esbuild';
import { writeFileSync, mkdirSync } from 'node:fs';
import { launch } from '../test/browser.mjs';
const out = '/tmp/cargo-pictures';
mkdirSync(out, { recursive: true });
await build({ entryPoints: ['scripts/cargo-pictures-entry.js'], bundle: true, outfile: `${out}/entry.js`, format: 'iife', logLevel: 'error' });
writeFileSync(`${out}/index.html`, '<!doctype html><body style="margin:0;background:#efe7d2"><script src="entry.js" defer></script></body>');
const b = await launch();
const p = await b.newPage({ viewport: { width: 1400, height: 1400 }, deviceScaleFactor: 2 });
p.on('pageerror', e => console.log('error', e.message));
await p.goto(`file://${out}/index.html`);
await p.waitForTimeout(400);
const ids = await p.$$eval('body > [id]', es => es.map(e => e.id));
for (const id of ids) {
  const png = await p.locator(`#${id}`).screenshot();
  const webp = await p.evaluate(async b64 => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'), k = Math.min(1, 160 / img.width);
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/webp', 0.85).split(',')[1];
  }, png.toString('base64'));
  writeFileSync(`help/img/${id}.webp`, Buffer.from(webp, 'base64'));
}
console.log(`${ids.length} pictures`);
await b.close();
