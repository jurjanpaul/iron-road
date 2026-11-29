// The industries of each region on its map, at their real sites (new games since December 2026; saved games keep
// the industries they were played with).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, worldFor, advance } from '../src/game.js';
import { ECONOMIES, INDUSTRY } from '../src/economy.js';
import { mapFrame } from '../src/maps/real.js';
import { GB } from '../src/maps/gb.js';
import { NL_SNUG } from '../src/maps/nl.js';
import { US } from '../src/maps/us.js';
import { EU } from '../src/maps/eu.js';
import { openIndustries } from '../src/growth.js';

const games = Object.fromEntries(['gb', 'nl', 'us', 'eu'].map(m => [m, createGame({ map: m })]));
const open = (w, ind) => w.industryAt[ind.y * w.w + ind.x] === ind.id;
// an industry of this type within `r` squares of the real place
function near(map, def, type, lat, lon, r = 3) {
  const w = games[map].world, t = mapFrame(def).latLonToTile(lat, lon);
  return w.industries.some(i => i.type === type && Math.max(Math.abs(i.x - t.x), Math.abs(i.y - t.y)) <= r);
}

test('a new game on a real map has its region\'s economy and every one of its industries', () => {
  for (const [map, g] of Object.entries(games)) {
    assert.equal(g.world.economy, map);
    assert.equal(g.worldSpec.chains, true);
    const types = new Set(g.world.industries.map(i => i.type));
    for (const t of ECONOMIES[map].industries) assert.ok(types.has(t), `${map}: ${t}`);
    for (const t of types) assert.ok(ECONOMIES[map].industries.includes(t), `${map}: no ${t}`);
  }
});

test('games saved before keep their map\'s first industries: coal mines, farms and steel mills', () => {
  const w = worldFor({ map: 'gb', vary: 'chains', islets: true, straits: true });
  assert.equal(w.economy, undefined);
  assert.deepEqual([...new Set(w.industries.map(i => i.type))].sort(), ['coalmine', 'farm', 'steelmill']);
});

test('Great Britain: Lancashire cotton through Liverpool, Yorkshire wool, Kentish hops for Burton, Cheshire salt for Widnes', () => {
  assert.ok(near('gb', GB, 'harbour', 53.41, -3.0), 'Liverpool');
  assert.ok(near('gb', GB, 'textilemill', 53.48, -2.24), 'Manchester');
  assert.ok(near('gb', GB, 'textilemill', 53.79, -1.75), 'Bradford');
  assert.ok(near('gb', GB, 'hopgarden', 51.22, 0.45), 'Kent');
  assert.ok(near('gb', GB, 'brewery', 52.80, -1.63), 'Burton');
  assert.ok(near('gb', GB, 'saltworks', 53.26, -2.52), 'Northwich');
  assert.ok(near('gb', GB, 'chemicalworks', 53.36, -2.73), 'Widnes');
  assert.ok(near('gb', GB, 'factory', 52.48, -1.89), 'Birmingham');
});

test('the Netherlands: Schiedam jenever from Groningen grain, Frisian dairy, Twente cotton, Drenthe peat', () => {
  assert.ok(near('nl', NL_SNUG, 'distillery', 51.92, 4.40), 'Schiedam');
  assert.ok(near('nl', NL_SNUG, 'grainfarm', 53.35, 6.60), 'Groningen');
  assert.ok(near('nl', NL_SNUG, 'dairy', 53.10, 5.80), 'Friesland');
  assert.ok(near('nl', NL_SNUG, 'harbour', 51.91, 4.48), 'Rotterdam');
  assert.ok(near('nl', NL_SNUG, 'textilemill', 52.22, 6.89), 'Enschede');
  assert.ok(near('nl', NL_SNUG, 'textilemill', 51.56, 5.08), 'Tilburg');
  assert.ok(near('nl', NL_SNUG, 'peatbog', 52.99, 6.95), 'Stadskanaal');
});

test('the eastern United States: Lowell\'s mills on southern cotton, paper in the Berkshires, oil in Pennsylvania', () => {
  assert.ok(near('us', US, 'harbour', 32.78, -79.93), 'Charleston');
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
  for (const [map, { world: w }] of Object.entries(games)) {
    const seen = new Set();
    for (const i of w.industries) {
      const k = i.y * w.w + i.x;
      assert.ok(!seen.has(k), `${map}: ${i.name} shares its square`);
      seen.add(k);
      assert.ok(w.terrain[k] > 1, `${map}: ${i.name} on land`);
      assert.match(i.name, / (Port|Textile Mill|Brewery|Hop Garden|Salt Works|Chemical Works|Factory|Sheep Farm|Grain Farm|Dairy Farm|Distillery|Peat Bog|Vineyard|Winery|Stockyard|Paper Mill|Forest|Oil Well|Refinery|Coal Mine|Farm|Steel Mill|Fertiliser Works)( No\. \d+)?$/);
    }
  }
});

