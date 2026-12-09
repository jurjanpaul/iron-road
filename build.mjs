// Bundles the game (code, styles, fonts) into one self-contained dist/index.html; the help goes beside it, in
// dist/help (loaded only when opened: see scripts/help-bundle.mjs)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { helpChapters, helpScript } from './scripts/help-bundle.mjs';
import { BUNDLE } from './scripts/bundle-options.mjs';
import { packagesOf, licencesHTML, ownLicenceHTML } from './scripts/licences.mjs';

// the commit it was built from (with "+changes" if there were changes not yet committed), for error reports
const git = c => { try { return execSync(c, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const commit = git('git rev-parse --short HEAD') || 'unknown', changed = git('git status --porcelain -- src') ? '+changes' : '';
const res = await build({ ...BUNDLE, minify: process.env.NOMIN ? false : true, metafile: true, define: { __BUILD__: JSON.stringify(`${commit}${changed}`) } });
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
cpSync('LICENSE', 'dist/LICENSE'); // (the game's own licence, beside it)
console.log(`dist: ${icons.length} icon files`);

rmSync('dist/help', { recursive: true, force: true });
mkdirSync('dist/help', { recursive: true });
const chapters = helpChapters('help/chapters', { own: ownLicenceHTML(), licences: licencesHTML(packagesOf(res.metafile)) }); // (the credits list what went in)
writeFileSync('dist/help/content.js', helpScript(chapters));
cpSync('help/img', 'dist/help/img', { recursive: true });
console.log(`dist/help: ${chapters.length} chapters, ${readdirSync('help/img').length} pictures`);
