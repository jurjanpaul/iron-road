// Which wagons suit a route: a cargo that can be loaded at one stop (supplied there, or made there by a mill) and
// delivered at another (wanted there). The same rule as what a train actually loads (trains.js `deliverable`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, placeStation } from '../src/game.js';
import { addIndustry } from '../src/world.js';
import { routeCargo } from '../src/trains.js';

function twoTowns() {
  const g = createGame({ seed: 'route-cargo' });
  g.world.economy = 'gb';
  g.cash = 1e7;
  const [a, b] = g.world.cities.slice().sort((p, q) => q.size - p.size);
  return { g, a, b };
}

test('mail and passengers suit any two towns', () => {
  const { g, a, b } = twoTowns();
  const first = placeStation(g, a.x, a.y).station;
  const other = { ...structuredClone(first), id: g.stations.length, name: b.name, demand: new Set(first.demand) }; // (a town like it)
  g.stations.push(other);
  const stops = [first.id, other.id];
  const fit = routeCargo(g, stops);
  for (const k of ['mail', 'passengers']) {
    assert.ok(fit[k].length, k);
    assert.ok(fit[k].every(p => p.from !== p.to && stops.includes(p.from) && stops.includes(p.to)), k);
  }
});

test('a cargo suits the route only where one stop supplies it and another wants it', () => {
  const { g, a } = twoTowns();
  const s = placeStation(g, a.x, a.y).station;
  // a second stop with a coal mine and nothing that wants coal: coal has no buyer on the route
  const pit = g.stations.length;
  g.stations.push({ ...structuredClone(s), id: pit, name: 'Pit', supply: { coal: 2 }, demand: new Set(), industries: [] });
  s.demand = new Set(['passengers', 'mail']);
  assert.equal(routeCargo(g, [s.id, pit]).coal, undefined, 'no one on the route takes coal');
  // a third with a steel mill: coal goes there, and the mill's steel can be loaded there
  const mill = addIndustry(g.world, 'steelmill', 1, 1);
  const works = g.stations.length;
  g.stations.push({ ...structuredClone(s), id: works, name: 'Works', supply: {}, demand: new Set(['coal']), industries: [mill.id] });
  const fit = routeCargo(g, [s.id, pit, works]);
  assert.deepEqual(fit.coal, [{ from: pit, to: works }]);
  assert.ok(!fit.steel || fit.steel.every(p => p.from === works), 'steel is made at the works');
});

test('a route of one stop suits nothing', () => {
  const { g, a } = twoTowns();
  const s = placeStation(g, a.x, a.y).station;
  assert.deepEqual(routeCargo(g, [s.id]), {});
  assert.deepEqual(routeCargo(g, []), {});
});

// Wagons per stop: which suit the wagons a stop names: a cargo the train can load while it runs with them (at that
// stop, or at a later "Same wagons" stop before the next stop that names its own) for another stop on the route.
test('the wagons of a stop suit what can be loaded while the train runs with them', async () => {
  const { stopCargo } = await import('../src/trains.js');
  const { g, a } = twoTowns();
  const s = placeStation(g, a.x, a.y).station;
  s.demand = new Set(['passengers', 'mail']);
  const pit = g.stations.length;
  g.stations.push({ ...structuredClone(s), id: pit, name: 'Pit', supply: { coal: 2 }, demand: new Set(), industries: [] });
  const works = g.stations.length;
  g.stations.push({ ...structuredClone(s), id: works, name: 'Works', supply: {}, demand: new Set(['coal']), industries: [] });
  // town (own wagons) → pit (same wagons) → works (own wagons): the town's wagons also run from the pit
  const route = [{ station: s.id, wagons: ['mail'] }, { station: pit, wagons: null }, { station: works, wagons: ['mail'] }];
  assert.deepEqual(stopCargo(g, route, 0).coal, [{ from: pit, to: works }], 'loaded at the pit, a Same wagons stop');
  assert.equal(stopCargo(g, route, 2).coal, undefined, 'from the works on, no coal to load');
  // the pit with wagons of its own: the town's wagons no longer run from it
  route[1].wagons = ['coal'];
  assert.equal(stopCargo(g, route, 0).coal, undefined);
  assert.deepEqual(stopCargo(g, route, 1).coal, [{ from: pit, to: works }]);
});
