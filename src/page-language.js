// The language of the page itself: its name, what a phone's Home Screen takes from it, and its address, which is where the
// language is kept (?lang=nl; none: English), so a reload, a bookmark or a link to it is in the same one.
import { LANGUAGES, addressIn, speak, spoken, say, sayHTML } from './lang/index.js';
import { esc } from './escape.js';

export function speakOnPage(tag) {
  speak(tag);
  dressPage(tag);
}
export function dressPage(tag) {
  document.documentElement.lang = tag;
  document.title = say('page.title');
  document.querySelector('#loading p').textContent = say('bar.loading');
  document.querySelector('meta[name=apple-mobile-web-app-title]').content = say('page.short');
  document.querySelector('link[rel=manifest]').setAttribute('href', tag === 'en' ? 'site.webmanifest' : `site.${tag}.webmanifest`); // (build.mjs)
}

// The choice, by each language's own name: English · Nederlands. Links, so another can be opened in a new tab, or found by
// a search engine; followed here, they change the language in place (wireLanguages).
export const languagesHTML = () => `<nav class="languages" aria-label="${sayHTML('common.language')}">${LANGUAGES.map(({ tag, name }) =>
  `<a href="${esc(addressIn(tag, location.href))}" hreflang="${tag}" lang="${tag}"${isSpoken(tag) ? ' aria-current="true"' : ''}>${name}</a>`).join('<span aria-hidden="true">·</span>')}</nav>`;
const isSpoken = tag => tag === (LANGUAGES.some(language => language.tag === spoken().tag) ? spoken().tag : 'en');

// onChange: the language is another one now, to say everything on screen again
export function wireLanguages(root, onChange) {
  root.querySelector('.languages').addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    if (isSpoken(link.hreflang)) return;
    speakOnPage(link.hreflang);
    try { history.replaceState(history.state, '', link.href); } catch { /* (inside another page that keeps its address: the language changes all the same) */ }
    onChange();
  });
}
