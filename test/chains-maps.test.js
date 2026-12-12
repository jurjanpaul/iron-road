// The industries of each region on its map, at their real sites.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, worldFor, advance } from '../src/game.js';
import { ECONOMIES, INDUSTRY, yieldsOf } from '../src/economy.js';
import { mapFrame } from '../src/maps/real.js';
import { GB } from '../src/maps/gb.js';
import { NL } from '../src/maps/nl.js';
import { US } from '../src/maps/us.js';
import { EU } from '../src/maps/eu.js';
import { openIndustries } from '../src/growth.js';
import { tileIndexOf, tileXY } from '../src/grid.js';

const games = Object.fromEntries(['gb', 'nl', 'us', 'eu'].map(map => [map, createGame({ map })]));
const open = (world, ind) => world.industryAt[tileIndexOf(world, ind)] === ind.id;
// an industry of this type within `radius` squares of the real place
function near(map, def, type, lat, lon, radius = 3) {
  const world = games[map].world, tile = mapFrame(def).latLonToTile(lat, lon);
  return world.industries.some(industry => industry.type === type && Math.max(Math.abs(industry.x - tile.x), Math.abs(industry.y - tile.y)) <= radius);
}

test('a new game on a real map has its region\'s economy and every one of its industries', () => {
  for (const [map, game] of Object.entries(games)) {
    assert.equal(game.world.economy, map);
    const types = new Set(game.world.industries.map(industry => industry.type));
    for (const type of ECONOMIES[map].industries) assert.ok(types.has(type), `${map}: ${type}`);
    for (const type of types) assert.ok(ECONOMIES[map].industries.includes(type), `${map}: no ${type}`);
  }
});

test('Great Britain: Lancashire cotton through Liverpool, Yorkshire wool, Kentish hops for Burton, Cheshire salt for Widnes', () => {
  assert.ok(near('gb', GB, 'port', 53.41, -3.0), 'Liverpool');
  assert.ok(near('gb', GB, 'textilemill', 53.48, -2.24), 'Manchester');
  assert.ok(near('gb', GB, 'textilemill', 53.79, -1.75), 'Bradford');
  assert.ok(near('gb', GB, 'hopgarden', 51.22, 0.45), 'Kent');
  assert.ok(near('gb', GB, 'brewery', 52.80, -1.63), 'Burton');
  assert.ok(near('gb', GB, 'saltworks', 53.26, -2.52), 'Northwich');
  assert.ok(near('gb', GB, 'chemicalworks', 53.36, -2.73), 'Widnes');
  assert.ok(near('gb', GB, 'factory', 52.48, -1.89), 'Birmingham');
});

test('the Netherlands: Schiedam jenever from Groningen grain, Frisian dairy, Twente cotton, Drenthe peat', () => {
  assert.ok(near('nl', NL, 'distillery', 51.92, 4.40), 'Schiedam');
  assert.ok(near('nl', NL, 'grainfarm', 53.35, 6.60), 'Groningen');
  assert.ok(near('nl', NL, 'dairy', 53.10, 5.80), 'Friesland');
  assert.ok(near('nl', NL, 'port', 51.91, 4.48), 'Rotterdam');
  assert.ok(near('nl', NL, 'textilemill', 52.22, 6.89), 'Enschede');
  assert.ok(near('nl', NL, 'textilemill', 51.56, 5.08), 'Tilburg');
  assert.ok(near('nl', NL, 'peatbog', 52.99, 6.95), 'Stadskanaal');
});

test('the eastern United States: Lowell\'s mills on southern cotton, paper in the Berkshires, oil in Pennsylvania', () => {
  assert.ok(near('us', US, 'port', 32.78, -79.93), 'Charleston');
  assert.ok(near('us', US, 'textilemill', 42.64, -71.32), 'Lowell');
  assert.ok(near('us', US, 'papermill', 42.20, -72.62), 'Holyoke');
  assert.ok(near('us', US, 'stockyard', 39.12, -84.53), 'Cincinnati');
  assert.ok(near('us', US, 'oilwell', 41.63, -79.67), 'Titusville');
  assert.ok(near('us', US, 'refinery', 40.47, -79.95), 'Pittsburgh');
});

test('Europe: the wine of Bordeaux and Champagne, Bohemian hops for Pilsen, the wool of the Meseta for Lille', () => {
  assert.ok(near('eu', EU, 'vineyard', 44.90, -0.30), 'Bordeaux');
  assert.ok(near('eu', EU, 'winery', 49.26, 4.03), 'Reims');
  assert.ok(near('eu', EU, 'hopgarden', 50.33, 13.55), 'Žatec');
  assert.ok(near('eu', EU, 'brewery', 49.75, 13.38), 'Plzeň');
  assert.ok(near('eu', EU, 'sheepfarm', 40.50, -4.50, 4), 'Meseta');
  assert.ok(near('eu', EU, 'textilemill', 50.69, 3.18), 'Lille');
});

test('every industry is on dry land, on a square of its own, and named for its town', () => {
  for (const [map, { world }] of Object.entries(games)) {
    const seen = new Set();
    for (const industry of world.industries) {
      const k = tileIndexOf(world, industry);
      assert.ok(!seen.has(k), `${map}: ${industry.name} shares its square`);
      seen.add(k);
      assert.ok(world.terrain[k] > 1, `${map}: ${industry.name} on land`);
      assert.match(industry.name, / (Port|Textile Mill|Brewery|Hop Garden|Salt Works|Chemical Works|Factory|Sheep Farm|Grain Farm|Dairy Farm|Distillery|Peat Bog|Vineyard|Winery|Stockyard|Paper Mill|Forest|Oil Well|Refinery|Coal Mine|Farm|Steel Mill|Fertiliser Works)( No\. \d+)?$/);
    }
  }
});

