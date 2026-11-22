// Small helpers shared by the panel and its dialogs.
export const $ = (sel, root = document) => root.querySelector(sel);
export const hex = c => `#${c.toString(16).padStart(6, '0')}`;
let CURRENCY = '$';
export const setCurrency = c => { CURRENCY = c; };
export const currency = () => CURRENCY;
export const money = n => `${n < 0 ? '−' : ''}${CURRENCY}${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
// lists of stations and towns are alphabetical (routes keep their own order)
export const byName = (a, b) => a.name.localeCompare(b.name);
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
