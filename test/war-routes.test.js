// A train whose route loses a station in a rate war takes the new route from where it is, as after a refit: it is not
// moved back to its first stop. One standing on track that is torn up can only be put at the nearest stop left.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity, YOU } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, availableLocos, advance, standsAt, routeOf, stopStation } from '../src/game.js';
import { addRival } from '../src/rivals.js';

// your Ash, Birch and Cedar on one line, a train calling at all three; a rival's Dale beyond
function stage() {
  const w = flatWorld(90, 30);
  for (const [name, x] of [['Ash', 10], ['Birch', 30], ['Cedar', 50], ['Dale', 75]]) addCity(w, { name, x, y: 10, size: 3 });
  const g = createGame({ world: w });
  g.cash = 5e6;
  placeStation(g, 10, 10);
  layTrack(g, findBuildPath(g.world, { x: 10, y: 10 }, { x: 50, y: 10 }));
  const [ash, birch, cedar] = [placeStation(g, 10, 10), placeStation(g, 30, 10), placeStation(g, 50, 10)].map(r => r.station ?? null);
  const st = g.stations.filter(s => s.owner === YOU);
  const r = addRival(g, { cash: 5e6 });
  const dale = placeStation(g, 75, 10, r.id).station;
  const { train } = buyTrain(g, availableLocos(g)[0].id, ['passengers'], st.map(s => s.id));
  return { g, r, st, dale, train };
}
const where = t => { const [x0, y0] = t.path[t.seg], [x1, y1] = t.path[t.seg + 1] ?? t.path[t.seg], f = t.lengths[t.seg] ? t.segPos / t.lengths[t.seg] : 0; return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f]; };

test('losing the station a train is heading for, on the line torn up: it goes on from the nearest stop left', () => {
  const { g, r, st: [ash, birch, cedar], dale, train: t } = stage();
  for (let d = 0; d < 300 && !(t.state === 'moving' && stopStation(t, t.nextIdx) === cedar.id && t.seg >= 4); d += 0.05) advance(g, 0.05);
  assert.equal(stopStation(t, t.nextIdx), cedar.id);
  g.rateWars.push({ city: 2, stations: [dale.id, cedar.id], owners: [r.id, YOU], score: [1e6, 0], months: 11 });
  // to the end of the month, in small steps, watching it never jump
  let at = where(t), jumped = 0;
  for (let d = 0; d < 32; d += 0.05) {
    advance(g, 0.05);
    const s = t.state === 'moving' ? null : standsAt(g, t), p = s ? [s.x, s.y] : where(t);
    jumped = Math.max(jumped, Math.hypot(p[0] - at[0], p[1] - at[1])); at = p;
  }
  assert.equal(cedar.owner, r.id, 'Cedar lost');
  assert.deepEqual(routeOf(t), [ash.id, birch.id]);
  assert.ok(jumped < 18, `put no further than Birch (${jumped.toFixed(1)} squares at most in a step), not back at Ash`);
  for (let d = 0; d < 20; d += 0.05) advance(g, 0.05);
  assert.ok(['loading', 'moving'].includes(t.state), `in service again (${t.state})`);
});
