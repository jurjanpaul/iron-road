// The languages the game speaks, and the one it speaks now: English, unless the page's address asks for another
// (?lang=nl: page-language.js). Another language is a catalogue beside en.js, a line here, and its own Help.
import { createLanguage } from './language.js';
import en from './en.js';
import nl from './nl.js';
import placesNL from './places-nl.js';

export const english = createLanguage('en', 'en-GB', en);
export const LANGUAGES = [
  { tag: 'en', name: 'English', catalogue: en, language: english },
  { tag: 'nl', name: 'Nederlands', catalogue: nl, language: createLanguage('nl', 'nl-NL', nl, english, placesNL) },
];

// the language an address asks for ('nl-BE' is Dutch too); none, or one the game does not speak: English
export function languageIn(search) {
  const asked = (new URLSearchParams(search).get('lang') ?? '').toLowerCase().split('-')[0];
  return LANGUAGES.some(({ tag }) => tag === asked) ? asked : 'en';
}

// the same address for another language (English: the plain one, as it always was)
export function addressIn(tag, address) {
  const url = new URL(address);
  if (tag === 'en') url.searchParams.delete('lang'); else url.searchParams.set('lang', tag);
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
