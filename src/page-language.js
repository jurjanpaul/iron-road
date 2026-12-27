// The language of the page itself: its name, what a phone's Home Screen takes from it, and its address, which is where the
// language is kept (?lang=nl; none: English), so a reload, a bookmark or a link to it is in the same one.
import { LANGUAGES, addressIn, speak, say, sayHTML } from './lang/index.js';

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

// The choice, by each language's own name, as radio buttons (as the maps are): which one is spoken is plain to see.
export const languagesHTML = () => `<div class="languages" role="radiogroup" aria-label="${sayHTML('common.language')}">${LANGUAGES.map(({ tag, name }) =>
  `<label data-language="${tag}" lang="${tag}"><input type="radio" name="language" value="${tag}" ${tag === onPage() ? 'checked' : ''}>${name}</label>`).join('')}</div>`;
const onPage = () => document.documentElement.lang;

// onChange: the language is another one now, to say everything on screen again (this choice too: it keeps the focus)
export function wireLanguages(root, onChange) {
  root.querySelector('.languages').addEventListener('change', event => {
    const tag = event.target.value;
    speakOnPage(tag);
    try { history.replaceState(history.state, '', addressIn(tag, location.href)); } catch { /* (inside another page that keeps its address: the language changes all the same) */ }
    onChange();
    document.querySelector('#modal .languages input:checked')?.focus();
  });
}
