// The languages the game speaks, and the one it speaks now: English, unless the page's address asks for another
// (?lang=nl: page-language.js). Another language is a catalogue beside en.js, an entry in LANGUAGES with all that sets it
// apart (see language.js), and a Help of its own (help/<its tag>); the build does the rest: its manifest, its Help, and
// telling search engines. (Company names on the European map can be in it too: names.js, rivals.js.)
import { createLanguage } from './language.js';
import en from './en.js';
import nl from './nl.js';
import placesNL from './places-nl.js';

export const english = createLanguage('en', 'en-GB', en);
const dutch = createLanguage('nl', 'nl-NL', nl, { fallback: english, places: placesNL, moneyGap: '\u00a0', compounds: true });
export const LANGUAGES = [ // (English first: the one the others are made from)
  { tag: 'en', name: 'English', catalogue: en, language: english },
  { tag: 'nl', name: 'Nederlands', catalogue: nl, language: dutch },
];

// the language an address asks for ('nl-BE' is Dutch too); none, or one the game does not speak: English
export function languageIn(search) {
  const asked = (new URLSearchParams(search).get('lang') ?? '').toLowerCase().split('-')[0];
  return LANGUAGES.some(({ tag }) => tag === asked) ? asked : 'en';
}

// What English has at the root of the site, as it always was, any other language has under its own tag: its address, the
// folder of its Help (here and in dist), and the manifest a phone's Home Screen starts it by.
const isOther = tag => LANGUAGES.slice(1).some(language => language.tag === tag);
export const helpFolder = tag => (isOther(tag) ? `help/${tag}` : 'help');
export const manifestFile = tag => (isOther(tag) ? `site.${tag}.webmanifest` : 'site.webmanifest');
export function addressIn(tag, address) {
  const url = new URL(address);
  if (isOther(tag)) url.searchParams.set('lang', tag); else url.searchParams.delete('lang');
  return url.href;
}

// A pretend language for the tests (?test&lang=xx): English with every text between ⟦ and ⟧, so that any word outside them
// on the screen is one the catalogues do not have.
const marked = catalogue => Object.fromEntries(Object.entries(catalogue).map(([name, text]) => [name,
  typeof text === 'object' ? marked(text) : typeof text === 'function' ? (...facts) => `⟦${text(...facts)}⟧` : `⟦${text}⟧`]));

let current = english;
export const pretend = () => { current = createLanguage('xx', 'en-GB', marked(en)); };
export const speak = tag => { current = LANGUAGES.find(language => language.tag === tag).language; };
export const spoken = () => current;
// a text in the language spoken now: as plain text, or as HTML (see language.js)
export const say = (name, facts) => current.say(name, facts);
export const sayHTML = (name, facts) => current.html(name, facts);
// why something cannot be done, as the game's functions answer (refused, in the catalogues)
export const refuse = (why, facts) => ({ ok: false, error: say(`refused.${why}`, facts) });
// a month and year: January 1830
export const sayDate = ({ month, year }) => current.say('date', { month, year });
