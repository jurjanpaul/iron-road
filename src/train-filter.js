// Which trains the Trains pop-up shows: its filter's text matches a train whose name, or the name of a station on its
// route, has the text's letters in that order, anything between them (fuzzy: "wnch" finds Winchester); case, accents
// and the text's spaces don't matter. Its station, if chosen, is on the train's route. Both set, a train matches both.
import { routeOf } from './plans.js';

// a name as searched: lower case, without accents
export const plain = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// are the query's characters in the name, in that order? (each found after the one before)
const fuzzy = (name, query) => {
  const text = plain(name);
  let at = 0;
  for (const char of query) { at = text.indexOf(char, at) + 1; if (!at) return false; }
  return true;
};

export function trainMatches(game, train, { text = '', station = null } = {}) {
  const stops = routeOf(train);
  if (station != null && !stops.includes(station)) return false;
  const query = plain(text).replace(/\s+/g, '');
  return !query || [train.name, ...stops.map(id => game.stations[id].name)].some(name => fuzzy(name, query));
}
