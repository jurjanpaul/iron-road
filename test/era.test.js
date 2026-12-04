// Each map has its own era, as in the original: Great Britain from 1828, the United States from 1830,
// Europe from 1900 to 2000, with fast engines from the start and the TGV at the end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, availableLocos, SCENARIOS, placeStation, layTrack, deliveryRevenue } from '../src/game.js';
import { revenueFor, rateFactor } from '../src/economy.js';
import { locoArt } from '../src/render/locoart.js';
import { encodeGame, decodeGame } from '../src/save.js';
import { flatWorld } from '../src/world.js';
import { findBuildPath } from '../src/track.js';

test('Europe starts in 1900, in pounds, with the engines of 1900', () => {
  const g = createGame({ map: 'eu' });
  assert.equal(g.date.year, 1900);
  assert.equal(g.startYear, 1900);
  assert.equal(g.scenario.currency, '£');
  assert.equal(g.bondList[0].issued, 1900);
  const names = availableLocos(g).map(l => l.name);
  assert.ok(names.length >= 2, names.join());
  assert.ok(availableLocos(g).every(l => l.mph >= 55), 'fast engines from the start');
  assert.equal(g.world.region, 'eu');
});

test('the United States starts in 1830 (also the default), Great Britain in 1828 with Locomotion No. 1', () => {
  const us = createGame({ map: 'us' });
  assert.equal(us.date.year, 1830);
  assert.equal(us.startYear, 1830);
  assert.equal(createGame({ seed: 'x' }).startYear, 1830);
  const gb = createGame({ map: 'gb' });
  assert.equal(gb.date.year, 1828);
  assert.equal(gb.startYear, 1828);
  assert.equal(gb.bondList[0].issued, 1828);
  // the Stockton & Darlington's engine of 1825: slow (15 mph), the only one until the Planet of 1830
  assert.deepEqual(availableLocos(gb).map(l => l.name), ['Locomotion No. 1']);
  const loco = SCENARIOS.gb.locos[0];
  assert.deepEqual([loco.wheels, loco.year, loco.mph], ['0-4-0', 1825, 15]);
  assert.ok(loco.mph < SCENARIOS.gb.locos[1].mph && loco.price <= SCENARIOS.gb.locos[1].price, 'the Planet is better');
});

test('map names carry no year (the title screen list adds it; the game menu shows the date)', () => {
  for (const s of Object.values(SCENARIOS)) assert.doesNotMatch(s.name, /\d{4}/, s.id);
});

test('the European roster: steam, then electric and diesel, ending with the TGV in 1981', () => {
  const locos = SCENARIOS.eu.locos;
  assert.deepEqual(locos.map(l => l.year), [...locos.map(l => l.year)].sort((a, b) => a - b), 'in order of introduction');
  assert.ok(locos[0].year <= 1900 && locos.at(-1).year < 2000);
  assert.equal(locos.at(-1).name, 'TGV');
  for (const traction of ['steam', 'electric', 'diesel']) assert.ok(locos.some(l => (l.traction ?? 'steam') === traction), traction);
  const g = createGame({ map: 'eu' });
  g.date.year = 1990;
  assert.ok(availableLocos(g).some(l => l.name === 'TGV'));
});

test('every engine of every map has a picture', () => {
  for (const s of Object.values(SCENARIOS))
    for (const l of s.locos) assert.match(locoArt(l), /^<svg[\s\S]*<\/svg>$/, `${s.id}: ${l.name}`);
});

test("freight rates start the same on every map, and fall as the decades pass, from that map's first year", () => {
  assert.equal(rateFactor(1830, 1830), 1);
  assert.equal(rateFactor(1900, 1900), 1);
  assert.ok(Math.abs(rateFactor(1880, 1830) - 0.5) < 0.01, 'half the 1830 rates by 1880, as before');
  assert.ok(rateFactor(1950, 1900) < 1 && rateFactor(1950, 1900) > rateFactor(1880, 1830), 'Europe’s fall more slowly, as in the original formula');
  assert.equal(revenueFor('mail', 20, 10, 1900, 1900), revenueFor('mail', 20, 10, 1830, 1830));
});

