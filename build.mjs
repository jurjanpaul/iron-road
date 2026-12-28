// Bundles the game (code, styles, fonts) into one self-contained dist/index.html; the help goes beside it, in
// dist/help (loaded only when opened: see scripts/help-bundle.mjs)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { HELP, helpChapters, helpScript } from './scripts/help-bundle.mjs';
import { BUNDLE } from './scripts/bundle-options.mjs';
import { LANGUAGES, addressIn, manifestFile } from './src/lang/index.js';
import { packagesOf, licencesHTML, ownLicenceHTML } from './scripts/licences.mjs';

// the commit it was built from (with "+changes" if there were changes not yet committed), for error reports
const git = c => { try { return execSync(c, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const commit = git('git rev-parse --short HEAD') || 'unknown', changed = git('git status --porcelain -- src') ? '+changes' : '';
const res = await build({ ...BUNDLE, minify: process.env.NOMIN ? false : true, metafile: true, define: { __BUILD__: JSON.stringify(`${commit}${changed}`) } });
const js = res.outputFiles.find(f => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script');
const css = res.outputFiles.find(f => f.path.endsWith('.css')).text;
// for search engines: the same game in each language, where it is played
const SITE = 'https://iron-road.jurjan-paul.nl/';
const alternates = [...LANGUAGES.map(({ tag }) => [tag, addressIn(tag, SITE)]), ['x-default', SITE]].map(([tag, address]) => `<link rel="alternate" hreflang="${tag}" href="${address}">`).join('\n');
const html = readFileSync('src/template.html', 'utf8')
  .replace('<!--LANGUAGES-->', () => alternates)
  .replace('<style>/*CSS*/</style>', () => `<style>${css}</style>`)
  .replace('<script>/*JS*/</script>', () => `<script type="module">${js}</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
// the icons and web app manifest, beside the page (icons/engine.svg is only their drawing)
const icons = readdirSync('icons').filter(f => f !== 'engine.svg');
for (const f of icons) cpSync(`icons/${f}`, `dist/${f}`);
// (in another language, started from a phone's Home Screen: a manifest of its own, that opens the game in it)
const manifest = JSON.parse(readFileSync('icons/site.webmanifest', 'utf8'));
for (const { tag, language: { say } } of LANGUAGES.slice(1)) {
  const own = { name: say('name.full'), short_name: say('page.short'), description: say('page.description'), lang: tag, start_url: `./?lang=${tag}` };
  writeFileSync(`dist/${manifestFile(tag)}`, JSON.stringify({ ...manifest, ...own }, null, 2) + '\n');
}
cpSync('LICENSE', 'dist/LICENSE'); // (the game's own licence, beside it)
console.log(`dist: ${icons.length} icon files`);

rmSync('dist/help', { recursive: true, force: true });
const credits = { own: ownLicenceHTML(), licences: licencesHTML(packagesOf(res.metafile)) }; // (the credits list what went in)
for (const { tag, dir, out } of HELP) {
  const chapters = helpChapters(dir, credits);
  mkdirSync(out, { recursive: true });
  writeFileSync(`${out}/content.js`, helpScript(chapters));
  cpSync(`${dir}/img`, `${out}/img`, { recursive: true });
  console.log(`${out} (${tag}): ${chapters.length} chapters, ${readdirSync(`${dir}/img`).length} pictures`);
}
