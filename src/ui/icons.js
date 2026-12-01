// Line icons for the panel's buttons, drawn on a 24-unit grid in the colour of the text.

// a steam engine from the side, facing right: cab (window, roof), boiler with dome and chimney, cowcatcher,
// two driving wheels and a small front wheel
const ENGINE = '<path d="M2.5 15V5.8h6V15M1.5 5.8h8M4.4 8h2.2v2.4H4.4zM8.5 9.6h9.8a1.6 1.6 0 0 1 1.6 1.6V15M11.2 9.6a1.7 1.7 0 0 1 3.4 0M16.2 9.6 15.8 5.4h3l-.4 4.2M1.5 15h19.6l1.6 3.6"/><circle cx="6" cy="18.2" r="2.4"/><circle cx="11.6" cy="18.2" r="2.4"/><circle cx="17.4" cy="18.9" r="1.7"/>';
// the same, simpler (no window or dome), for small sizes
const ENGINE_SMALL = '<path d="M2.5 15V5.8h6V15M1.5 5.8h8M8.5 9.6h9.8a1.6 1.6 0 0 1 1.6 1.6V15M16.2 9.6 15.8 5.4h3l-.4 4.2M1.5 15h19.6l1.6 3.6"/><circle cx="6" cy="18.2" r="2.4"/><circle cx="11.6" cy="18.2" r="2.4"/><circle cx="17.4" cy="18.9" r="1.7"/>';
// the engine's outline, filled: what it hides of an engine standing behind it
const OUTLINE = '<path d="M1.5 5.8h8V9.6h8.8a1.6 1.6 0 0 1 1.6 1.6V15h1.2l1.6 3.6-2.6 1.2-2.8.6-3.2-.6-3.8 1.8-3.2-1.8-2.2 1.8-3.4-1.8V15h.5V5.8zM15.8 5.4h3l-.4 4.2h-2.2z" fill="#000" stroke="#000" stroke-width="3.2" stroke-linejoin="round"/>';

const svg = (viewBox, body) => `<svg viewBox="${viewBox}" aria-hidden="true">${body}</svg>`;
const FRONT = 'translate(7 3.6) scale(.92)', BEHIND = 'translate(.6 -.2) scale(.92)';

export const ICONS = {
  // Buy Train: one engine
  engine: svg('0 0 24 24', ENGINE),
  // Trains: your engines, one behind the other (wider than the others)
  trains: svg('0 0 30 24', '<defs><mask id="trains-icon-mask" maskUnits="userSpaceOnUse" x="-5" y="-5" width="40" height="34">'
    + `<rect x="-5" y="-5" width="40" height="34" fill="#fff"/><g transform="${FRONT}">${OUTLINE}</g></mask></defs>`
    + `<g mask="url(#trains-icon-mask)"><g transform="${BEHIND}">${ENGINE_SMALL}</g></g><g transform="${FRONT}">${ENGINE_SMALL}</g>`),
  // Finances: an open ledger
  ledger: svg('0 0 24 24', '<path d="M3 5.5c3-1.2 6-1 9 .8 3-1.8 6-2 9-.8v13c-3-1.2-6-1-9 .8-3-1.8-6-2-9-.8zM12 6.3v13.3M6 9.5h3.5M6 12.5h3.5M14.5 9.5H18M14.5 12.5H18"/>'),
  // News: a folded newspaper
  news: svg('0 0 24 24', '<path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 8.5h7M7 11.5h7M7 14.5h4"/>'),
};
