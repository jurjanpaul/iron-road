// Cargo chains, as in the original: each map its own economy (what wagons there are, what towns buy), industries
// that turn one cargo into another (coal into steel, hops into beer), locally and from what trains deliver.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARGO, INDUSTRY, ECONOMIES, economyOf, catchment, converterCapacity, yieldsOf, usesOf, isMill } from '../src/economy.js';
import { flatWorld, addCity, addIndustry } from '../src/world.js';
import { createGame } from '../src/game.js';
import { placeStation, convertDelivery, stationsMonthly, buyImprovement } from '../src/stations.js';
import { IMPROVEMENTS } from '../src/rules.js';
import { growIndustries } from '../src/growth.js';

const sources = (eco, type) => eco.industries.filter(kind => yieldsOf(kind)[type] || INDUSTRY[kind].makes === type);
const buyers = (eco, type) => [...Object.values(eco.towns).flat(), 'passengers', 'mail'].includes(type) || eco.industries.some(kind => usesOf(kind).includes(type));

test('every map has its own economy, each of whose wagons has a source and a buyer', () => {
  assert.deepEqual(Object.keys(ECONOMIES).sort(), ['eu', 'gb', 'nl', 'small', 'us']);
  for (const [id, eco] of Object.entries(ECONOMIES)) {
    for (const type of eco.cars) {
      assert.ok(CARGO[type], `${id}: ${type} is a cargo`);
      assert.ok(['passengers', 'mail'].includes(type) || sources(eco, type).length, `${id}: something supplies ${type}`);
      assert.ok(buyers(eco, type), `${id}: someone buys ${type}`);
    }
    for (const kind of eco.industries) {
      assert.ok(INDUSTRY[kind], `${id}: ${kind} is an industry`);
      // (a port lands only what its region carries)
      const out = [...Object.keys(yieldsOf(kind)), INDUSTRY[kind].makes ?? []].flat();
      assert.ok(!out.length || out.some(cargo => eco.cars.includes(cargo)), `${id}: a wagon for something of ${kind}'s`);
      if (INDUSTRY[kind].makes) assert.ok(eco.cars.includes(INDUSTRY[kind].makes), `${id}: a wagon for ${kind}'s ${INDUSTRY[kind].makes}`);
      assert.ok(!isMill(kind) || INDUSTRY[kind].takes.some(cargo => eco.cars.includes(cargo)), `${id}: ${kind} has an input`);
    }
  }
});

test('the regions as proposed: their specialities', () => {
  const has = (id, ...types) => types.forEach(cargo => assert.ok(ECONOMIES[id].cars.includes(cargo), `${id}: ${cargo}`));
  has('us', 'goods', 'food', 'wood', 'paper', 'cotton', 'textiles', 'oil', 'petroleum');
  has('gb', 'goods', 'wool', 'cotton', 'textiles', 'hops', 'beer', 'salt', 'chemicals');
  has('nl', 'goods', 'grain', 'jenever', 'food', 'cotton', 'wool', 'textiles', 'peat');
  has('eu', 'goods', 'grapes', 'wine', 'hops', 'beer', 'wool', 'textiles');
  for (const id of ['us', 'gb', 'nl', 'eu']) assert.ok(ECONOMIES[id].industries.includes('factory'), `${id}: steel goes to factories`);
  assert.deepEqual(INDUSTRY.brewery.takes, ['hops']);
  assert.equal(INDUSTRY.brewery.makes, 'beer');
  assert.deepEqual(INDUSTRY.factory.takes, ['steel', 'chemicals']);
  assert.deepEqual(INDUSTRY.textilemill.takes, ['cotton', 'wool']);
});

// a little world: a town of the given size and industries around it, in an economy
function little(economy, size, types = []) {
  const world = flatWorld(20, 20);
  if (economy) world.economy = economy;
  const city = addCity(world, { name: 'Ash', x: 10, y: 10, size });
  for (let k = 1; k < [0, 1, 4, 10][size]; k++) { world.cityAt[10 * 20 + 10 + k] = city.id; city.tiles.push([10 + k, 10]); }
  types.forEach((kind, k) => addIndustry(world, kind, 8 + k, 12));
  return world;
}

test('the small test map has a small economy: towns buy livestock, cities steel', () => {
  const world = little(null, 3);
  assert.equal(economyOf(world), ECONOMIES.small);
  assert.deepEqual([...catchment(world, 10, 10, 2).demand].sort(), ['livestock', 'mail', 'passengers', 'steel']);
});

