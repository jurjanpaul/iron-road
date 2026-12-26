// Text shared by the game's messages and the screen: money in a game's currency, escaping for HTML, and names as
// searched.
import { english } from './lang/index.js';
export { esc } from './escape.js';
export const formatMoney = (amount, currency = '$') => english.money(amount, currency);
// a list in a sentence: 'a, b and c' (word: 'and' or 'or')
export const andOr = (list, word) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} ${word} ${list.at(-1)}` : list[0] ?? '');
export const cash = (game, amount) => formatMoney(amount, game.scenario?.currency ?? '$'); // in this game's currency
// a name as searched: lower case, without accents ("ko" finds Königsberg)
export const plain = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
