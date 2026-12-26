// No word on any screen is missing from the catalogues (src/lang): the tour of the English (english.mjs) once more, in
// the pretend language (?lang=xx), where every text of a catalogue is between ⟦ and ⟧; a word outside them is reported.
process.env.TOUR_LANG = 'xx';
await import('./english.mjs');
