// A picture of every engine as drawn on the map, beside its picture from the dialogs: shots/engines.png
import { build } from 'esbuild';
import { writeFileSync, mkdirSync } from 'node:fs';
import { launch } from '../browser.mjs';
const out = '/tmp/engines';
mkdirSync(out, { recursive: true });
await build({ entryPoints: ['test/visual/engines-entry.js'], bundle: true, outfile: `${out}/entry.js`, format: 'iife', logLevel: 'error' });
writeFileSync(`${out}/index.html`, '<!doctype html><body style="margin:0;background:#e8e0cc"><script src="entry.js" defer></script></body>');
const b = await launch();
const p = await b.newPage({ viewport: { width: 1000, height: 1200 } });
p.on('pageerror', e => console.log('error', e.message));
await p.goto(`file://${out}/index.html`);
await p.waitForFunction(() => window.done, null, { timeout: 30000 });
await p.waitForTimeout(300);
mkdirSync('shots', { recursive: true });
await p.screenshot({ path: 'shots/engines.png', fullPage: true });
await b.close();
