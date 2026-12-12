// After a lost rate war the loser's track around the lost station is cleared thoroughly, so it is not in the winner's
// way: in each of the loser's networks that was joined to the station, only what lies on a fastest way (as trains run) between two of
// its remaining stations stays. Spurs, loops and dead ends near the station go; its other networks are left alone.
// (As on the screenshot: a rival's lines meeting at Edinburgh, with a loop and a dead-end branch near the station,
// lost to you, coming in from Berwick.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, layTrack, advance } from '../src/game.js';
import { findBuildPath, findTrainPath, pathTime } from '../src/track.js';
import { addRival } from '../src/rivals.js';
import { tileIndex, tileIndexOf, tileXY } from '../src/grid.js';
import { DIRS } from '../src/dirs.js';
import { NO_OWNER, YOU } from '../src/world.js';
import { stationNear } from './helpers.js';

function edinburghWar() {
  const game = createGame({ map: 'gb', vary: 'war' }), world = game.world;
  const city = name => world.cities.find(city => city.name === name);
  const st = (town, owner) => stationNear(game, town, owner);
  const rival = addRival(game, { cash: 1e8 });
  const lay = (from, to, opts = {}) => { const path = findBuildPath(world, from, to, rival.id, { reuse: true, ...opts }); assert.ok(path, `a way from ${from.name ?? JSON.stringify(from)} to ${to.name ?? JSON.stringify(to)}`); assert.ok(layTrack(game, path, rival.id).ok); };
  // its lines from Edinburgh to Glasgow, Perth and Dumfries
  const edinburgh = st(city('Edinburgh'), rival.id);
  lay(edinburgh, city('Glasgow')); const glasgow = st(city('Glasgow'), rival.id);
  lay(edinburgh, city('Perth')); const perth = st(city('Perth'), rival.id);
  lay(edinburgh, city('Dumfries')); const dumfries = st(city('Dumfries'), rival.id);
  // the triangles west of Edinburgh: Glasgow to Perth and to Dumfries without going through it
  lay(glasgow, perth); lay(glasgow, dumfries);
  // a second line south out of Edinburgh, joining the Dumfries line: a loop; and a dead-end branch to the north-east
  lay(edinburgh, { x: 34, y: 57 }, { reuse: false });
  const spur = [{ x: 40, y: 48 }, { x: 40, y: 49 }, { x: 41, y: 50 }, { x: 39, y: 47 }].find(square => findBuildPath(world, edinburgh, square, rival.id, { reuse: true }));
  lay(edinburgh, spur);
  // and a network of its own far away, with a branch to nowhere: not to be touched
  const mine = game.stations.filter(station => station.owner === rival.id); mine.forEach(station => (station.owner = -9)); // (a first station of a new network: anywhere)
  const london = st(city('London'), rival.id); mine.forEach(station => (station.owner = rival.id));
  lay(london, city('Reading')); const reading = st(city('Reading'), rival.id);
  lay(london, { x: london.x + 4, y: london.y - 5 });
  // your line into its Edinburgh station, from Berwick: a rate war
  game.cash = 1e8;
  const berwick = st(city('Berwick'), YOU);
  const war = layTrack(game, findBuildPath(world, berwick, edinburgh, YOU), YOU);
  assert.ok(war.rateWar, 'a rate war over Edinburgh');
  rival.cash = 0; // (no more building of its own meanwhile)
  return { game, world, rival, edinburgh, glasgow, perth, dumfries, london, reading, spur };
}

// the owner's track as links: "i>j" for each link from square i to square j (both ways)
const links = (world, owner, squares = null) => {
  const out = new Set();
  world.track.forEach((bits, i) => {
    if (!bits || (squares && !squares.has(i))) return;
    const [x, y] = tileXY(world, i);
    for (let dir = 0; dir < 8; dir++) if (bits & (1 << dir)) {
      const j = tileIndex(world, x + DIRS[dir][0], y + DIRS[dir][1]), plain = world.stationAt[i] < 0 ? i : j; // (a link belongs to its plain end)
      if (world.trackOwner[plain] === owner) out.add(`${i}>${j}`);
    }
  });
  return out;
};
// the owner's squares joined (by its own track) to `from`
const network = (world, owner, from) => {
  const seen = new Set([from]), todo = [from];
  while (todo.length) {
    const i = todo.pop(), [x, y] = tileXY(world, i);
    for (let dir = 0; dir < 8; dir++) if (world.track[i] & (1 << dir)) {
      const j = tileIndex(world, x + DIRS[dir][0], y + DIRS[dir][1]);
      if (!seen.has(j) && world.trackOwner[j] === owner) { seen.add(j); todo.push(j); }
    }
  }
  return seen;
};
// how long a way takes, in squares on the flat (hills and mountains slow a train down)
const time = (world, path) => (path ? pathTime(world, path) : NaN);
const pathLinks = path => path.slice(1).flatMap(([x, y], k) => { const [px, py] = path[k]; return [`${py}|${px}>${y}|${x}`, `${y}|${x}>${py}|${px}`]; });
const lose = (game, station) => {
  const war = game.rateWars.find(candidate => candidate.stations[1] === station.id);
  war.score = [1e6, 0]; war.months = 11; // a year in, and you have done far better
  for (let k = 0; k < 3 && game.rateWars.includes(war); k++) advance(game, 31);
  assert.ok(!game.rateWars.includes(war), 'the war is over');
};

