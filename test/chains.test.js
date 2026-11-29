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

const sources = (eco, type) => eco.industries.filter(t => yieldsOf(t)[type] || INDUSTRY[t].makes === type);
const buyers = (eco, type) => [...Object.values(eco.towns).flat(), 'passengers', 'mail'].includes(type) || eco.industries.some(t => usesOf(t).includes(type));

test('every map has its own economy, each of whose wagons has a source and a buyer', () => {
  assert.deepEqual(Object.keys(ECONOMIES).sort(), ['eu', 'gb', 'nl', 'small', 'us']);
  for (const [id, eco] of Object.entries(ECONOMIES)) {
    for (const type of eco.cars) {
      assert.ok(CARGO[type], `${id}: ${type} is a cargo`);
      assert.ok(['passengers', 'mail'].includes(type) || sources(eco, type).length, `${id}: something supplies ${type}`);
      assert.ok(buyers(eco, type), `${id}: someone buys ${type}`);
    }
    for (const t of eco.industries) {
      assert.ok(INDUSTRY[t], `${id}: ${t} is an industry`);
      // (a port lands only what its region carries)
      const out = [...Object.keys(yieldsOf(t)), INDUSTRY[t].makes ?? []].flat();
      assert.ok(!out.length || out.some(k => eco.cars.includes(k)), `${id}: a wagon for something of ${t}'s`);
      if (INDUSTRY[t].makes) assert.ok(eco.cars.includes(INDUSTRY[t].makes), `${id}: a wagon for ${t}'s ${INDUSTRY[t].makes}`);
      assert.ok(!isMill(t) || INDUSTRY[t].takes.some(k => eco.cars.includes(k)), `${id}: ${t} has an input`);
    }
  }
});

