// Which trains the Trains pop-up shows: its filter's text matches the start of any word in a train's name or in the
// name of a station on its route (case and accents ignored); its station, if chosen, is on the train's route. Both
// set, a train matches both.
import { routeOf } from './plans.js';

// a name as searched: lower case, without accents
export const plain = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// does the query start a word of the name? (a word starts the name, or follows anything but a letter or digit)
const startsAWord = (name, query) => {
  const text = plain(name);
  for (let at = text.indexOf(query); at >= 0; at = text.indexOf(query, at + 1)) if (at === 0 || !/[\p{L}\p{N}]/u.test(text[at - 1])) return true;
  return false;
};

export function trainMatches(game, train, { text = '', station = null } = {}) {
  const stops = routeOf(train);
  if (station != null && !stops.includes(station)) return false;
  const query = plain(text.trim());
  return !query || [train.name, ...stops.map(id => game.stations[id].name)].some(name => startsAWord(name, query));
}
