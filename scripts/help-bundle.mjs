// The help, from its sources (help/chapters/NN-id.html, help/img/*.webp) to what the page loads beside it:
// dist/help/content.js (a script, so it loads from disk too; it sets window.__ironHorseHelp) and the pictures.
// A chapter is an HTML fragment: an <h1> (its title), sections with <h2 id="…">, links to other chapters as
// href="#chapter" or "#chapter/section", pictures as src="img/name.webp". Section ids are prefixed with the
// chapter's on the page (id="help-chapter-section"), so they can't clash with the game's.
import { readdirSync, readFileSync, existsSync } from 'node:fs';

// a WebP picture's width and height (so the page keeps room for it while it loads)
function webpSize(file) {
  const d = readFileSync(file), kind = d.toString('latin1', 12, 16);
  if (kind === 'VP8 ') return [d.readUInt16LE(26) & 0x3fff, d.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') { const v = d.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  return [d.readUIntLE(24, 3) + 1, d.readUIntLE(27, 3) + 1];
}

// (own, licences: what the credits' <!-- own licence --> and <!-- licences --> stand for: see scripts/licences.mjs)
export function helpChapters(dir = 'help/chapters', { own = '', licences = '' } = {}) {
  return readdirSync(dir).filter(f => /^\d\d-[a-z-]+\.html$/.test(f)).sort().map(f => {
    const id = f.slice(3, -5), html = readFileSync(`${dir}/${f}`, 'utf8').replace('<!-- own licence -->', () => own).replace('<!-- licences -->', () => licences);
    const title = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]+>/g, '').trim();
    const sections = [...html.matchAll(/<h2 id="([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/h2>/g)].map(m => ({ id: m[1], title: m[2].replace(/<[^>]+>/g, '').trim() }));
    const page = html.replace(/<h2 id="([a-z0-9-]+)"/g, (m, s) => `<h2 id="help-${id}-${s}"`)
      .replace(/<img src="img\/([^"]+)"/g, (m, f) => {
        const file = `${dir}/../img/${f}`;
        if (!existsSync(file)) return m;
        const [w, h] = webpSize(file);
        return `<img src="img/${f}" width="${w}" height="${h}"`;
      });
    return { id, title, sections, html: page };
  });
}

export const helpScript = chapters => `window.__ironHorseHelp = ${JSON.stringify({ chapters }).replace(/<\/script/gi, '<\\/script')};\n`;
