import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addIndustry, addCity, T } from '../src/world.js';
import { createGame, placeStation, buyTrain, availableLocos, upgradeStation, layTrack } from '../src/game.js';
import { findBuildPath } from '../src/track.js';
import { focusOf } from '../src/focus.js';

function setup() {
  const world = flatWorld(30, 30);
  addCity(world, { name: 'Hope', x: 4, y: 4, size: 2 });
  addIndustry(world, 'coalmine', 20, 20);
  world.terrain[25 * 30 + 25] = T.HILLS;
  const game = createGame({ world });
  placeStation(game, 4, 4);
  return game;
}

test('the focus names what the panel is showing, and what kind of thing it is', () => {
  const game = setup();
  assert.deepEqual(focusOf(game, { kind: 'station', id: 0 }, 'inspect'), { kind: 'Depot', name: 'Hope' });
  upgradeStation(game, 0);
  assert.deepEqual(focusOf(game, { kind: 'station', id: 0 }, 'inspect'), { kind: 'Station', name: 'Hope' });
  assert.deepEqual(focusOf(game, { kind: 'tile', x: 4, y: 4 }, 'inspect'), { kind: 'Town', name: 'Hope' });
  assert.deepEqual(focusOf(game, { kind: 'tile', x: 20, y: 20 }, 'inspect'), { kind: 'Industry', name: game.world.industries[0].name });
  assert.deepEqual(focusOf(game, { kind: 'tile', x: 25, y: 25 }, 'inspect'), { kind: 'Terrain', name: 'Hills' });
});

test('trains, tools, and nothing selected', () => {
  const game = setup();
  game.cash = 1e7;
  addCity(game.world, { name: 'Faith', x: 14, y: 4, size: 1 });
  layTrack(game, findBuildPath(game.world, { x: 4, y: 4 }, { x: 14, y: 4 }));
  placeStation(game, 14, 4);
  const { train } = buyTrain(game, availableLocos(game)[0].id, ['mail'], [0, 1]);
  assert.deepEqual(focusOf(game, { kind: 'train', id: train.id }, 'inspect'), { kind: 'Train', name: train.name });
  assert.deepEqual(focusOf(game, { kind: 'train', id: 99 }, 'inspect'), { kind: 'Tool', name: 'Survey' }, 'a train that is gone');
  assert.deepEqual(focusOf(game, { kind: 'station', id: 0 }, 'track'), { kind: 'Tool', name: 'Lay Track' });
  assert.deepEqual(focusOf(game, null, 'depot'), { kind: 'Tool', name: 'New Station' });
  assert.deepEqual(focusOf(game, null, 'inspect'), { kind: 'Tool', name: 'Survey' });
});

import { addRival } from '../src/rivals.js';

test("a rival's station says so", () => {
  const game = setup();
  const rival = addRival(game);
  placeStation(game, 15, 15, rival.id);
  assert.deepEqual(focusOf(game, { kind: 'station', id: 1 }, 'inspect'), { kind: `Rival depot · ${rival.name}`, name: game.stations[1].name });
});
