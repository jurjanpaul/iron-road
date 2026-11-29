// Text shared by the game's messages and the screen: money in a game's currency, and escaping for HTML.
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const formatMoney = (n, currency = '$') => `${n < 0 ? '−' : ''}${currency}${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
// a list in a sentence: 'a, b and c' (word: 'and' or 'or')
export const andOr = (list, word) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} ${word} ${list.at(-1)}` : list[0] ?? '');
export const cash = (g, n) => formatMoney(n, g.scenario?.currency ?? '$'); // in this game's currency