test('oil is struck in Pennsylvania in 1859: wells and refineries open then, with the news', () => {
  const game = createGame({ map: 'us' });
  const oil = game.world.industries.filter(industry => yieldsOf(industry.type).oil || industry.type === 'refinery');
  assert.ok(oil.length >= 6);
  assert.ok(oil.every(industry => industry.opens === 1859 && !open(game.world, industry)), 'not yet in 1830');
  assert.ok(game.world.industries.filter(industry => !industry.opens).every(industry => open(game.world, industry)));
  game.date.year = 1858;
  assert.deepEqual(openIndustries(game), []);
  game.date.year = 1859;
  const opened = openIndustries(game);
  assert.equal(opened.length, oil.length);
  assert.ok(oil.every(industry => open(game.world, industry)));
  assert.deepEqual(game.events.filter(event => event.kind === 'industry').map(event => event.id).sort(), oil.map(industry => industry.id).sort(), 'the map is told');
  assert.ok(game.news.some(item => /oil/i.test(item.headline)), game.news.map(item => item.headline).join('; '));
  assert.deepEqual(openIndustries(game), [], 'once');
});

test('a town grown over a well\'s site before 1859: the well opens on the nearest free square', () => {
  const game = createGame({ map: 'us' });
  const well = game.world.industries.find(industry => industry.type === 'oilwell'), world = game.world, k = tileIndexOf(world, well);
  world.cityAt[k] = 0;
  game.date.year = 1859;
  openIndustries(game);
  assert.ok(open(world, well) && world.cityAt[tileIndexOf(world, well)] < 0, 'moved');
  const [kx, ky] = tileXY(world, k);
  assert.ok(Math.max(Math.abs(well.x - kx), Math.abs(well.y - ky)) <= 2);
});

test('the years go by: the wells open on their own in a game played to 1860', () => {
  const game = createGame({ map: 'us' });
  game.date.year = 1858; game.date.month = 11;
  advance(game, 400);
  assert.ok(game.world.industries.filter(industry => industry.type === 'oilwell').every(industry => open(game.world, industry)));
});

test('with each game\'s variation, every industry of the region is still on the map', () => {
  for (const map of ['gb', 'nl']) for (let k = 0; k < 6; k++) {
    const world = worldFor({ map, vary: `v${k}` });
    const types = new Set(world.industries.map(industry => industry.type));
    for (const type of ECONOMIES[map].industries) assert.ok(types.has(type), `${map} v${k}: ${type}`);
  }
});

test('industries are named for their real places, not the nearest town on the map', () => {
  const names = map => games[map].world.industries.map(industry => industry.name);
  for (const name of ['Oldham Textile Mill', 'Northwich Salt Works', 'Burton Brewery', 'Liverpool Port', 'Widnes Chemical Works']) assert.ok(names('gb').includes(name), name);
  for (const name of ['Schiedam Distillery', 'Schiedam Distillery No. 2', 'Enschede Textile Mill', 'Stadskanaal Peat Bog']) assert.ok(names('nl').includes(name), name);
  for (const name of ['Lowell Textile Mill', 'Holyoke Paper Mill', 'Titusville Oil Well']) assert.ok(names('us').includes(name), name);
  for (const name of ['Reims Winery', 'Pilsen Brewery', 'Saaz Hop Garden']) assert.ok(names('eu').includes(name), name);
});

test('fertiliser works at Deptford and Ipswich, Ludwigshafen and Antwerpen; chemicals in Europe; nitrate landed at Hamburg', () => {
  assert.ok(near('gb', GB, 'fertiliserworks', 51.48, -0.03), 'Deptford');
  assert.ok(near('gb', GB, 'fertiliserworks', 52.05, 1.16), 'Ipswich');
  assert.ok(near('eu', EU, 'chemicalworks', 49.49, 8.43), 'Ludwigshafen');
  assert.ok(near('eu', EU, 'saltworks', 51.86, 11.57), 'Stassfurt');
  assert.ok(near('eu', EU, 'port', 53.54, 9.97), 'Hamburg');
  assert.ok(near('nl', NL, 'fertiliserworks', 51.23, 4.40), 'Antwerpen');
});

// the supplier each mill has beside it, where its region has one (American cotton came by ship)
const NEAR = { brewery: 'hopgarden', distillery: 'grainfarm', winery: 'vineyard', textilemill: 'sheepfarm', papermill: 'forest', stockyard: 'cattlefarm', chemicalworks: 'saltworks', steelmill: 'coalmine' };
test('every mill has a supplier of what it takes within reach of one station, as before the railways', () => {
  for (const [map, { world }] of Object.entries(games)) for (const mill of world.industries) {
    const near = NEAR[mill.type];
    if (!near || !ECONOMIES[map].industries.includes(near)) continue;
    const inputs = INDUSTRY[mill.type].takes.filter(cargo => ECONOMIES[map].cars.includes(cargo));
    const ok = world.industries.some(industry => industry !== mill && inputs.some(cargo => yieldsOf(industry.type)[cargo]) && Math.max(Math.abs(industry.x - mill.x), Math.abs(industry.y - mill.y)) <= 2);
    assert.ok(ok, `${map}: ${mill.name} has nothing to work with nearby`);
  }
});

test('a supplier placed beside a mill is named for the mill\'s place: Burton Hop Garden', () => {
  const names = games.gb.world.industries.map(industry => industry.name);
  assert.ok(names.includes('Burton Hop Garden'), names.filter(name => /Hop Garden/.test(name)).join(', '));
  assert.ok(games.nl.world.industries.some(industry => industry.name === 'Schiedam Grain Farm'));
});
