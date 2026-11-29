// A picture of all the industry paintings and wagons, to look at: shots/gallery.png
import { build } from 'esbuild';
import { writeFileSync, mkdirSync } from 'node:fs';
import { launch } from '../browser.mjs';
const out = '/tmp/gallery';
mkdirSync(out, { recursive: true });
await build({ entryPoints: ['test/visual/gallery-entry.js'], bundle: true, outfile: `${out}/entry.js`, format: 'iife', logLevel: 'error' });
writeFileSync(`${out}/index.html`, '<!doctype html><body style="margin:0;background:#e8e0cc"><script src="entry.js" defer></script></body>');
const b = await launch();
const p = await b.newPage({ viewport: { width: 1600, height: 1200 } });
p.on('pageerror', e => console.log('error', e.message));
await p.goto(`file://${out}/index.html`);
await p.waitForTimeout(500);
mkdirSync('shots', { recursive: true });
await p.locator('canvas').screenshot({ path: 'shots/gallery-industries.png' });
await p.locator('body > div').screenshot({ path: 'shots/gallery-wagons.png' });
await b.close();
