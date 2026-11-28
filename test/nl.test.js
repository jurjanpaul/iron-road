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

const w = generateNL({ islets: true, straits: true });
const frame = mapFrame(NL);
const at = (lat, lon) => { const t = frame.latLonToTile(lat, lon); return w.terrain[t.y * w.w + t.x]; };
const town = name => { const c = w.cities.find(c => c.name === name); assert.ok(c, name); return c; };
function reach(a, b) {
  const seen = new Uint8Array(w.w * w.h), goal = b.y * w.w + b.x, todo = [a.y * w.w + a.x];
  seen[todo[0]] = 1;
  while (todo.length) {
    const i = todo.pop();
    if (i === goal) return true;
    const x = i % w.w, y = Math.floor(i / w.w);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy, j = ny * w.w + nx;
      if (nx < 0 || ny < 0 || nx >= w.w || ny >= w.h || seen[j] || isWater(w.terrain[j])) continue;
      seen[j] = 1; todo.push(j);
    }
  }
  return false;
}

test('2 km a square: from Ostend to Emden, from the Wadden islands to Cologne', () => {
  assert.ok(w.w > 160 && w.w < 175 && w.h > 165 && w.h < 180, `${w.w}×${w.h}`);
  for (const name of ['Amsterdam', 'Rotterdam', 'Antwerp', 'Brussels', 'Ostend', 'Emden', 'Cologne', 'Essen', 'Liège', 'Groningen', 'Den Burg'])
    assert.ok(!isWater(w.terrain[town(name).y * w.w + town(name).x]), `${name} on land`);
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
  assert.ok(reach(town('Rotterdam'), town('Antwerp')) && reach(town('Amsterdam'), town('Cologne')));
  for (const island of ['Middelburg', 'Zierikzee', 'Goes', 'Den Burg', 'Middelharnis'])
    assert.equal(reach(town(island), town('Rotterdam')), false, `${island}: an island`);
  assert.equal(reach(town('Middelburg'), town('Goes')), false, 'Walcheren and Zuid-Beveland: the Sloe between them');
});

test('coal in the Ruhr, at Aachen, Kerkrade and Liège; ironworks', () => {
  const near = (type, lat, lon, r = 6) => { const t = frame.latLonToTile(lat, lon); return w.industries.some(i => i.type === type && Math.hypot(i.x - t.x, i.y - t.y) <= r); };
  assert.ok(near('coalmine', 51.43, 7.15, 15), 'the Ruhr');
  assert.ok(near('coalmine', 50.83, 6.1, 10), 'Aachen and Kerkrade');
  assert.ok(near('coalmine', 50.62, 5.55), 'Liège');
  assert.ok(near('steelmill', 50.605, 5.5), 'Seraing');
  assert.ok(w.industries.filter(i => i.type === 'farm').length >= 30);
});

test('a game on it: 1839, in guilders', () => {
  assert.equal(SCENARIOS.nl.startYear, 1839);
  assert.equal(SCENARIOS.nl.currency, 'ƒ');
  const g = createGame({ map: 'nl', vary: 'abc' });
  assert.equal(g.date.year, 1839);
  assert.deepEqual(g.worldSpec, { map: 'nl', vary: 'abc', islets: true, straits: true });
  assert.match(rivalRoster(g)[0].name, /Hollandsche/, 'Dutch rivals');
});

test('the rivers that rise off the map flow on it: the Rhine by Cologne, the Scheldt by Ghent, the Maas to the Amer', () => {
  const river = (lat, lon, r = 2) => { const t = frame.latLonToTile(lat, lon); for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (w.river[(t.y + dy) * w.w + t.x + dx]) return true; return false; };
  assert.ok(river(50.94, 6.97), 'the Rhine at Cologne');
  assert.ok(river(51.05, 3.73), 'the Scheldt at Ghent');
  assert.ok(river(51.7, 4.75), 'the Amer');
});