test('oil is struck in Pennsylvania in 1859: wells and refineries open then, with the news', () => {
  const g = createGame({ map: 'us' });
  const oil = g.world.industries.filter(i => INDUSTRY[i.type].supply.oil || i.type === 'refinery');
  assert.ok(oil.length >= 6);
  assert.ok(oil.every(i => i.opens === 1859 && !open(g.world, i)), 'not yet in 1830');
  assert.ok(g.world.industries.filter(i => !i.opens).every(i => open(g.world, i)));
  g.date.year = 1858;
  assert.deepEqual(openIndustries(g), []);
  g.date.year = 1859;
  const opened = openIndustries(g);
  assert.equal(opened.length, oil.length);
  assert.ok(oil.every(i => open(g.world, i)));
  assert.deepEqual(g.events.filter(e => e.kind === 'industry').map(e => e.id).sort(), oil.map(i => i.id).sort(), 'the map is told');
  assert.ok(g.news.some(n => /oil/i.test(n.headline)), g.news.map(n => n.headline).join('; '));
  assert.deepEqual(openIndustries(g), [], 'once');
});

test('a town grown over a well\'s site before 1859: the well opens on the nearest free square', () => {
  const g = createGame({ map: 'us' });
  const well = g.world.industries.find(i => i.type === 'oilwell'), w = g.world, k = well.y * w.w + well.x;
  w.cityAt[k] = 0;
  g.date.year = 1859;
  openIndustries(g);
  assert.ok(open(w, well) && w.cityAt[well.y * w.w + well.x] < 0, 'moved');
  assert.ok(Math.max(Math.abs(well.x - k % w.w), Math.abs(well.y - Math.floor(k / w.w))) <= 2);
});

test('the years go by: the wells open on their own in a game played to 1860', () => {
  const g = createGame({ map: 'us' });
  g.date.year = 1858; g.date.month = 11;
  advance(g, 400);
  assert.ok(g.world.industries.filter(i => i.type === 'oilwell').every(i => open(g.world, i)));
});

test('with each game\'s variation, every industry of the region is still on the map', () => {
  for (const map of ['gb', 'nl']) for (let k = 0; k < 6; k++) {
    const w = worldFor({ map, vary: `v${k}`, islets: true, straits: true, snug: map === 'nl', chains: true });
    const types = new Set(w.industries.map(i => i.type));
    for (const t of ECONOMIES[map].industries) assert.ok(types.has(t), `${map} v${k}: ${t}`);
  }
});

test('industries are named for their real places, not the nearest town on the map', () => {
  const names = map => games[map].world.industries.map(i => i.name);
  for (const n of ['Oldham Textile Mill', 'Northwich Salt Works', 'Burton Brewery', 'Liverpool Port', 'Widnes Chemical Works']) assert.ok(names('gb').includes(n), n);
  for (const n of ['Schiedam Distillery', 'Schiedam Distillery No. 2', 'Enschede Textile Mill', 'Stadskanaal Peat Bog']) assert.ok(names('nl').includes(n), n);
  for (const n of ['Lowell Textile Mill', 'Holyoke Paper Mill', 'Titusville Oil Well']) assert.ok(names('us').includes(n), n);
  for (const n of ['Reims Winery', 'Pilsen Brewery', 'Saaz Hop Garden']) assert.ok(names('eu').includes(n), n);
});

test('fertiliser works at Deptford and Ipswich, Ludwigshafen and Antwerpen; chemicals in Europe; nitrate landed at Hamburg', () => {
  assert.ok(near('gb', GB, 'fertiliserworks', 51.48, -0.03), 'Deptford');
  assert.ok(near('gb', GB, 'fertiliserworks', 52.05, 1.16), 'Ipswich');
  assert.ok(near('eu', EU, 'chemicalworks', 49.49, 8.43), 'Ludwigshafen');
  assert.ok(near('eu', EU, 'saltworks', 51.86, 11.57), 'Stassfurt');
  assert.ok(near('eu', EU, 'harbour', 53.54, 9.97), 'Hamburg');
  assert.ok(near('nl', NL_SNUG, 'fertiliserworks', 51.23, 4.40), 'Antwerpen');
});

// the supplier each mill has beside it, where its region has one (American cotton came by ship)
const NEAR = { brewery: 'hopgarden', distillery: 'grainfarm', winery: 'vineyard', textilemill: 'sheepfarm', papermill: 'forest', stockyard: 'farm', chemicalworks: 'saltworks', steelmill: 'coalmine' };
test('every mill has a supplier of what it takes within reach of one station, as before the railways', () => {
  for (const [map, { world: w }] of Object.entries(games)) for (const mill of w.industries) {
    const near = NEAR[mill.type];
    if (!near || !ECONOMIES[map].industries.includes(near)) continue;
    const inputs = INDUSTRY[mill.type].demand.filter(k => ECONOMIES[map].cars.includes(k));
    const ok = w.industries.some(i => i !== mill && inputs.some(k => INDUSTRY[i.type].supply[k]) && Math.max(Math.abs(i.x - mill.x), Math.abs(i.y - mill.y)) <= 2);
    assert.ok(ok, `${map}: ${mill.name} has nothing to work with nearby`);
  }
});

test('a supplier placed beside a mill is named for the mill\'s place: Burton Hop Garden', () => {
  const names = games.gb.world.industries.map(i => i.name);
  assert.ok(names.includes('Burton Hop Garden'), names.filter(n => /Hop Garden/.test(n)).join(', '));
  assert.ok(games.nl.world.industries.some(i => i.name === 'Schiedam Grain Farm'));
});
