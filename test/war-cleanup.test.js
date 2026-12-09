// After a lost rate war the loser's track around the lost station is cleared thoroughly, so it is not in the winner's
// way: in each of the loser's networks that was joined to the station, only what lies on a fastest way (as trains run) between two of
// its remaining stations stays. Spurs, loops and dead ends near the station go; its other networks are left alone.
// (As on the screenshot: a rival's lines meeting at Edinburgh, with a loop and a dead-end branch near the station,
// lost to you, coming in from Berwick.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, placeStation, layTrack, advance } from '../src/game.js';
import { findBuildPath, findTrainPath } from '../src/track.js';
import { addRival } from '../src/rivals.js';
import { tileIndex, tileIndexOf, tileXY } from '../src/grid.js';
import { DIRS } from '../src/dirs.js';
import { NO_OWNER, YOU } from '../src/world.js';
import { GRADE_FACTOR } from '../src/rules.js';

function edinburgh() {
  const g = createGame({ map: 'gb', vary: 'war' }), w = g.world;
  const city = n => w.cities.find(c => c.name === n);
  const st = (c, owner) => { for (let r = 0; r < 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const s = placeStation(g, c.x + dx, c.y + dy, owner); if (s.ok) return s.station; } throw new Error(`no site near ${c.name}`); };
  const r = addRival(g, { cash: 1e8 });
  const lay = (a, b, opts = {}) => { const p = findBuildPath(w, a, b, r.id, { reuse: true, ...opts }); assert.ok(p, `a way from ${a.name ?? JSON.stringify(a)} to ${b.name ?? JSON.stringify(b)}`); assert.ok(layTrack(g, p, r.id).ok); };
  // its lines from Edinburgh to Glasgow, Perth and Dumfries
  const E = st(city('Edinburgh'), r.id);
  lay(E, city('Glasgow')); const G = st(city('Glasgow'), r.id);
  lay(E, city('Perth')); const P = st(city('Perth'), r.id);
  lay(E, city('Dumfries')); const D = st(city('Dumfries'), r.id);
  // the triangles west of Edinburgh: Glasgow to Perth and to Dumfries without going through it
  lay(G, P); lay(G, D);
  // a second line south out of Edinburgh, joining the Dumfries line: a loop; and a dead-end branch to the north-east
  lay(E, { x: 34, y: 57 }, { reuse: false });
  const spur = [{ x: 40, y: 48 }, { x: 40, y: 49 }, { x: 41, y: 50 }, { x: 39, y: 47 }].find(t => findBuildPath(w, E, t, r.id, { reuse: true }));
  lay(E, spur);
  // and a network of its own far away, with a branch to nowhere: not to be touched
  const mine = g.stations.filter(s => s.owner === r.id); mine.forEach(s => (s.owner = -9)); // (a first station of a new network: anywhere)
  const L = st(city('London'), r.id); mine.forEach(s => (s.owner = r.id));
  lay(L, city('Reading')); const R = st(city('Reading'), r.id);
  lay(L, { x: L.x + 4, y: L.y - 5 });
  // your line into its Edinburgh station, from Berwick: a rate war
  g.cash = 1e8;
  const B = st(city('Berwick'), YOU);
  const war = layTrack(g, findBuildPath(w, B, E, YOU), YOU);
  assert.ok(war.rateWar, 'a rate war over Edinburgh');
  r.cash = 0; // (no more building of its own meanwhile)
  return { g, w, r, E, G, P, D, L, R, spur };
}

// the owner's track as links: "i>j" for each link from square i to square j (both ways)
const links = (w, owner, squares = null) => {
  const out = new Set();
  w.track.forEach((bits, i) => {
    if (!bits || (squares && !squares.has(i))) return;
    const [x, y] = tileXY(w, i);
    for (let d = 0; d < 8; d++) if (bits & (1 << d)) {
      const j = tileIndex(w, x + DIRS[d][0], y + DIRS[d][1]), plain = w.stationAt[i] < 0 ? i : j; // (a link belongs to its plain end)
      if (w.trackOwner[plain] === owner) out.add(`${i}>${j}`);
    }
  });
  return out;
};
// the owner's squares joined (by its own track) to `from`
const network = (w, owner, from) => {
  const seen = new Set([from]), todo = [from];
  while (todo.length) {
    const i = todo.pop(), [x, y] = tileXY(w, i);
    for (let d = 0; d < 8; d++) if (w.track[i] & (1 << d)) {
      const j = tileIndex(w, x + DIRS[d][0], y + DIRS[d][1]);
      if (!seen.has(j) && w.trackOwner[j] === owner) { seen.add(j); todo.push(j); }
    }
  }
  return seen;
};
// how long a way takes, in squares on the flat (hills and mountains slow a train down: rules.js GRADE_FACTOR)
const time = (w, path) => path ? path.slice(1).reduce((t, [x, y], k) => t + Math.hypot(x - path[k][0], y - path[k][1]) / (GRADE_FACTOR[w.terrain[tileIndex(w, x, y)]] ?? 1), 0) : NaN;
const pathLinks = path => path.slice(1).flatMap(([x, y], k) => { const [px, py] = path[k]; return [`${py}|${px}>${y}|${x}`, `${y}|${x}>${py}|${px}`]; });
const lose = (g, E) => {
  const war = g.rateWars.find(x => x.stations[1] === E.id);
  war.score = [1e6, 0]; war.months = 11; // a year in, and you have done far better
  for (let k = 0; k < 3 && g.rateWars.includes(war); k++) advance(g, 31);
  assert.ok(!g.rateWars.includes(war), 'the war is over');
};

