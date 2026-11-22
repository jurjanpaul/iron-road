import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, NO_OWNER } from '../src/world.js';
import { findBuildPath, buildPath, findTrainPath, hasTrack } from '../src/track.js';
import { createGame, placeStation, layTrack, tearUp } from '../src/game.js';

const RIVAL = 1;

test('a fresh world has no owners; building marks the builder as owner', () => {
  const w = flatWorld(20, 10);
  assert.ok(w.trackOwner.every(o => o === NO_OWNER));
  buildPath(w, findBuildPath(w, { x: 2, y: 5 }, { x: 8, y: 5 }, RIVAL), RIVAL);
  for (let x = 2; x <= 8; x++) assert.equal(w.trackOwner[5 * 20 + x], RIVAL);
  assert.ok(hasTrack(w, 5, 5, RIVAL));
  assert.ok(!hasTrack(w, 5, 5, 0), 'not the player\'s track');
});

test("new track never runs onto, along or through another company's squares", () => {
  const w = flatWorld(20, 12);
  buildPath(w, findBuildPath(w, { x: 10, y: 0 }, { x: 10, y: 11 }, RIVAL), RIVAL); // a wall of rival track
  const p = findBuildPath(w, { x: 2, y: 5 }, { x: 18, y: 5 }, 0);
  assert.equal(p, null, 'the rival line cannot be crossed');
  assert.equal(findBuildPath(w, { x: 2, y: 5 }, { x: 10, y: 5 }, 0), null, 'nor joined');
});

test("trains only run on their own company's track", () => {
  const w = flatWorld(20, 10);
  buildPath(w, findBuildPath(w, { x: 2, y: 5 }, { x: 8, y: 5 }, 0), 0);
  buildPath(w, findBuildPath(w, { x: 8, y: 5 }, { x: 14, y: 5 }, 0), 0);
  assert.ok(findTrainPath(w, { x: 2, y: 5 }, { x: 14, y: 5 }, 0));
  w.trackOwner[5 * 20 + 11] = RIVAL; // a square changes hands
  assert.equal(findTrainPath(w, { x: 2, y: 5 }, { x: 14, y: 5 }, 0), null);
});

test('the player cannot build from, build stations on, or tear up rival track', () => {
  const g = createGame({ world: flatWorld(30, 12) });
  placeStation(g, 2, 5);
  buildPath(g.world, findBuildPath(g.world, { x: 20, y: 5 }, { x: 27, y: 5 }, RIVAL), RIVAL);
  assert.equal(g.stations[0].owner, 0);
  assert.equal(g.world.trackOwner[5 * 30 + 2], 0, "the player's station square is theirs");
  assert.match(layTrack(g, findBuildPath(g.world, { x: 22, y: 5 }, { x: 22, y: 1 }, RIVAL)).error, /your railway/i);
  assert.match(placeStation(g, 24, 5).error, /your track/i);
  assert.match(tearUp(g, 24, 5).error, /not yours/i);
});
