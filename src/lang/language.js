// A language: its texts by name ('title.lead'), filled in with facts. A catalogue (en.js, nl.js) holds them, each
// - a string, with {gaps} for the facts; or
// - where grammar needs it, a function of the facts, (facts, { number, plural, and, or, upper }), that gives the text.
// Always whole sentences, never pieces to be put together by the code: every language builds its own.
import { esc } from '../escape.js';

// `fallback`: the language (English) that says what this one has no text for.
// `places`: the towns it has names of its own for.
export function createLanguage(tag, locale, catalogue, fallback = null, places = {}) {
  const numbers = new Intl.NumberFormat(locale), forms = new Intl.PluralRules(locale);
  const [and, or] = ['conjunction', 'disjunction'].map(type => new Intl.ListFormat(locale, { type }));
  const number = amount => numbers.format(amount);
  // what a text's function may use: 1.200; 1 wagon, 2 wagons; kolen, staal en vee; … of …; a capital to begin with; another
  // text of this language
  const tools = {
    number, and: list => and.format(list), or: list => or.format(list),
    plural: (count, words) => `${number(count)} ${words[forms.select(count)] ?? words.other}`,
    upper: text => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1),
    say: (name, facts = {}) => language.say(name, facts),
  };
  function find(name) {
    const text = name.split('.').reduce((at, part) => (at && Object.hasOwn(at, part) ? at[part] : undefined), catalogue);
    return typeof text === 'string' || typeof text === 'function' ? text : undefined;
  }
  function fill(name, facts) {
    const text = find(name);
    if (typeof text === 'function') return text(facts, tools);
    return text.replace(/\{(\w+)\}/g, (gap, fact) => { if (!(fact in facts)) throw new Error(`“${name}”: no ${fact} given`); return facts[fact]; });
  }
  const elsewhere = name => { if (!fallback) throw new Error(`no text “${name}”`); return fallback; };
  const escaped = fact => (Array.isArray(fact) ? fact.map(escaped) : typeof fact === 'string' ? esc(fact) : fact);
  const language = {
    tag, locale,
    // a text as plain text (for textContent, or a title= escaped by the caller)
    say: (name, facts = {}) => (find(name) === undefined ? elsewhere(name).say(name, facts) : fill(name, facts)),
    // a text as HTML: it may hold marks of its own (<b>); the facts are escaped
    html: (name, facts = {}) => (find(name) === undefined ? elsewhere(name).html(name, facts)
      : fill(name, Object.fromEntries(Object.entries(facts).map(([fact, value]) => [fact, escaped(value)])))),
    number,
    // a town, by its name on the map
    place: town => (Object.hasOwn(places, town) ? places[town] : town),
    // an amount in a game's currency: £1,000 in English; £ 1.000 in Dutch, the space one that does not break a line
    money: (amount, currency) => `${amount < 0 ? '−' : ''}${currency}${tag === 'en' ? '' : '\u00a0'}${number(Math.abs(Math.round(amount)))}`,
  };
  return language;
}
