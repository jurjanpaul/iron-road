// Builds the standalone distribution (for the self-hosted zip, NOT the artifact): index.html becomes a small loader
// that paints the game's loading splash at once, then fetches the game from a file posing as a WebP image, unscrambles
// it and runs it as a module. This gives instant first-paint feedback and keeps the game's code and strings out of a
// casual "View Source".
//
// This is OBFUSCATION, NOT SECURITY: the unscramble key and routine ship in the loader, so anyone with the browser's
// dev-tools can still recover the code. It stops casual reading, nothing more.
//
// Run after `node build.mjs`: it reads dist/ and writes dist-standalone/. The artifact keeps using dist/ unchanged.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { LANGUAGES } from '../src/lang/index.js';

export const ASSET = 'assets/locomotive-plate.webp'; // the game, posing as an image
export const HEADER_LEN = 12; // the RIFF/WEBP magic bytes before the scrambled payload
// the scramble key (a repeating XOR). Not a secret — see the note above.
export const KEY = Uint8Array.from(Buffer.from('iron-road·c9a24a·1830·magnate', 'utf8'));

// XOR each byte with the repeating key. Its own inverse, so the loader uses the same step to unscramble.
export function scramble(bytes, key = KEY) {
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ key[i % key.length];
  return out;
}

// a minimal RIFF/WEBP header, so the file reads as a WebP image at a glance (`file` calls it a WebP); the scrambled
// game follows it
function webpWrap(payload) {
  const header = Buffer.alloc(HEADER_LEN);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(payload.length + 4, 4); // the RIFF chunk size (as a real WebP would carry)
  header.write('WEBP', 8, 'ascii');
  return Buffer.concat([header, Buffer.from(payload)]);
}

// The inline game module out of a built index.html, with its escaped </script> put back (build.mjs escapes it).
export function extractModule(html) {
  const m = html.match(/<script type="module">([\s\S]*?)<\/script>\s*<\/body>/);
  if (!m) throw new Error('no inline game module found in index.html');
  return m[1].replace(/<\\\/script/gi, '</script');
}

// the loader that fetches the disguised file, unscrambles it and runs the game as a module (on failure, a word in the
// splash). Kept tiny and dependency-free; the key is inlined, and what it says in each language (the address tells which).
function loaderScript({ asset = ASSET, key = KEY } = {}) {
  const k = JSON.stringify(Array.from(key));
  const words = JSON.stringify(Object.fromEntries(LANGUAGES.map(({ tag, language: { say } }) => [tag, [say('page.starting'), say('page.failed')]])));
  return `(async()=>{const w=${words},t=w[(new URLSearchParams(location.search).get('lang')||'').toLowerCase().split('-')[0]]||w.en,` +
    "l=document.getElementById('loading'),p=l&&l.querySelector('p');if(p)p.textContent=t[0];try{" +
    `const k=${k},r=await fetch(${JSON.stringify(asset)});` +
    'if(!r.ok)throw new Error(r.status);' +
    `const b=new Uint8Array(await r.arrayBuffer()).subarray(${HEADER_LEN});` +
    'for(let i=0;i<b.length;i++)b[i]^=k[i%k.length];' +
    "const s=document.createElement('script');s.type='module';s.textContent=new TextDecoder().decode(b);document.body.appendChild(s);" +
    "}catch(e){if(l)l.hidden=false;if(p)p.textContent=t[1];console.error(e);}})();";
}

// The built index.html turned into the loader page: the inline game module replaced by the loader, and the loading
// splash shown at once with a boot message (the game takes over from there).
export function loaderHtml(html, opts = {}) {
  return html
    .replace(/<script type="module">[\s\S]*?<\/script>(\s*<\/body>)/, () => `<script>${loaderScript(opts)}</script>$1`)
    .replace('<div id="loading" hidden>', '<div id="loading">')
    .replace('<p>Surveying the land…</p>', '<p>Loading…</p>');
}

// Read dist/, write dist-standalone/: the loader page, the disguised game, everything else copied.
export function packStandalone({ distDir = 'dist', outDir = 'dist-standalone' } = {}) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  for (const f of readdirSync(distDir)) if (f !== 'index.html') cpSync(join(distDir, f), join(outDir, f), { recursive: true });

  const html = readFileSync(join(distDir, 'index.html'), 'utf8');
  const js = extractModule(html);
  const payload = scramble(Buffer.from(js, 'utf8'));
  mkdirSync(join(outDir, 'assets'), { recursive: true });
  writeFileSync(join(outDir, ASSET), webpWrap(payload));
  writeFileSync(join(outDir, 'index.html'), loaderHtml(html));
  return { outDir, asset: ASSET, jsBytes: Buffer.byteLength(js, 'utf8'), payloadBytes: payload.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = packStandalone();
  console.log(`${r.outDir}/: the game (${(r.jsBytes / 1024).toFixed(0)} KB) scrambled into ${r.asset}, behind a loader`);
}
