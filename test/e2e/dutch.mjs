// The Dutch, often longer than the English, fits: the tour of the English (english.mjs) in Dutch, every screen as it is
// and as on a small phone, and every text in its place (test/english/layout.js). What it read: shots/english.nl.txt;
// with TOUR_SHOTS=<folder>, a picture of each screen too.
process.env.TOUR_LANG = 'nl';
await import('./english.mjs');