test('what towns buy in each region: drink and cloth in towns, goods in cities, steel only at factories', () => {
  const demand = (eco, size) => [...catchment(little(eco, size), 10, 10, 2).demand].sort();
  assert.deepEqual(demand('gb', 1), ['mail', 'passengers']);
  assert.deepEqual(demand('gb', 2), ['beer', 'livestock', 'mail', 'passengers', 'textiles']);
  assert.deepEqual(demand('gb', 3), ['beer', 'goods', 'livestock', 'mail', 'passengers', 'textiles']);
  assert.deepEqual(demand('nl', 2), ['food', 'jenever', 'livestock', 'mail', 'passengers', 'peat', 'textiles']);
  assert.deepEqual(demand('us', 3), ['food', 'goods', 'mail', 'paper', 'passengers', 'petroleum', 'textiles']);
  assert.deepEqual(demand('eu', 2), ['beer', 'livestock', 'mail', 'passengers', 'textiles', 'wine']);
});

test("an industry accepts only what its region has wagons for: a Dutch factory takes steel, not chemicals", () => {
  const nl = catchment(little('nl', 1, ['factory']), 9, 12, 1).demand, gb = catchment(little('gb', 1, ['factory']), 9, 12, 1).demand;
  assert.ok(nl.has('steel') && !nl.has('chemicals'));
  assert.ok(gb.has('steel') && gb.has('chemicals'));
});

test('a mill uses what is grown or mined in its own area first, up to its capacity', () => {
  const world = little('gb', 1, ['hopgarden', 'brewery']);
  const area = catchment(world, 9, 12, 2);
  const hops = yieldsOf('hopgarden').hops, used = Math.min(hops, converterCapacity(world.industries[1]));
  assert.ok(Math.abs(area.supply.beer - used) < 1e-9, `beer ${area.supply.beer}`);
  assert.ok(!area.supply.hops || Math.abs(area.supply.hops - (hops - used)) < 1e-9);
  // and along a chain: salt into chemicals into goods
  const chain = catchment(little('gb', 1, ['saltworks', 'chemicalworks', 'factory']), 9, 12, 2).supply;
  assert.ok(chain.goods > 0, 'goods from local chemicals');
});

test('each load delivered to a mill becomes a load of its product, waiting at that station', () => {
  const game = createGame({ seed: 'chains' });
  game.world.economy = 'gb';
  const city = game.world.cities[0];
  const brewery = addIndustry(game.world, 'brewery', city.x + 1, city.y + 1);
  const station = placeStation(game, city.x, city.y).station;
  assert.ok(station.demand.has('hops'), 'it accepts hops');
  assert.ok(convertDelivery(game, station, 'hops'));
  assert.equal(station.waiting.beer, 1);
  assert.equal(brewery.carried, 1);
  assert.equal(convertDelivery(game, station, 'passengers'), false, 'nothing to make of passengers');
});

test('fresh food spoils fast unless kept cold; Goods Storage keeps the new freight too', () => {
  const game = createGame({ seed: 'chains' });
  const station = placeStation(game, game.world.cities[0].x, game.world.cities[0].y).station;
  station.supply = {};
  station.waiting = { food: 10, goods: 10, wine: 10 };
  stationsMonthly(game, 1);
  assert.ok(station.waiting.food < 8 && station.waiting.goods > 9 && station.waiting.wine > 9, JSON.stringify(station.waiting));
  assert.deepEqual(IMPROVEMENTS.cold.keeps, ['food', 'grapes', 'beer']);
  for (const cargo of ['goods', 'textiles', 'paper', 'chemicals', 'petroleum']) assert.ok(IMPROVEMENTS.storage.keeps.includes(cargo), cargo);
  game.cash = 1e6;
  assert.ok(buyImprovement(game, station.id, 'cold').ok);
  const before = station.waiting.food;
  stationsMonthly(game, 1);
  assert.equal(station.waiting.food, before, 'kept');
});

test('a mill expands with twelve loads of its inputs a year, as steel mills do', () => {
  const world = little('gb', 1, ['textilemill']);
  const game = { world, news: [], date: { year: 1840, month: 0 } };
  game.world.industries[0].carried = 12;
  growIndustries({ ...game, announce: () => {} });
  assert.equal(game.world.industries[0].level, 2);
});

