// The Netherlands of 1839, at 2 km a square: the Zuiderzee open sea, the Haarlemmermeer a lake, the Delta open;
// Amsterdam to Haarlem (the first Dutch railway, 1839) over land; the islands of Zeeland and the Wadden islands by
// sea only; the Ruhr, Aachen, South Limburg and Liège for coal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateNL, NL } from '../src/maps/nl.js';
import { mapFrame } from '../src/maps/real.js';
import { T, isWater } from '../src/world.js';
import { SCENARIOS, createGame } from '../src/game.js';
import { rivalRoster } from '../src/rivals.js';
import { tileIndex, tileIndexOf, tileXY } from '../src/grid.js';

const world = generateNL();
const frame = mapFrame(NL);
const at = (lat, lon) => { const tile = frame.latLonToTile(lat, lon); return world.terrain[tileIndexOf(world, tile)]; };
const town = name => { const city = world.cities.find(candidate => candidate.name === name); assert.ok(city, name); return city; };
function reach(from, to) {
  const seen = new Uint8Array(world.w * world.h), goal = tileIndexOf(world, to), todo = [tileIndexOf(world, from)];
  seen[todo[0]] = 1;
  while (todo.length) {
    const i = todo.pop();
    if (i === goal) return true;
    const [x, y] = tileXY(world, i);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy, j = tileIndex(world, nx, ny);
      if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h || seen[j] || isWater(world.terrain[j])) continue;
      seen[j] = 1; todo.push(j);
    }
  }
  return false;
}

// the country's farthest points: Cadzand (west), Vaals (south), Bad Nieuweschans (east), Rottumerplaat (north)
const EDGES = { west: 3.358, south: 50.75, east: 7.228, north: 53.555 };
test('2 km a square, no more than the Netherlands: the box just around the country', () => {
  const box = NL.bbox;
  assert.ok(box.west < EDGES.west && box.south < EDGES.south && box.east > EDGES.east && box.north > EDGES.north, 'all of it on the map');
  assert.ok(EDGES.west - box.west < 0.06 && EDGES.south - box.south < 0.04 && box.east - EDGES.east < 0.06 && box.north - EDGES.north < 0.04, 'a square or so to spare');
  assert.ok(world.w < 140 && world.h < 165, `${world.w}×${world.h}`);
  for (const name of ['Amsterdam', 'Rotterdam', 'Groningen', 'Den Burg', 'Sluis', 'Kerkrade', 'Winschoten', 'Appingedam', 'Maastricht', 'Antwerpen', 'Emden'])
    assert.ok(!isWater(world.terrain[tileIndexOf(world, town(name))]), `${name} on land`);
  for (const name of ['Ostend', 'Bruges', 'Liège', 'Verviers', 'Münster', 'Iserlohn', 'Leer', 'Papenburg'])
    assert.equal(world.cities.find(city => city.name === name), undefined, `${name}: off the map`);
});

test('nothing off the map is pushed onto its edge', () => {
  const box = NL.bbox, inside = ([lat, lon]) => lat > box.south && lat < box.north && lon > box.west && lon < box.east;
  for (const [name, lat, lon] of NL.cities) assert.ok(inside([lat, lon]), name);
  for (const point of [...NL.coal, ...NL.iron]) assert.ok(inside(point), String(point));
});

test('Belgian and German towns go by their Dutch names: Antwerpen, Gent, Brussel, Keulen, Aken, Kleef, Emmerik, Gulik', () => {
  const names = new Set(world.cities.map(city => city.name));
  for (const name of ['Antwerpen', 'Gent', 'Brussel', 'Keulen', 'Aken', 'Kleef', 'Emmerik', 'Gulik', 'Mechelen', 'Leuven', 'Düsseldorf'])
    assert.ok(names.has(name), name);
  for (const name of ['Antwerp', 'Ghent', 'Brussels', 'Cologne', 'Aachen', 'Kleve', 'Emmerich', 'Jülich']) assert.ok(!names.has(name), name);
  const works = new Set(generateNL().industries.map(industry => industry.name));
  assert.ok(works.has('Antwerpen Port') && works.has('Gent Textile Mill'), 'and the industries named for them');
  assert.ok(![...works].some(name => /Antwerp |Ghent|Brussels|Aachen|Cologne/.test(name)), [...works].filter(name => /Antwerp |Ghent|Brussels|Aachen|Cologne/.test(name)).join());
});

test('the sea of 1839: the Zuiderzee, with no Afsluitdijk, Flevoland, Noordoostpolder or Wieringermeer', () => {
  for (const [where, lat, lon] of [['Flevoland', 52.45, 5.45], ['Noordoostpolder', 52.72, 5.75], ['Wieringermeer', 52.83, 5.02],
    ['the Afsluitdijk', 53.0, 5.17], ['the IJ', 52.4, 4.82], ['the Haringvliet', 51.79, 4.22], ['the Hollandsch Diep', 51.71, 4.58],
    ['the Grevelingen', 51.735, 3.98]])
    assert.equal(at(lat, lon), T.OCEAN, where);
  assert.equal(at(52.29, 4.68), T.LAKE, 'the Haarlemmermeer');
});

test('Amsterdam to Haarlem over land; Zeeland and the Wadden islands by sea only', () => {
  assert.ok(reach(town('Amsterdam'), town('Haarlem')));
  assert.ok(reach(town('Rotterdam'), town('Antwerpen')) && reach(town('Amsterdam'), town('Groningen')));
  for (const island of ['Middelburg', 'Zierikzee', 'Goes', 'Den Burg', 'Middelharnis'])
    assert.equal(reach(town(island), town('Rotterdam')), false, `${island}: an island`);
  assert.equal(reach(town('Middelburg'), town('Goes')), false, 'Walcheren and Zuid-Beveland: the Sloe between them');
});

test('coal in the Ruhr, at Aachen and Kerkrade; ironworks', () => {
  const near = (type, lat, lon, radius = 6) => { const tile = frame.latLonToTile(lat, lon); return world.industries.some(industry => industry.type === type && Math.hypot(industry.x - tile.x, industry.y - tile.y) <= radius); };
  assert.ok(near('coalmine', 51.43, 7.15, 15), 'the Ruhr');
  assert.ok(near('coalmine', 50.83, 6.1, 10), 'Aachen and Kerkrade');
  assert.ok(world.industries.some(industry => industry.type === 'steelmill'), 'ironworks');
  assert.ok(world.industries.filter(industry => industry.type === 'cattlefarm').length >= 30);
});

test('a game on it: 1839, in guilders', () => {
  assert.equal(SCENARIOS.nl.startYear, 1839);
  assert.equal(SCENARIOS.nl.currency, 'ƒ');
  const game = createGame({ map: 'nl', vary: 'abc' });
  assert.equal(game.date.year, 1839);
  assert.deepEqual(game.worldSpec, { map: 'nl', vary: 'abc' });
  assert.equal(game.world.w, world.w, 'the map just around the country');
  assert.match(rivalRoster(game)[0].name, /Hollandsche/, 'Dutch rivals');
});

test('the rivers that rise off the map flow on it: the Rhine by Cologne, the Scheldt by Ghent, the Maas to the Amer', () => {
  const river = (lat, lon, radius = 2) => { const tile = frame.latLonToTile(lat, lon); for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) if (world.river[tileIndex(world, tile.x + dx, tile.y + dy)]) return true; return false; };
  assert.ok(river(50.94, 6.97), 'the Rhine at Cologne');
  assert.ok(river(51.05, 3.73), 'the Scheldt at Ghent');
  assert.ok(river(51.7, 4.75), 'the Amer');
});