test('a lost station: the loser keeps only its fastest ways between its remaining stations there', () => {
  const { game, world, rival, edinburgh, glasgow, perth, dumfries, london, reading, spur } = edinburghWar();
  const kept = [[glasgow, perth], [glasgow, dumfries], [perth, dumfries]];
  // what the fastest ways would be once Edinburgh is no longer its: they must not get any slower
  const edinburghSquare = tileIndexOf(world, edinburgh);
  edinburgh.owner = YOU; world.trackOwner[edinburghSquare] = YOU;
  const before = kept.map(([from, to]) => time(world, findTrainPath(world, from, to, rival.id)));
  edinburgh.owner = rival.id; world.trackOwner[edinburghSquare] = rival.id;
  assert.ok(before.every(duration => duration > 0), `ways between its stations without Edinburgh (${before})`);
  const there = links(world, rival.id);
  assert.ok(world.trackOwner[tileIndexOf(world, spur)] === rival.id, 'the dead-end branch is there');
  const far = { links: links(world, rival.id, network(world, rival.id, tileIndexOf(world, london))), owners: [...network(world, rival.id, tileIndexOf(world, london))] };
  const yours = links(world, YOU);

  lose(game, edinburgh);
  assert.equal(edinburgh.owner, YOU, 'Edinburgh is yours');
  // nothing of its own still leads into Edinburgh
  const [ex, ey] = tileXY(world, edinburghSquare);
  for (let dir = 0; dir < 8; dir++) if (world.track[edinburghSquare] & (1 << dir)) assert.notEqual(world.trackOwner[tileIndex(world, ex + DIRS[dir][0], ey + DIRS[dir][1])], rival.id, 'no line of the loser into Edinburgh');
  // every piece of its track left there is on a fastest way between two of its stations, and those ways are as fast
  const squares = new Set([glasgow, perth, dumfries].flatMap(station => [...network(world, rival.id, tileIndexOf(world, station))]));
  const left = links(world, rival.id, squares);
  const used = new Set();
  kept.forEach(([from, to], k) => {
    const path = findTrainPath(world, from, to, rival.id);
    assert.ok(path, `${from.name} still reaches ${to.name}`);
    assert.ok(Math.abs(time(world, path) - before[k]) < 1e-9, `${from.name} to ${to.name} as fast as before (${time(world, path)} vs ${before[k]})`);
    for (const link of pathLinks(path)) used.add(link.split('>').map(square => { const [y, x] = square.split('|'); return tileIndex(world, +x, +y); }).join('>'));
  });
  const extra = [...left].filter(link => !used.has(link));
  assert.deepEqual(extra, [], 'no spurs, loops or dead ends left');
  for (const i of squares) assert.ok(world.stationAt[i] >= 0 || [...used].some(link => link.startsWith(`${i}>`)), `square ${tileXY(world, i)} on a way`);
  assert.equal(world.trackOwner[tileIndexOf(world, spur)], NO_OWNER, 'the dead-end branch is gone');
  assert.ok(left.size < [...there].filter(link => !far.links.has(link)).length, 'some of it went');
  // its far network as it was; your track as it was
  assert.deepEqual(links(world, rival.id, network(world, rival.id, tileIndexOf(world, london))), far.links, 'its London network untouched');
  assert.ok(far.owners.every(i => world.trackOwner[i] === rival.id));
  assert.ok(findTrainPath(world, london, reading, rival.id));
  for (const link of yours) assert.ok(links(world, YOU).has(link), 'your track untouched');
});

test('a station lost by you: your own network round it cleared the same way', () => {
  const { game, world, rival, edinburgh } = edinburghWar();
  // the other way about: Edinburgh's station is yours, with your lines; the rival challenges it and wins
  const city = name => world.cities.find(city => city.name === name);
  for (const station of game.stations) if (station.owner === rival.id) station.owner = 9; // (set aside)
  for (let i = 0; i < world.trackOwner.length; i++) if (world.trackOwner[i] === rival.id) world.trackOwner[i] = YOU; // its network round Edinburgh made yours
  for (const station of game.stations) if (station.owner === 9) { station.owner = YOU; world.trackOwner[tileIndexOf(world, station)] = YOU; }
  game.rateWars = [];
  const berwick = game.stations.find(station => station.name.includes('Berwick'));
  berwick.owner = rival.id; world.trackOwner[tileIndexOf(world, berwick)] = rival.id;
  game.rateWars.push({ city: city('Edinburgh').id, stations: [berwick.id, edinburgh.id], owners: [rival.id, YOU], score: [1e6, 0], months: 11 });
  for (let k = 0; k < 3 && game.rateWars.length; k++) advance(game, 31);
  assert.equal(edinburgh.owner, rival.id, 'Edinburgh lost');
  const squares = new Set(game.stations.filter(station => station.owner === YOU && Math.abs(station.y - edinburgh.y) < 25).flatMap(station => [...network(world, YOU, tileIndexOf(world, station))]));
  const mine = game.stations.filter(station => station.owner === YOU && squares.has(tileIndexOf(world, station)));
  const used = new Set();
  for (const from of mine) for (const to of mine) if (from.id < to.id) for (const link of pathLinks(findTrainPath(world, from, to, YOU) ?? [])) used.add(link.split('>').map(square => { const [y, x] = square.split('|'); return tileIndex(world, +x, +y); }).join('>'));
  assert.deepEqual([...links(world, YOU, squares)].filter(link => !used.has(link)), [], 'only your fastest ways between your stations there are left');
});