test('a lost station: the loser keeps only its fastest ways between its remaining stations there', () => {
  const { g, w, r, E, G, P, D, L, R, spur } = edinburgh();
  const kept = [[G, P], [G, D], [P, D]];
  // what the fastest ways would be once Edinburgh is no longer its: they must not get any slower
  const e = tileIndexOf(w, E);
  E.owner = YOU; w.trackOwner[e] = YOU;
  const before = kept.map(([a, b]) => time(w, findTrainPath(w, a, b, r.id)));
  E.owner = r.id; w.trackOwner[e] = r.id;
  assert.ok(before.every(n => n > 0), `ways between its stations without Edinburgh (${before})`);
  const there = links(w, r.id);
  assert.ok(w.trackOwner[tileIndexOf(w, spur)] === r.id, 'the dead-end branch is there');
  const far = { links: links(w, r.id, network(w, r.id, tileIndexOf(w, L))), owners: [...network(w, r.id, tileIndexOf(w, L))] };
  const yours = links(w, YOU);

  lose(g, E);
  assert.equal(E.owner, YOU, 'Edinburgh is yours');
  // nothing of its own still leads into Edinburgh
  const [ex, ey] = tileXY(w, e);
  for (let d = 0; d < 8; d++) if (w.track[e] & (1 << d)) assert.notEqual(w.trackOwner[tileIndex(w, ex + DIRS[d][0], ey + DIRS[d][1])], r.id, 'no line of the loser into Edinburgh');
  // every piece of its track left there is on a fastest way between two of its stations, and those ways are as fast
  const squares = new Set([G, P, D].flatMap(s => [...network(w, r.id, tileIndexOf(w, s))]));
  const left = links(w, r.id, squares);
  const used = new Set();
  kept.forEach(([a, b], k) => {
    const path = findTrainPath(w, a, b, r.id);
    assert.ok(path, `${a.name} still reaches ${b.name}`);
    assert.ok(Math.abs(time(w, path) - before[k]) < 1e-9, `${a.name} to ${b.name} as fast as before (${time(w, path)} vs ${before[k]})`);
    for (const l of pathLinks(path)) used.add(l.split('>').map(t => { const [y, x] = t.split('|'); return tileIndex(w, +x, +y); }).join('>'));
  });
  const extra = [...left].filter(l => !used.has(l));
  assert.deepEqual(extra, [], 'no spurs, loops or dead ends left');
  for (const i of squares) assert.ok(w.stationAt[i] >= 0 || [...used].some(l => l.startsWith(`${i}>`)), `square ${tileXY(w, i)} on a way`);
  assert.equal(w.trackOwner[tileIndexOf(w, spur)], NO_OWNER, 'the dead-end branch is gone');
  assert.ok(left.size < [...there].filter(l => !far.links.has(l)).length, 'some of it went');
  // its far network as it was; your track as it was
  assert.deepEqual(links(w, r.id, network(w, r.id, tileIndexOf(w, L))), far.links, 'its London network untouched');
  assert.ok(far.owners.every(i => w.trackOwner[i] === r.id));
  assert.ok(findTrainPath(w, L, R, r.id));
  for (const l of yours) assert.ok(links(w, YOU).has(l), 'your track untouched');
});

test('a station lost by you: your own network round it cleared the same way', () => {
  const { g, w, r, E } = edinburgh();
  // the other way about: Edinburgh's station is yours, with your lines; the rival challenges it and wins
  const W = g.world, city = n => W.cities.find(c => c.name === n);
  for (const s of g.stations) if (s.owner === r.id) s.owner = 9; // (set aside)
  for (let i = 0; i < W.trackOwner.length; i++) if (W.trackOwner[i] === r.id) W.trackOwner[i] = YOU; // its network round Edinburgh made yours
  for (const s of g.stations) if (s.owner === 9) { s.owner = YOU; W.trackOwner[tileIndexOf(W, s)] = YOU; }
  g.rateWars = [];
  const B = g.stations.find(s => s.name.includes('Berwick'));
  B.owner = r.id; W.trackOwner[tileIndexOf(W, B)] = r.id;
  g.rateWars.push({ city: city('Edinburgh').id, stations: [B.id, E.id], owners: [r.id, YOU], score: [1e6, 0], months: 11 });
  for (let k = 0; k < 3 && g.rateWars.length; k++) advance(g, 31);
  assert.equal(E.owner, r.id, 'Edinburgh lost');
  const squares = new Set(g.stations.filter(s => s.owner === YOU && Math.abs(s.y - E.y) < 25).flatMap(s => [...network(W, YOU, tileIndexOf(W, s))]));
  const mine = g.stations.filter(s => s.owner === YOU && squares.has(tileIndexOf(W, s)));
  const used = new Set();
  for (const a of mine) for (const b of mine) if (a.id < b.id) for (const l of pathLinks(findTrainPath(W, a, b, YOU) ?? [])) used.add(l.split('>').map(t => { const [y, x] = t.split('|'); return tileIndex(W, +x, +y); }).join('>'));
  assert.deepEqual([...links(W, YOU, squares)].filter(l => !used.has(l)), [], 'only your fastest ways between your stations there are left');
});