test('a European game is paid 1900 rates in 1900, not 1830 rates fallen for seventy years', () => {
  const pay = map => {
    const g = createGame({ map, world: flatWorld(40, 20) });
    assert.ok(placeStation(g, 5, 5).ok);
    assert.ok(layTrack(g, findBuildPath(g.world, { x: 5, y: 5 }, { x: 30, y: 5 })).ok);
    assert.ok(placeStation(g, 30, 5).ok);
    g.day = 10;
    return deliveryRevenue(g, g.stations[1], { type: 'mail', from: 0, loadedDay: 0 });
  };
  assert.equal(pay('eu'), pay('us'));
});

test('a saved European game comes back in its own era', async () => {
  const g = createGame({ map: 'eu', vary: 'v1' });
  const back = await decodeGame(await encodeGame(g));
  assert.equal(back.startYear, 1900);
  assert.equal(back.scenario.id, 'eu');
  assert.equal(back.world.region, 'eu');
});

test('European rivals are European companies', async () => {
  const { addRival, rivalRoster } = await import('../src/rivals.js');
  const g = createGame({ map: 'eu', world: flatWorld(40, 20) });
  const names = rivalRoster(g).map(r => r.name);
  const us = rivalRoster(createGame({ world: flatWorld(40, 20) })).map(r => r.name);
  assert.equal(names.filter(n => us.includes(n)).length, 0, names.join());
  assert.equal(addRival(g).name, names[0]);
});

// ---------- Europe's pace: fast engines, but trains you can watch ----------
import { trainSpeed, daysPerSecond, LOCOS_EU } from '../src/game.js';

const loco = id => Object.values(SCENARIOS).flatMap(s => s.locos).find(l => l.id === id);
const flat = (scenario, id) => trainSpeed({ loco: loco(id), wagons: ['mail'] }, undefined, SCENARIOS[scenario]); // squares a day

test("in Europe a train's speed rises with the square root of its engine's mph, from the S 3", () => {
  const s3 = flat('eu', 's3');
  assert.equal(s3, trainSpeed({ loco: loco('s3'), wagons: ['mail'] }, undefined, SCENARIOS.us) / 2, 'the S 3 at half its mph: patience');
  assert.ok(Math.abs(flat('eu', 'tgv') / s3 - Math.sqrt(170 / 56)) < 0.01, 'the TGV about 1.7× an S 3, not 3×');
  assert.ok(flat('eu', 'g81') < s3, 'a slow goods engine still slower');
  const order = LOCOS_EU.map(l => [l.mph, flat('eu', l.id)]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'faster engines still faster');
});

test('elsewhere speed stays in proportion to mph', () => {
  assert.equal(flat('us', 'grasshopper'), 15 / 25);
  assert.equal(flat('gb', 'stirling'), 55 / 25);
});

test("Europe's calendar runs at a third of the pace, so its trains can be watched", () => {
  assert.deepEqual([0, 1, 2].map(i => daysPerSecond(SCENARIOS.us, i)), [0, 3, 7]);
  assert.deepEqual([0, 1, 2].map(i => daysPerSecond(SCENARIOS.gb, i)), [0, 3, 7]);
  assert.deepEqual([0, 1, 2].map(i => Math.round(daysPerSecond(SCENARIOS.eu, i) * 1000) / 1000), [0, 1, 2.333]);
  // on screen at Play: an S 3 about half a square a second at most, a TGV under 2
  assert.ok(flat('eu', 's3') * daysPerSecond(SCENARIOS.eu, 1) < 1.2);
  assert.ok(flat('eu', 'tgv') * daysPerSecond(SCENARIOS.eu, 1) < 2);
});

test('the Netherlands has the British engines from the Planet on: no Locomotion No. 1 in 1839', () => {
  const nl = createGame({ map: 'nl' });
  const ids = availableLocos(nl).map(l => l.id);
  assert.ok(!ids.includes('locomotion'), ids.join());
  assert.ok(ids.includes('planet') && ids.includes('patentee'), ids.join());
});
