// What things are called. A town, station, industry or train keeps a title that is in no language (the town it is named
// for, and how: { station: 'York', form: 'east' }), and an item of news the name of its text and its facts. Their
// `name`, `headline` and so on are said from that whenever they are asked for, in the language spoken then: East York,
// York Oost. So a saved game holds no language, and reads in any. A name given by the player is kept as typed (`called`).
import { say, spoken } from './lang/index.js';

// A title, or any other fact, in words of a language: { town }, { station, form, no }, { industry, town, no },
// { train, engine }, { called }, { money, currency }; a plain text or number is said as it is.
export function inWords(fact, language = spoken()) {
  if (fact === null || typeof fact !== 'object') return fact;
  const town = place => (place === null ? language.say('names.nowhere') : language.place(place));
  if ('called' in fact) return fact.called;
  if ('money' in fact) return language.money(fact.money, fact.currency);
  if ('station' in fact) return language.say(`names.station.${fact.form}`, { town: town(fact.station), no: fact.no });
  if ('industry' in fact) return language.say(fact.no ? 'names.industryNo' : 'names.industry', { town: town(fact.town), industry: language.say(`industries.${fact.industry}.one`), no: fact.no });
  if ('train' in fact) return language.say('names.train', { no: fact.train, engine: fact.engine });
  return town(fact.town);
}

// an engine's wheels (4-4-0); a railcar's, in words
export const wheelsOf = loco => (loco.wheels === '2-car' ? say('engine.railcar') : loco.wheels);

// what a thing is called, as a fact (for the news)
export const titleOf = thing => (thing.called != null ? { called: thing.called } : thing.title);

// ---------- things with a title ----------
const NAMED = {
  get name() { return inWords(titleOf(this)); },
  set name(name) { this.called = name; },
};
const TRAIN = Object.create(NAMED, { title: { get() { return { train: this.id + 1, engine: this.loco.name }; } } }); // (its number and its engine)
const words = item => Object.fromEntries(Object.entries(item.facts ?? {}).map(([name, fact]) => [name, inWords(fact)]));
const NEWS = {
  get headline() { return say(`news.${this.text}.headline`, words(this)); },
  get body() { return say(`news.${this.text}.body`, words(this)); },
};
const OVER = {
  get reason() { return say(`news.${this.text}.body`, words(this)); },
  get short() { return say(`news.${this.text}.short`, words(this)); },
};
const as = kind => thing => Object.setPrototypeOf(thing, kind);
// a plain object (new, or out of a saved game) made such a thing: what it has of its own (the headline of news kept
// before there were titles, say) goes before what is said
export const named = as(NAMED), trainNamed = as(TRAIN), newsItem = as(NEWS), gameOver = as(OVER);

// all of a game's, once it is loaded
export function nameAll(game) {
  for (const thing of [...game.world.cities, ...game.world.industries, ...game.stations]) named(thing);
  game.trains.forEach(trainNamed);
  game.news.forEach(newsItem);
  if (game.over) gameOver(game.over);
  return game;
}
