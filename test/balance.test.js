// Rivals earn about what you would on the same network: so competition is real and their stock worth buying.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advance, buyTrain, availableLocos } from '../src/game.js';
import { takeOver } from '../src/takeover.js';
import { findTrainPath } from '../src/track.js';

// in steady, normal times, so that the comparison is not about the economic climate
const steady = (game, days) => { for (let day = 0; day < days; day += 1) { game.economy.state = 'normal'; advance(game, 1); } };
const toYearEnd = game => { while (!(game.date.month === 11 && game.date.day >= 29)) steady(game, 1); };

// a rival's operating profit (before interest: you would carry its debts on top of yours) over a year,
// then yours on its network with one ordinary train per station
function compare(seed) {
  const game = createGame({ seed });
  steady(game, 360 * 6);
  const railroad = game.rivals[0];
  toYearEnd(game);
  const own = game.stations.filter(station => station.owner === railroad.id);
  const rival = railroad.revenueYear - railroad.costYear + railroad.bonds * 0.06; // operating profit: before interest
  steady(game, 2);
  railroad.stock.holders = { 0: 60000 };
  takeOver(game, railroad.id);
  game.cash = 1e7;
  const loco = availableLocos(game).at(-1).id;
  for (const station of own) {
    const near = own.filter(other => other !== station && findTrainPath(game.world, station, other, 0))
      .sort((x, y) => Math.hypot(x.x - station.x, x.y - station.y) - Math.hypot(y.x - station.x, y.y - station.y))[0];
    if (near) buyTrain(game, loco, ['passengers', 'mail', 'passengers'], [station.id, near.id]);
  }
  steady(game, 360);
  toYearEnd(game); steady(game, 2);
  const rep = game.reports.at(-1);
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
  const all = ratios.map(ratio => ratio.toFixed(2)).join(' ');
  assert.ok(median > 0.75 && median < 1.35, `median ${median.toFixed(2)} of ${all}`);
  assert.ok(ratios[4] > 0.5 && ratios[11] < 2, `middle half ${all}`);
});

// ---------- your trains: worth having, but not a licence to print money ----------
import { placeStation, layTrack, trainMaintenance, CAR_PRICE } from '../src/game.js';
import { findBuildPath } from '../src/track.js';

// a line between two towns 14–20 squares apart, in normal times, with trains on it for three years
function service(seed, { trains = 1, cars = ['mail', 'passengers', 'passengers'] } = {}) {
  const game = createGame({ seed });
  const cs = game.world.cities;
  let pair;
  for (const city of cs) for (const other of cs) { const distance = Math.hypot(city.x - other.x, city.y - other.y); if (!pair && city !== other && distance > 14 && distance < 20 && findBuildPath(game.world, city, other)) pair = [city, other]; }
  placeStation(game, pair[0].x, pair[0].y);
  layTrack(game, findBuildPath(game.world, pair[0], pair[1]));
  placeStation(game, pair[1].x, pair[1].y);
  game.cash = 1e7;
  const loco = availableLocos(game).at(-1);
  for (let k = 0; k < trains; k++) buyTrain(game, loco.id, cars, k % 2 ? [1, 0] : [0, 1]);
  for (let month = 0; month < 36; month++) { game.economy.state = 'normal'; advance(game, 30); }
  return { game, price: loco.price + cars.length * CAR_PRICE };
}

for (const seed of ['econ', 'econ2', 'econ3']) {
  test(`a good train pays for itself in one to three years (${seed})`, () => {
    const { game, price } = service(seed);
    const [train] = game.trains;
    const net = train.revenueTotal / 3 - trainMaintenance(game, { ...train, serviced: true });
    const years = price / net;
    assert.ok(years > 0.9 && years < 3, `${Math.round(train.revenueTotal / 3)} a year, pays back in ${years.toFixed(1)} years`);
  });
}

test('a long, half-empty train earns far less per car than a short, full one', () => {
  const short = service('econ').game.trains[0];
  const long = service('econ', { cars: ['mail', 'passengers', 'passengers', 'mail', 'passengers', 'passengers', 'mail', 'passengers'] }).game.trains[0];
  assert.ok(long.revenueTotal / 8 < (short.revenueTotal / 3) * 0.5);
});

test('an old train, never maintained and running half empty, loses money', () => {
  const { game } = service('econ', { cars: ['mail', 'passengers', 'passengers', 'mail', 'passengers', 'passengers'] });
  const [train] = game.trains;
  train.route = [{ station: 1 }, { station: 0 }]; // still on its line…
  train.wear = 15 * 1000; train.serviced = false; // …but fifteen years without maintenance
  game.date.year = 1845;
  const yearly = train.revenueTotal / 3 * (50 / 65); // what it earned, at 1845 rates
  assert.ok(yearly < trainMaintenance(game, train), `earns ${Math.round(yearly)}, costs ${trainMaintenance(game, train)}`);
});
