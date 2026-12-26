// Text shared by the game's messages and the screen: money in a game's currency, escaping for HTML, and names as
// searched.
import { spoken } from './lang/index.js';
export { esc } from './escape.js';
export const formatMoney = (amount, currency = '$') => spoken().money(amount, currency);
export const cash = (game, amount) => formatMoney(amount, game.scenario?.currency ?? '$'); // in this game's currency
// a name as searched: lower case, without accents ("ko" finds Königsberg)
export const plain = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
