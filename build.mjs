// Bundles the game (code, styles, fonts) into one self-contained dist/index.html; the help goes beside it, in
// dist/help (loaded only when opened: see scripts/help-bundle.mjs)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, readdirSync } from 'node:fs';
import { helpChapters, helpScript } from './scripts/help-bundle.mjs';

const res = await build({
  entryPoints: ['src/main.js'], bundle: true, format: 'esm', minify: process.env.NOMIN ? false : true, write: false,
  outdir: 'dist', target: 'es2022', loader: { '.woff2': 'dataurl', '.woff': 'empty' }, logLevel: 'warning',
  alias: { 'tiny-lru': './src/lru.js' }, // (PixiJS's text-measurement cache: our own, see src/lru.js)
});
const js = res.outputFiles.find(f => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script');
const css = res.outputFiles.find(f => f.path.endsWith('.css')).text;
const html = readFileSync('src/template.html', 'utf8')
  .replace('<style>/*CSS*/</style>', () => `<style>${css}</style>`)
  .replace('<script>/*JS*/</script>', () => `<script type="module">${js}</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
// the icons and web app manifest, beside the page (icons/engine.svg is only their drawing)
const icons = readdirSync('icons').filter(f => f !== 'engine.svg');
for (const f of icons) cpSync(`icons/${f}`, `dist/${f}`);
console.log(`dist: ${icons.length} icon files`);

rmSync('dist/help', { recursive: true, force: true });
mkdirSync('dist/help', { recursive: true });
const chapters = helpChapters();
writeFileSync('dist/help/content.js', helpScript(chapters));
cpSync('help/img', 'dist/help/img', { recursive: true });
console.log(`dist/help: ${chapters.length} chapters, ${readdirSync('help/img').length} pictures`);