test('a delivery counts towards the growth of the nearest mill of its kind that takes it', () => {
  const game = createGame({ seed: 'chains' });
  game.world.economy = 'gb';
  const city = game.world.cities[0];
  const far = addIndustry(game.world, 'textilemill', city.x + 2, city.y + 2), near = addIndustry(game.world, 'textilemill', city.x + 1, city.y);
  const station = placeStation(game, city.x, city.y).station;
  for (let k = 0; k < 12; k++) convertDelivery(game, station, 'cotton');
  assert.equal(near.carried, 12);
  assert.equal(far.carried, 0);
  assert.equal(station.waiting.textiles, 12, 'every load still made into textiles');
});

test('fertiliser: made of chemicals or Chilean nitrate, on the maps of Britain, Europe and the Netherlands', () => {
  assert.deepEqual(INDUSTRY.fertiliserworks.takes, ['chemicals', 'nitrate']);
  assert.equal(INDUSTRY.fertiliserworks.makes, 'fertiliser');
  for (const id of ['gb', 'eu', 'nl']) for (const cargo of ['fertiliser', 'nitrate']) assert.ok(ECONOMIES[id].cars.includes(cargo), `${id}: ${cargo}`);
  assert.ok(!ECONOMIES.us.cars.includes('fertiliser'), 'not in America');
  for (const cargo of ['chemicals', 'salt']) assert.ok(ECONOMIES.eu.cars.includes(cargo), `eu: ${cargo}`);
  assert.ok(ECONOMIES.eu.industries.includes('chemicalworks') && ECONOMIES.eu.industries.includes('port'));
  assert.ok(!ECONOMIES.nl.cars.includes('chemicals'), 'no Dutch chemicals');
});

test('a port lands only what its region carries: cotton and nitrate in Britain, nitrate alone in Europe', () => {
  const supply = eco => Object.keys(catchment(little(eco, 1, ['port']), 8, 12, 1).supply).sort();
  assert.deepEqual(supply('gb'), ['cotton', 'nitrate']);
  assert.deepEqual(supply('eu'), ['nitrate']);
  assert.deepEqual(supply('us'), ['cotton']);
});

test('farms accept fertiliser where there is some; twelve loads in a year make the nearest farm expand', () => {
  const world = little('gb', 1, ['cattlefarm', 'hopgarden']);
  assert.ok(catchment(world, 9, 12, 2).demand.has('fertiliser'));
  assert.ok(!catchment(little('us', 1, ['cattlefarm']), 8, 12, 1).demand.has('fertiliser'), 'not in America');
  const game = createGame({ seed: 'chains' });
  game.world.economy = 'gb';
  const city = game.world.cities[0];
  const near = addIndustry(game.world, 'cattlefarm', city.x + 1, city.y), far = addIndustry(game.world, 'hopgarden', city.x + 2, city.y + 2);
  const station = placeStation(game, city.x, city.y).station;
  assert.ok(station.demand.has('fertiliser'));
  for (let k = 0; k < 12; k++) convertDelivery(game, station, 'fertiliser');
  assert.equal(near.fed, 12);
  assert.ok(!far.fed);
  assert.equal(station.waiting.fertiliser ?? 0, 0, 'used up, not waiting');
  growIndustries({ ...game, announce: () => {} });
  assert.equal(near.level, 2, 'expands');
  assert.equal(near.fed, 0, 'counted afresh each year');
});

test('different kinds of mill that take the same cargo share each load equally: what it makes, and the growth', () => {
  const game = createGame({ seed: 'chains' });
  game.world.economy = 'gb';
  const city = game.world.cities[0];
  // chemicals: goods at a factory, fertiliser at a fertiliser works; the nearer factory gets the factories' share
  const works = addIndustry(game.world, 'fertiliserworks', city.x + 2, city.y + 2);
  const far = addIndustry(game.world, 'factory', city.x - 2, city.y - 2), near = addIndustry(game.world, 'factory', city.x + 1, city.y);
  const station = placeStation(game, city.x, city.y).station;
  for (let k = 0; k < 4; k++) assert.ok(convertDelivery(game, station, 'chemicals'));
  assert.equal(station.waiting.goods, 2);
  assert.equal(station.waiting.fertiliser, 2);
  assert.equal(near.carried, 2);
  assert.equal(works.carried, 2);
  assert.equal(far.carried, 0);
});
