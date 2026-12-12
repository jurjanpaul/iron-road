// The Trains pop-up's filter: the text's letters in order (anything between them) in a train's name or in the name of
// a station on its route (case, accents and the text's spaces ignored); the station chosen must be on its route; set
// both, a train must match both.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, availableLocos } from '../src/game.js';
import { trainMatches } from '../src/train-filter.js';

// four towns on one line; trains between them
function fourTowns() {
  const world = flatWorld(60, 12);
  for (const [k, name] of ['New York', 'Zürich', "'s-Hertogenbosch", 'Den Haag'].entries()) addCity(world, { name, x: 4 + k * 12, y: 6, size: 1 });
  const game = createGame({ world });
  game.cash = 1e7;
  const towns = world.cities;
  placeStation(game, towns[0].x, towns[0].y);
  for (let k = 1; k < towns.length; k++) { layTrack(game, findBuildPath(world, towns[k - 1], towns[k])); placeStation(game, towns[k].x, towns[k].y); }
  const byTown = name => game.stations.find(station => station.name.startsWith(name)).id;
  const run = (name, ...towns) => {
    const result = buyTrain(game, availableLocos(game)[0].id, ['mail'], towns.map(byTown));
    assert.ok(result.ok, result.error);
    result.train.name = name;
    return result.train;
  };
  const coastal = run('Coastal Flyer', 'New York', 'Zürich');
  const inland = run('Inland Mail', "'s-Hertogenbosch", 'Den Haag');
  return { game, byTown, coastal, inland };
}
const matching = (game, filter) => game.trains.filter(train => trainMatches(game, train, filter)).map(train => train.name);

test('an empty filter matches every train', () => {
  const { game } = fourTowns();
  assert.deepEqual(matching(game, { text: '', station: null }), ['Coastal Flyer', 'Inland Mail']);
  assert.deepEqual(matching(game, { text: '   ', station: null }), ['Coastal Flyer', 'Inland Mail'], 'spaces alone');
});

test('the text: its letters in order in the train\'s name, anything between them (fuzzy)', () => {
  const { game } = fourTowns();
  assert.deepEqual(matching(game, { text: 'coast', station: null }), ['Coastal Flyer'], 'a word\'s start');
  assert.deepEqual(matching(game, { text: 'astal', station: null }), ['Coastal Flyer'], 'inside a word');
  assert.deepEqual(matching(game, { text: 'cfly', station: null }), ['Coastal Flyer'], 'gaps between the letters');
  assert.deepEqual(matching(game, { text: 'MAIL', station: null }), ['Inland Mail'], 'case ignored');
  assert.deepEqual(matching(game, { text: 'coastal fl', station: null }), ['Coastal Flyer'], 'more than one word');
  assert.deepEqual(matching(game, { text: 'inlandmail', station: null }), ['Inland Mail'], 'spaces in the text don\'t matter');
  assert.deepEqual(matching(game, { text: 'lc', station: null }), [], 'not out of order');
});

test('the text: its letters in order in the name of a station on the route', () => {
  const { game } = fourTowns();
  assert.deepEqual(matching(game, { text: 'york', station: null }), ['Coastal Flyer'], 'New York');
  assert.deepEqual(matching(game, { text: 'nyk', station: null }), ['Coastal Flyer'], 'New York, with gaps');
  assert.deepEqual(matching(game, { text: 'zur', station: null }), ['Coastal Flyer'], 'accents ignored: Zürich');
  assert.deepEqual(matching(game, { text: 'rich', station: null }), ['Coastal Flyer'], 'inside a word');
  assert.deepEqual(matching(game, { text: 'bosch', station: null }), ['Inland Mail'], "'s-Hertogenbosch");
  assert.deepEqual(matching(game, { text: 'haag', station: null }), ['Inland Mail']);
});

test('the text: within one name (the train\'s, or one station\'s), not spread over several', () => {
  const { game } = fourTowns();
  assert.deepEqual(matching(game, { text: 'zurichnewyork', station: null }), [], 'both on its route, but no one name has it all');
});

test('the station: on the route', () => {
  const { game, byTown } = fourTowns();
  assert.deepEqual(matching(game, { text: '', station: byTown('Zürich') }), ['Coastal Flyer']);
  assert.deepEqual(matching(game, { text: '', station: byTown('Den Haag') }), ['Inland Mail']);
});

test('the text and the station both set: a train must match both', () => {
  const { game, byTown } = fourTowns();
  assert.deepEqual(matching(game, { text: 'coast', station: byTown('New York') }), ['Coastal Flyer']);
  assert.deepEqual(matching(game, { text: 'inland', station: byTown('New York') }), []);
  assert.deepEqual(matching(game, { text: 'york', station: byTown('Den Haag') }), []);
});

test('a number: as any other text (its own number in a train\'s name, and the one in its engine\'s)', () => {
  const { game, coastal, inland } = fourTowns();
  coastal.name = 'No. 2 Locomotion No. 1'; inland.name = 'No. 12 Rocket';
  assert.deepEqual(matching(game, { text: '2', station: null }), ['No. 2 Locomotion No. 1', 'No. 12 Rocket']);
  assert.deepEqual(matching(game, { text: '1', station: null }), ['No. 2 Locomotion No. 1', 'No. 12 Rocket'], 'the engine\'s No. 1 too');
  assert.deepEqual(matching(game, { text: '12', station: null }), ['No. 12 Rocket']);
  inland.name = 'Night Mail'; // (renamed: its number gone with it)
  assert.deepEqual(matching(game, { text: '12', station: null }), []);
});
