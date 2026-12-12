// Which wagons suit a route: a cargo that can be loaded at one stop (supplied there, or made there by a mill) and
// delivered at another (wanted there). The same rule as what a train actually loads (trains.js `deliverable`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, placeStation } from '../src/game.js';
import { addIndustry } from '../src/world.js';
import { routeCargo } from '../src/plans.js';

function twoTowns() {
  const game = createGame({ seed: 'route-cargo' });
  game.world.economy = 'gb';
  game.cash = 1e7;
  const [biggest, next] = game.world.cities.slice().sort((p, q) => q.size - p.size);
  return { game, biggest, next };
}

test('mail and passengers suit any two towns', () => {
  const { game, biggest, next } = twoTowns();
  const first = placeStation(game, biggest.x, biggest.y).station;
  const other = { ...structuredClone(first), id: game.stations.length, name: next.name, demand: new Set(first.demand) }; // (a town like it)
  game.stations.push(other);
  const stops = [first.id, other.id];
  const fit = routeCargo(game, stops);
  for (const k of ['mail', 'passengers']) {
    assert.ok(fit[k].length, k);
    assert.ok(fit[k].every(pair => pair.from !== pair.to && stops.includes(pair.from) && stops.includes(pair.to)), k);
  }
});

test('a cargo suits the route only where one stop supplies it and another wants it', () => {
  const { game, biggest } = twoTowns();
  const station = placeStation(game, biggest.x, biggest.y).station;
  // a second stop with a coal mine and nothing that wants coal: coal has no buyer on the route
  const pit = game.stations.length;
  game.stations.push({ ...structuredClone(station), id: pit, name: 'Pit', supply: { coal: 2 }, demand: new Set(), industries: [] });
  station.demand = new Set(['passengers', 'mail']);
  assert.equal(routeCargo(game, [station.id, pit]).coal, undefined, 'no one on the route takes coal');
  // a third with a steel mill: coal goes there, and the mill's steel can be loaded there
  const mill = addIndustry(game.world, 'steelmill', 1, 1);
  const works = game.stations.length;
  game.stations.push({ ...structuredClone(station), id: works, name: 'Works', supply: {}, demand: new Set(['coal']), industries: [mill.id] });
  const fit = routeCargo(game, [station.id, pit, works]);
  assert.deepEqual(fit.coal, [{ from: pit, to: works }]);
  assert.ok(!fit.steel || fit.steel.every(pair => pair.from === works), 'steel is made at the works');
});

test('a route of one stop suits nothing', () => {
  const { game, biggest } = twoTowns();
  const station = placeStation(game, biggest.x, biggest.y).station;
  assert.deepEqual(routeCargo(game, [station.id]), {});
  assert.deepEqual(routeCargo(game, []), {});
});

// Wagons per stop: which suit the wagons a stop names: a cargo loaded at that stop for another stop on the route.
test('the wagons of a stop suit what can be loaded there for another stop', async () => {
  const { stopCargo } = await import('../src/plans.js');
  const { game, biggest } = twoTowns();
  const station = placeStation(game, biggest.x, biggest.y).station;
  station.demand = new Set(['passengers', 'mail']);
  const pit = game.stations.length;
  game.stations.push({ ...structuredClone(station), id: pit, name: 'Pit', supply: { coal: 2 }, demand: new Set(), industries: [] });
  const works = game.stations.length;
  game.stations.push({ ...structuredClone(station), id: works, name: 'Works', supply: {}, demand: new Set(['coal']), industries: [] });
  const route = [{ station: station.id, wagons: ['mail'] }, { station: pit, wagons: ['coal'] }, { station: works, wagons: ['mail'] }];
  assert.equal(stopCargo(game, route, 0).coal, undefined, 'no coal to load in town');
  assert.deepEqual(stopCargo(game, route, 1).coal, [{ from: pit, to: works }], 'at the pit, for the works');
  assert.equal(stopCargo(game, route, 2).coal, undefined);
});
