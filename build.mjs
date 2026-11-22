// Bundles everything (code, styles, fonts) into one self-contained dist/index.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const res = await build({
  entryPoints: ['src/main.js'], bundle: true, format: 'esm', minify: process.env.NOMIN ? false : true, write: false,
  outdir: 'dist', target: 'es2022', loader: { '.woff2': 'dataurl', '.woff': 'empty' }, logLevel: 'warning',
});
const js = res.outputFiles.find(f => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script');
const css = res.outputFiles.find(f => f.path.endsWith('.css')).text;
const html = readFileSync('src/template.html', 'utf8')
  .replace('<style>/*CSS*/</style>', () => `<style>${css}</style>`)
  .replace('<script>/*JS*/</script>', () => `<script type="module">${js}</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
