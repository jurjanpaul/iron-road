// After rate wars, the losers' track is cleaned up properly: in games of rivals only (who never leave a
// line unfinished), no railroad keeps a dead-end stub or track cut off from all of its stations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advance } from '../src/game.js';
import { DIRS } from '../src/dirs.js';
import { NO_OWNER } from '../src/world.js';

function garbage(g) {
  const w = g.world, out = [];
  const links = i => [...Array(8).keys()].filter(d => w.track[i] & (1 << d));
  const reached = new Set();
  for (const s of g.stations) {
    const todo = [s.y * w.w + s.x];
    reached.add(todo[0]);
    while (todo.length) {
      const i = todo.pop();
      for (const d of links(i)) {
        const j = i + DIRS[d][1] * w.w + DIRS[d][0];
        if (!reached.has(j) && w.trackOwner[j] === w.trackOwner[i]) { reached.add(j); todo.push(j); }
      }
    }
  }
  for (let i = 0; i < w.track.length; i++) {
    if (!w.track[i] || w.stationAt[i] >= 0 || w.trackOwner[i] === NO_OWNER) continue;
    const where = `${i % w.w},${Math.floor(i / w.w)} (railroad ${w.trackOwner[i]})`;
    if (links(i).length === 1) out.push(`stub at ${where}`);
    if (!reached.has(i)) out.push(`cut off at ${where}`);
  }
  return out;
}

for (const seed of ['gc-1', 'gc-2', 'gc-3', 'gc-4', 'gc-5', 'gc-6', 'gc-7', 'gc-8']) {
  test(`no leftover track after a quarter century of rate wars (${seed})`, () => {
    const g = createGame({ seed });
    let wars = 0;
    for (let m = 0; m < 12 * 25; m++) {
      advance(g, 30);
      wars = Math.max(wars, g.news.filter(n => /wins the rate war/.test(n.headline)).length);
    }
    assert.ok(wars >= 5, `${wars} rate wars fought`); // (fewer where a failing rival is dissolved early on)
    assert.deepEqual(garbage(g), []);
  });
}
