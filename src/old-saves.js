// Games saved before things had titles (titles.js; format 15 and earlier): names, dates and news were kept in English
// words. The names become titles again wherever they are the ones the game itself gives (and stay as they are where not:
// `called`), and dates a month and a year. News keeps its words: its facts were never written down.
import { english, LANGUAGES } from './lang/index.js';
import { inWords } from './titles.js';

const MONTHS = LANGUAGES[0].catalogue.months;
// 'January 1830'
function monthFrom(words) {
  const [name, year] = String(words).split(' ');
  return MONTHS.includes(name) ? { month: MONTHS.indexOf(name), year: +year } : null;
}
const FORMS = ['plain', 'depot', 'junction', 'east', 'west', 'crossing', 'siding', 'summit', 'falls'];

// a thing's name made its title: the first of `titles` that says it; none, and it is called that
function entitle(thing, titles) {
  const { name } = thing, title = titles.find(candidate => inWords(candidate, english) === name);
  delete thing.name;
  if (!title) thing.called = name;
  thing.title = title ?? titles[0];
}

// a state of format 15 (plain data) made one of format 16
export function titlesFromNames(state) {
  const { cities, industries } = state.world, towns = [...cities.map(city => city.name), null];
  const number = name => Number(name.match(/ No\. (\d+)$/)?.[1]);
  for (const industry of industries) {
    const no = number(industry.name), from = industry.place ? [industry.place] : towns;
    entitle(industry, from.flatMap(town => [{ industry: industry.type, town }, ...(no ? [{ industry: industry.type, town, no }] : [])]));
  }
  for (const station of state.stations) {
    const no = number(station.name);
    // (the towns' own names first: a town called East Something is that town)
    entitle(station, [...FORMS.flatMap(form => towns.map(town => ({ station: town, form }))), ...(no ? towns.map(town => ({ station: town, form: 'number', no })) : [])]);
    station.built = monthFrom(station.built);
  }
  for (const city of cities) { city.title = { town: city.name }; delete city.name; }
  for (const train of state.trains) {
    if (train.named || train.name !== inWords({ train: train.id + 1, engine: train.loco.name }, english)) train.called = train.name;
    delete train.name; delete train.named;
  }
  for (const item of state.news) item.date = monthFrom(item.date);
  return state;
}

// a line of the list of saved games, its map's name and its date in words: the map's id, and the month and year
// (words this version does not know, of a still older game, are left as they are; saves-ui.js shows them so)
export function metaFromWords(meta) {
  const map = Object.keys(LANGUAGES[0].catalogue.maps).find(id => english.say(`maps.${id}.name`) === meta.map) ?? meta.map;
  return { ...meta, map, date: typeof meta.date === 'string' ? monthFrom(meta.date) ?? meta.date : meta.date };
}
