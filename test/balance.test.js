// Rivals earn about what you would on the same network: so competition is real and their stock worth buying.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advance, buyTrain, availableLocos } from '../src/game.js';
import { takeOver } from '../src/takeover.js';
import { findTrainPath } from '../src/track.js';

// in steady, normal times, so that the comparison is not about the economic climate
const steady = (g, days) => { for (let d = 0; d < days; d += 1) { g.economy.state = 'normal'; advance(g, 1); } };
const toYearEnd = g => { while (!(g.date.month === 11 && g.date.day >= 29)) steady(g, 1); };

// a rival's operating profit (before interest: you would carry its debts on top of yours) over a year,
// then yours on its network with one ordinary train per station
function compare(seed) {
  const g = createGame({ seed });
  steady(g, 360 * 6);
  const r = g.rivals[0];
  toYearEnd(g);
  const own = g.stations.filter(s => s.owner === r.id);
  const rival = r.revenueYear - r.costYear + r.bonds * 0.06; // operating profit: before interest
  steady(g, 2);
  r.stock.holders = { 0: 60000 };
  takeOver(g, r.id);
  g.cash = 1e7;
  const loco = availableLocos(g).at(-1).id;
  for (const a of own) {
    const near = own.filter(b => b !== a && findTrainPath(g.world, a, b, 0))
      .sort((x, y) => Math.hypot(x.x - a.x, x.y - a.y) - Math.hypot(y.x - a.x, y.y - a.y))[0];
    if (near) buyTrain(g, loco, ['passengers', 'mail', 'passengers'], [a.id, near.id]);
  }
  steady(g, 360);
  toYearEnd(g); steady(g, 2);
  const rep = g.reports.at(-1);
  return { rival, you: rep.net + rep.interest, stations: own.length };
}

// Each map grows a different network, and small differences early on (a town reached first, a link built
// or not) grow into large ones, so single maps vary a lot. Over sixteen maps the typical case (the median)
// must be close, and the middle half not far off.
test('a rival earns about what you would on its network', () => {
  const ratios = Array.from({ length: 16 }, (_, i) => `bench-${i}`).map(seed => {
    const { rival, you, stations } = compare(seed);
    assert.ok(stations >= 3, `${seed}: it has a network`);
    return rival / you;
  }).sort((a, b) => a - b);
  const median = (ratios[7] + ratios[8]) / 2;
  const all = ratios.map(r => r.toFixed(2)).join(' ');
  assert.ok(median > 0.75 && median < 1.35, `median ${median.toFixed(2)} of ${all}`);
  assert.ok(ratios[4] > 0.5 && ratios[11] < 2, `middle half ${all}`);
});

// ---------- your trains: worth having, but not a licence to print money ----------
import { placeStation, layTrack, trainMaintenance, CAR_PRICE } from '../src/game.js';
import { findBuildPath } from '../src/track.js';

// a line between two towns 14–20 squares apart, in normal times, with trains on it for three years
function service(seed, { trains = 1, cars = ['mail', 'passengers', 'passengers'] } = {}) {
  const g = createGame({ seed });
  const cs = g.world.cities;
  let pair;
  for (const a of cs) for (const b of cs) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (!pair && a !== b && d > 14 && d < 20 && findBuildPath(g.world, a, b)) pair = [a, b]; }
  placeStation(g, pair[0].x, pair[0].y);
  layTrack(g, findBuildPath(g.world, pair[0], pair[1]));
  placeStation(g, pair[1].x, pair[1].y);
  g.cash = 1e7;
  const loco = availableLocos(g).at(-1);
  for (let k = 0; k < trains; k++) buyTrain(g, loco.id, cars, k % 2 ? [1, 0] : [0, 1]);
  for (let m = 0; m < 36; m++) { g.economy.state = 'normal'; advance(g, 30); }
  return { g, price: loco.price + cars.length * CAR_PRICE };
}

for (const seed of ['econ', 'econ2', 'econ3']) {
  test(`a good train pays for itself in one to three years (${seed})`, () => {
    const { g, price } = service(seed);
    const [t] = g.trains;
    const net = t.revenueTotal / 3 - trainMaintenance(g, { ...t, serviced: true });
    const years = price / net;
    assert.ok(years > 0.9 && years < 3, `${Math.round(t.revenueTotal / 3)} a year, pays back in ${years.toFixed(1)} years`);
  });
}

test('a long, half-empty train earns far less per car than a short, full one', () => {
  const short = service('econ').g.trains[0];
  const long = service('econ', { cars: ['mail', 'passengers', 'passengers', 'mail', 'passengers', 'passengers', 'mail', 'passengers'] }).g.trains[0];
  assert.ok(long.revenueTotal / 8 < (short.revenueTotal / 3) * 0.5);
});

test('an old train, never maintained and running half empty, loses money', () => {
  const { g } = service('econ', { cars: ['mail', 'passengers', 'passengers', 'mail', 'passengers', 'passengers'] });
  const [t] = g.trains;
  t.route = [{ station: 1 }, { station: 0 }]; // still on its line…
  t.wear = 15 * 1000; t.serviced = false; // …but fifteen years without maintenance
  g.date.year = 1845;
  const yearly = t.revenueTotal / 3 * (50 / 65); // what it earned, at 1845 rates
  assert.ok(yearly < trainMaintenance(g, t), `earns ${Math.round(yearly)}, costs ${trainMaintenance(g, t)}`);
});
