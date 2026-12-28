// A language: its texts by name ('title.lead'), filled in with facts. A catalogue (en.js, nl.js) holds them, each
// - a string, with {gaps} for the facts; or
// - where grammar needs it, a function of the facts, (facts, { number, decimal, plural, and, or, upper, say }), that gives the text.
// Always whole sentences, never pieces to be put together by the code: every language builds its own.
import { esc } from '../escape.js';

// What sets a language apart, where it does:
// - `fallback`: the language (English) that says what this one has no text for
// - `places`: the towns it has names of its own for
// - `moneyGap`: what stands between a currency's sign and the amount (a space that does not break a line)
// - `compounds`: words are written together, so the Help's search looks inside them too (ui/help-search.js)
export function createLanguage(tag, locale, catalogue, { fallback = null, places = {}, moneyGap = '', compounds = false } = {}) {
  const numbers = new Intl.NumberFormat(locale), forms = new Intl.PluralRules(locale);
  const [and, or] = ['conjunction', 'disjunction'].map(type => new Intl.ListFormat(locale, { type }));
  const number = amount => numbers.format(amount), tenths = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const pennies = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const decimal = amount => tenths.format(amount);
  // what a text's function may use: 1.200; 1,5 (always one decimal); 1 wagon, 2 wagons; kolen, staal en vee; … of …; a capital to begin with; another
  // text of this language
  const tools = {
    number, decimal, and: list => and.format(list), or: list => or.format(list),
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
  const escaped = fact => (Array.isArray(fact) ? fact.map(escaped) : typeof fact === 'string' ? esc(fact) : typeof fact?.html === 'string' ? fact.html : fact);
  const language = {
    tag, locale, compounds,
    // a text as plain text (for textContent, or a title= escaped by the caller)
    say: (name, facts = {}) => (find(name) === undefined ? elsewhere(name).say(name, facts) : fill(name, facts)),
    // a text as HTML: it may hold marks of its own (<b>); the facts are escaped, but for one
    // that is HTML already: { html: '<a …' }
    html: (name, facts = {}) => (find(name) === undefined ? elsewhere(name).html(name, facts)
      : fill(name, Object.fromEntries(Object.entries(facts).map(([fact, value]) => [fact, escaped(value)])))),
    number, decimal,
    // a town, by its name on the map
    place: town => (Object.hasOwn(places, town) ? places[town] : town),
    // an amount in a game's currency: £1,000 in English; £ 1.000 in Dutch
    money: (amount, currency) => `${amount < 0 ? '−' : ''}${currency}${moneyGap}${number(Math.abs(Math.round(amount)))}`,
    // a share's, to the penny
    price: (amount, currency) => `${currency}${moneyGap}${pennies.format(amount)}`,
  };
  return language;
}