test('the regions as proposed: their specialities', () => {
  const has = (id, ...types) => types.forEach(t => assert.ok(ECONOMIES[id].cars.includes(t), `${id}: ${t}`));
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
  const w = flatWorld(20, 20);
  if (economy) w.economy = economy;
  const city = addCity(w, { name: 'Ash', x: 10, y: 10, size });
  for (let k = 1; k < [0, 1, 4, 10][size]; k++) { w.cityAt[10 * 20 + 10 + k] = city.id; city.tiles.push([10 + k, 10]); }
  types.forEach((t, k) => addIndustry(w, t, 8 + k, 12));
  return w;
}

test('the small test map has a small economy: towns buy livestock, cities steel', () => {
  const w = little(null, 3);
  assert.equal(economyOf(w), ECONOMIES.small);
  assert.deepEqual([...catchment(w, 10, 10, 2).demand].sort(), ['livestock', 'mail', 'passengers', 'steel']);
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
  const w = little('gb', 1, ['hopgarden', 'brewery']);
  const c = catchment(w, 9, 12, 2);
  const hops = yieldsOf('hopgarden').hops, used = Math.min(hops, converterCapacity(w.industries[1]));
  assert.ok(Math.abs(c.supply.beer - used) < 1e-9, `beer ${c.supply.beer}`);
  assert.ok(!c.supply.hops || Math.abs(c.supply.hops - (hops - used)) < 1e-9);
  // and along a chain: salt into chemicals into goods
  const chain = catchment(little('gb', 1, ['saltworks', 'chemicalworks', 'factory']), 9, 12, 2).supply;
  assert.ok(chain.goods > 0, 'goods from local chemicals');
});

test('each load delivered to a mill becomes a load of its product, waiting at that station', () => {
  const g = createGame({ seed: 'chains' });
  g.world.economy = 'gb';
  const c = g.world.cities[0];
  const brewery = addIndustry(g.world, 'brewery', c.x + 1, c.y + 1);
  const s = placeStation(g, c.x, c.y).station;
  assert.ok(s.demand.has('hops'), 'it accepts hops');
  assert.ok(convertDelivery(g, s, 'hops'));
  assert.equal(s.waiting.beer, 1);
  assert.equal(brewery.carried, 1);
  assert.equal(convertDelivery(g, s, 'passengers'), false, 'nothing to make of passengers');
});

test('fresh food spoils fast unless kept cold; Goods Storage keeps the new freight too', () => {
  const g = createGame({ seed: 'chains' });
  const s = placeStation(g, g.world.cities[0].x, g.world.cities[0].y).station;
  s.supply = {};
  s.waiting = { food: 10, goods: 10, wine: 10 };
  stationsMonthly(g, 1);
  assert.ok(s.waiting.food < 8 && s.waiting.goods > 9 && s.waiting.wine > 9, JSON.stringify(s.waiting));
  assert.deepEqual(IMPROVEMENTS.cold.keeps, ['food', 'grapes', 'beer']);
  for (const k of ['goods', 'textiles', 'paper', 'chemicals', 'petroleum']) assert.ok(IMPROVEMENTS.storage.keeps.includes(k), k);
  g.cash = 1e6;
  assert.ok(buyImprovement(g, s.id, 'cold').ok);
  const before = s.waiting.food;
  stationsMonthly(g, 1);
  assert.equal(s.waiting.food, before, 'kept');
});

test('a mill expands with twelve loads of its inputs a year, as steel mills do', () => {
  const w = little('gb', 1, ['textilemill']);
  const g = { world: w, news: [], date: { year: 1840, month: 0 } };
  g.world.industries[0].carried = 12;
  growIndustries({ ...g, announce: () => {} });
  assert.equal(g.world.industries[0].level, 2);
});

test('a delivery counts towards the growth of the nearest mill of its kind that takes it', () => {
  const g = createGame({ seed: 'chains' });
  g.world.economy = 'gb';
  const c = g.world.cities[0];
  const far = addIndustry(g.world, 'textilemill', c.x + 2, c.y + 2), near = addIndustry(g.world, 'textilemill', c.x + 1, c.y);
  const s = placeStation(g, c.x, c.y).station;
  for (let k = 0; k < 12; k++) convertDelivery(g, s, 'cotton');
  assert.equal(near.carried, 12);
  assert.equal(far.carried, 0);
  assert.equal(s.waiting.textiles, 12, 'every load still made into textiles');
});

test('fertiliser: made of chemicals or Chilean nitrate, on the maps of Britain, Europe and the Netherlands', () => {
  assert.deepEqual(INDUSTRY.fertiliserworks.takes, ['chemicals', 'nitrate']);
  assert.equal(INDUSTRY.fertiliserworks.makes, 'fertiliser');
  for (const id of ['gb', 'eu', 'nl']) for (const k of ['fertiliser', 'nitrate']) assert.ok(ECONOMIES[id].cars.includes(k), `${id}: ${k}`);
  assert.ok(!ECONOMIES.us.cars.includes('fertiliser'), 'not in America');
  for (const k of ['chemicals', 'salt']) assert.ok(ECONOMIES.eu.cars.includes(k), `eu: ${k}`);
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
  const w = little('gb', 1, ['cattlefarm', 'hopgarden']);
  assert.ok(catchment(w, 9, 12, 2).demand.has('fertiliser'));
  assert.ok(!catchment(little('us', 1, ['cattlefarm']), 8, 12, 1).demand.has('fertiliser'), 'not in America');
  const g = createGame({ seed: 'chains' });
  g.world.economy = 'gb';
  const c = g.world.cities[0];
  const near = addIndustry(g.world, 'cattlefarm', c.x + 1, c.y), far = addIndustry(g.world, 'hopgarden', c.x + 2, c.y + 2);
  const s = placeStation(g, c.x, c.y).station;
  assert.ok(s.demand.has('fertiliser'));
  for (let k = 0; k < 12; k++) convertDelivery(g, s, 'fertiliser');
  assert.equal(near.fed, 12);
  assert.ok(!far.fed);
  assert.equal(s.waiting.fertiliser ?? 0, 0, 'used up, not waiting');
  growIndustries({ ...g, announce: () => {} });
  assert.equal(near.level, 2, 'expands');
  assert.equal(near.fed, 0, 'counted afresh each year');
});

test('different kinds of mill that take the same cargo share each load equally: what it makes, and the growth', () => {
  const g = createGame({ seed: 'chains' });
  g.world.economy = 'gb';
  const c = g.world.cities[0];
  // chemicals: goods at a factory, fertiliser at a fertiliser works; the nearer factory gets the factories' share
  const works = addIndustry(g.world, 'fertiliserworks', c.x + 2, c.y + 2);
  const far = addIndustry(g.world, 'factory', c.x - 2, c.y - 2), near = addIndustry(g.world, 'factory', c.x + 1, c.y);
  const s = placeStation(g, c.x, c.y).station;
  for (let k = 0; k < 4; k++) assert.ok(convertDelivery(g, s, 'chemicals'));
  assert.equal(s.waiting.goods, 2);
  assert.equal(s.waiting.fertiliser, 2);
  assert.equal(near.carried, 2);
  assert.equal(works.carried, 2);
  assert.equal(far.carried, 0);
});
