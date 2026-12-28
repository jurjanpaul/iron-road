// The robot players that weigh the game's numbers (scripts/balance) still know how to play it: a game is played to the
// end without a mistake, lines are built, trains earn, and the books are kept year by year.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { play, POLICIES } from '../scripts/balance/robots.mjs';

test('a beginner robot plays five years of Great Britain: builds lines, runs trains, is paid', () => {
  const { yearly, over, stats } = play({ map: 'gb', vary: 1, years: 5, policy: 'beginner' });
  assert.equal(over, null);
  assert.equal(yearly.length, 5);
  assert.ok(stats.built >= 2, `${stats.built} lines`);
  assert.ok(yearly.at(-1).trains >= 2 && yearly.at(-1).stations >= 3);
  assert.ok(yearly.at(-1).revenue > 20000, `revenue ${yearly.at(-1).revenue}`);
  assert.ok(stats.firstRevenueDay <= 180, 'paid within half a year');
});

test('every kind of robot gets a railroad going on the Dutch map', () => {
  for (const policy of Object.keys(POLICIES)) {
    const { yearly } = play({ map: 'nl', vary: 2, years: 1, policy });
    assert.ok(yearly.at(-1).stations >= 2 && yearly.at(-1).trains >= 1, policy);
  }
});

test('a robot with a change to its ways: one that builds a single line and stops', () => {
  const { yearly } = play({ map: 'us', vary: 1, years: 3, policy: 'average+maxLines=1+priority=false' });
  assert.equal(yearly.at(-1).stations, 2);
});
