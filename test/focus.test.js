import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addIndustry, addCity, T } from '../src/world.js';
import { createGame, placeStation, buyTrain, availableLocos, upgradeStation, layTrack } from '../src/game.js';
import { findBuildPath } from '../src/track.js';
import { focusOf } from '../src/focus.js';

function setup() {
  const w = flatWorld(30, 30);
  addCity(w, { name: 'Hope', x: 4, y: 4, size: 2 });
  addIndustry(w, 'coalmine', 20, 20);
  w.terrain[25 * 30 + 25] = T.HILLS;
  const g = createGame({ world: w });
  placeStation(g, 4, 4);
  return g;
}

test('the focus names what the panel is showing, and what kind of thing it is', () => {
  const g = setup();
  assert.deepEqual(focusOf(g, { kind: 'station', id: 0 }, 'inspect'), { kind: 'Depot', name: 'Hope' });
  upgradeStation(g, 0);
  assert.deepEqual(focusOf(g, { kind: 'station', id: 0 }, 'inspect'), { kind: 'Station', name: 'Hope' });
  assert.deepEqual(focusOf(g, { kind: 'tile', x: 4, y: 4 }, 'inspect'), { kind: 'Town', name: 'Hope' });
  assert.deepEqual(focusOf(g, { kind: 'tile', x: 20, y: 20 }, 'inspect'), { kind: 'Industry', name: g.world.industries[0].name });
  assert.deepEqual(focusOf(g, { kind: 'tile', x: 25, y: 25 }, 'inspect'), { kind: 'Terrain', name: 'Hills' });
});

test('trains, tools, and nothing selected', () => {
  const g = setup();
  g.cash = 1e7;
  addCity(g.world, { name: 'Faith', x: 14, y: 4, size: 1 });
  layTrack(g, findBuildPath(g.world, { x: 4, y: 4 }, { x: 14, y: 4 }));
  placeStation(g, 14, 4);
  const { train: t } = buyTrain(g, availableLocos(g)[0].id, ['mail'], [0, 1]);
  assert.deepEqual(focusOf(g, { kind: 'train', id: t.id }, 'inspect'), { kind: 'Train', name: t.name });
  assert.deepEqual(focusOf(g, { kind: 'station', id: 0 }, 'track'), { kind: 'Tool', name: 'Lay Track' });
  assert.deepEqual(focusOf(g, null, 'depot'), { kind: 'Tool', name: 'New Station' });
  assert.deepEqual(focusOf(g, null, 'inspect'), { kind: 'Tool', name: 'Survey' });
});

import { addRival } from '../src/rivals.js';

test("a rival's station says so", () => {
  const g = setup();
  const r = addRival(g);
  placeStation(g, 15, 15, r.id);
  assert.deepEqual(focusOf(g, { kind: 'station', id: 1 }, 'inspect'), { kind: `Rival depot · ${r.name}`, name: g.stations[1].name });
});
