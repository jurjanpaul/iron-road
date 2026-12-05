// The licences of the packages the game carries in its bundle, for the Help's credits (licences such as MIT, ISC and
// the SIL Open Font License ask that their notice go with every copy). Which packages: read from the bundle itself.
import { build } from 'esbuild';
import { readFileSync, readdirSync } from 'node:fs';
import { BUNDLE } from './bundle-options.mjs';

// the packages with code or data in a bundle's output (esbuild's metafile), A to Z
export function packagesOf(metafile) {
  const names = new Set();
  for (const out of Object.values(metafile.outputs))
    for (const [file, { bytesInOutput }] of Object.entries(out.inputs)) {
      const m = bytesInOutput > 0 && file.match(/node_modules\/((?:@[^/]+\/)?[^/]+)\//);
      if (m) names.add(m[1]);
    }
  return [...names].sort();
}

// the packages in the game's bundle, as the build makes it
export async function bundledPackages() {
  const res = await build({ ...BUNDLE, metafile: true, minify: true, logLevel: 'silent' });
  return packagesOf(res.metafile);
}

// a package's licence: its name, version, home page and the text of its licence file
export function licenceOf(name) {
  const dir = `node_modules/${name}`, pkg = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'));
  const file = readdirSync(dir).find(f => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(f));
  const repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  const url = pkg.homepage ?? repo?.replace(/^git\+/, '').replace(/^git:\/\//, 'https://').replace(/\.git$/, '') ?? `https://www.npmjs.com/package/${name}`;
  return { name, version: pkg.version, licence: pkg.license, url, text: file ? readFileSync(`${dir}/${file}`, 'utf8').trim() : '' };
}

// the game's own licence (LICENSE), in the same form, first
export function ownLicenceHTML() {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  return `<h3 data-package="magnate-of-the-iron-road">Magnate of the Iron Road <small>${esc(pkg.license)}</small></h3>
<pre class="licence">${esc(readFileSync('LICENSE', 'utf8').trim())}</pre>`;
}

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// for the credits: per package a heading (linked to its home) and its licence, word for word
export function licencesHTML(names) {
  return names.map(licenceOf).map(l => `<h3 data-package="${esc(l.name)}"><a href="${esc(l.url)}">${esc(l.name)}</a> <small>${esc(l.version)} · ${esc(l.licence ?? '')}</small></h3>
<pre class="licence">${esc(l.text)}</pre>`).join('\n');
}
