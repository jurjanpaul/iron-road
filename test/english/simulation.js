// Every kind of sentence the simulation says (news, refusals, the game over, what is in focus), one example of each,
// from games played by a clumsy player: anything tried at random, much of it not allowed, on every map, for years.
// Always the same games, so always the same sentences: see test/english.test.js.
import * as api from '../../src/game.js';
import { makeRng } from '../../src/rng.js';
import { findBuildPath } from '../../src/track.js';
import { buyShares, sellShares, tender } from '../../src/stocks.js';
import { operate, operateTargets } from '../../src/operate.js';
import { takeOver } from '../../src/takeover.js';
import { addRival, dissolveRival } from '../../src/rivals.js';
import { focusOf } from '../../src/focus.js';
import { servesTown } from '../../src/rival-network.js';
import { routeProblem } from '../../src/plans.js';
import { priorityLost } from '../../src/priority.js';
import { endGame } from '../../src/company.js';
import { CARGO } from '../../src/economy.js';
import { sayDate } from '../../src/lang/index.js';
import { tileIndexOf } from '../../src/grid.js';
import { stationNear } from '../helpers.js';

const { createGame, advance, placeStation, layTrack, layStep, tearUp, buyTrain, availableLocos, IMPROVEMENTS } = api;
const YOU = 0;

// The kinds of sentences heard: each once, by its shape (its names and numbers left out).
const DATED = /^[A-Z][a-z]+ \d{4} \| /; // (when a news item came: any month will do)
export function createListener() {
  const heard = new Map();
  const shape = (game, text) => {
    const names = game ? [game.company, ...game.rivals.flatMap(rival => [rival.name, rival.president.name]), ...game.stations.map(station => station.name),
      ...game.world.industries.map(industry => industry.name), ...game.world.cities.map(city => city.name), ...game.trains.map(train => train.name)] : [];
    let out = text;
    for (const name of [...new Set(names)].sort((a, b) => b.length - a.length)) out = out.replaceAll(name, '~');
    return out.replace(/\d[\d,.]*/g, '#');
  };
  const hear = (game, where, text) => {
    if (typeof text !== 'string' || !text) return;
    const key = `${where}: ${shape(game, text.replace(DATED, ''))}`;
    if (!heard.has(key)) heard.set(key, `${where}: ${text}`);
  };
  return {
    hear,
    // an action's answer: why not, if it is refused
    said: (game, what, result) => { hear(game, `${what} refused`, result?.error ?? result?.reason); return result; },
    // all news so far, how the game ended, and the names given to stations, industries and trains
    read(game) {
      const towns = game.world.cities.map(city => city.name).sort((a, b) => b.length - a.length), named = (what, name) => {
        const key = `name of ${what}: ${towns.reduce((text, town) => text.replace(town, '~'), name).replace(/\d+/g, '#')}`;
        if (!heard.has(key)) heard.set(key, `name of ${what}: ${name}`);
      };
      for (const station of game.stations) named('a station', station.name);
      for (const industry of game.world.industries) if (!industry.place) named('an industry', industry.name);
      for (const train of game.trains) named('a train', train.name);
      for (const item of game.news) { hear(game, `news (${item.kind})`, `${sayDate(item.date)} | ${item.headline}${item.body ? ` | ${item.body}` : ''}`); }
      if (game.over) hear(game, 'over', `${game.over.reason} | ${game.over.short}`);
    },
    lines: () => [...heard.values()].sort(),
  };
}

// One clumsy player's game.
function play(listener, { map, vary, years, cash = null, seed = vary }) {
  const game = createGame({ map, vary, company: 'Trial & Error Railway' }), rng = makeRng(`clumsy ${seed}`), { world } = game;
  const said = (what, result) => listener.said(game, what, result);
  const any = list => (list.length ? rng.pick(list) : undefined);
  const town = () => any(world.cities), somewhere = () => ({ x: rng.int(0, world.w - 1), y: rng.int(0, world.h - 1) });
  const mine = () => game.stations.filter(station => station.owner === YOU && !station.gone), rival = () => any(game.rivals);
  const cargo = () => any(Object.keys(CARGO));
  // an order to build: from one of its towns (or, clumsily, any) to one of the towns the dialog offers
  const order = target => {
    const own = game.stations.filter(station => station.owner === target.id && !station.gone).map(station => world.cityAt[tileIndexOf(world, station)]).filter(id => id >= 0);
    const from = own.length && rng() < 0.9 ? any(own) : town().id, { near } = operateTargets(game, target.id, from);
    return { from, to: near.length && rng() < 0.9 ? any(near).city.id : town().id };
  };
  const actions = [
    () => said('station', placeStation(game, town().x, town().y)),
    () => { const at = somewhere(); said('station', placeStation(game, at.x, at.y)); },
    () => { const at = any(world.industries); said('station', placeStation(game, at.x, at.y)); },
    () => { const at = any(mine()); if (at) said('station', placeStation(game, at.x + rng.int(-3, 3), at.y + rng.int(-3, 3))); },
    () => { // a line from a station of yours to a town, or into a rival's station
      const from = any(mine()), to = rng() < 0.7 ? town() : any(game.stations);
      if (!from || !to || Math.hypot(from.x - to.x, from.y - to.y) > 40) return;
      const path = findBuildPath(world, from, to, YOU);
      said('track', layTrack(game, path));
      if (rng() < 0.8) said('station', placeStation(game, to.x, to.y));
    },
    () => { const at = any(mine()); if (at) said('track step', layStep(game, at, rng.int(0, 7))); },
    () => { const at = rng() < 0.5 ? somewhere() : any(game.stations); if (at) said('tear up', tearUp(game, at.x, at.y)); },
    () => { const at = any(mine()); if (at) said('upgrade', api.upgradeStation(game, at.id)); },
    () => { const at = any(mine()); if (at) said('improvement', api.buyImprovement(game, at.id, any(Object.keys(IMPROVEMENTS)))); },
    () => { const stops = Array.from({ length: rng.int(1, 4) }, () => any(rng() < 0.8 && mine().length ? mine() : game.stations)?.id ?? 0); if (game.stations.length) said('train', buyTrain(game, any(availableLocos(game)).id, Array.from({ length: rng.int(1, 10) }, cargo), stops)); },
    () => { const train = any(game.trains), at = any(mine()), other = any(game.stations); if (train && other) said('refit', api.refitTrain(game, train, { route: [{ station: at.id, wagons: [cargo()] }, { station: other.id, wagons: null }] })); },
    () => { const train = any(game.trains); if (train) said('engine', api.replaceEngine(game, train, any(rng() < 0.5 ? availableLocos(game) : api.LOCOS_GB).id)); },
    () => said('bond', api.issueBond(game)),
    () => said('repay', api.repayBond(game)),
    () => said('buy shares', buyShares(game, YOU, rng() < 0.5 ? YOU : rival()?.id ?? YOU)),
    () => said('sell shares', sellShares(game, YOU, rng() < 0.5 ? YOU : rival()?.id ?? YOU)),
    () => { const target = rival(); if (target) said('tender', tender(game, YOU, target.id, any([...Object.keys(target.stock.holders), 5]))); },
    () => { const target = rival(); if (target) said('takeover', takeOver(game, target.id)); },
    () => { const target = rival(); if (target) said('operate', operate(game, target.id, any([{ take: 100000 }, { take: 7 }, { give: 100000 }, { give: 7 }, { buyBack: true }, {}, ...Array(6).fill({ build: order(target) })]))); },
    () => api.offerPriority(game),
    () => { if (rng() < 0.2) { const at = any(mine()); const offer = at && api.townOffer(game, at, 0); if (offer) said('town offer', api.acceptTownOffer(game, offer)); } },
    () => { for (const sel of [any(game.stations) && { kind: 'station', id: any(game.stations).id }, any(game.trains) && { kind: 'train', id: any(game.trains).id }, { kind: 'tile', ...town() }, { kind: 'tile', ...any(world.industries) }, { kind: 'tile', ...somewhere() }]) if (sel) { const focus = focusOf(game, sel, 'inspect'); listener.hear(game, 'focus', `${focus.kind} | ${focus.name}`); } },
  ];
  for (let day = 0; day < 360 * years && !game.over; day += 15) {
    if (cash) game.cash = Math.max(game.cash, cash);
    for (let k = 0; k < 3; k++) any(actions)();
    advance(game, 15);
  }
  listener.read(game);
  return game;
}

// ---------- what chance seldom brings, staged ----------
// a station anywhere, as a railroad's first may be (its others out of the way while this one is placed)
function firstStation(game, city, owner) {
  const others = game.stations.filter(station => station.owner === owner);
  others.forEach(station => (station.owner = -9));
  const station = stationNear(game, city, owner);
  others.forEach(other => (other.owner = owner));
  return station;
}
// a rival's station in Maastricht with its line to Aken, your station at Sittard, and your track laid into theirs
function warOverMaastricht({ yours = true } = {}) {
  const game = createGame({ map: 'nl', vary: 'war', company: 'Trial & Error Railway' });
  advance(game, 360 * 3); // (rivals come along)
  const { world } = game, city = name => world.cities.find(candidate => candidate.name === name), [rival] = game.rivals;
  rival.cash = game.cash = 1e7;
  const maas = firstStation(game, city('Maastricht'), rival.id);
  layTrack(game, findBuildPath(world, maas, city('Aken'), rival.id), rival.id);
  if (!yours) return { game, rival, maas, city };
  const sittard = stationNear(game, city('Sittard'), YOU);
  layTrack(game, findBuildPath(world, sittard, maas, YOU), YOU);
  return { game, rival, maas, sittard, city, war: game.rateWars.find(candidate => candidate.stations[1] === maas.id) };
}
// only the Decembers are played: what comes with the years (new engines, oil) comes, and quickly
const newYears = (game, years) => { for (let k = 0; k < years; k++) { game.date.month = 11; advance(game, 30); } };
const any = (list, k) => list[k % list.length];
const year = (game, months = 13) => advance(game, 30 * months);
const holding = (game, railroad, share) => { const { stock } = railroad; stock.holders = { ...stock.holders, 0: Math.ceil(stock.shares * share) }; };
const quiet = options => createGame({ map: 'gb', vary: 'staged', company: 'Trial & Error Railway', ...options });
// two stations of yours and the track between them
function line(game, first, second) {
  const [here, there] = [first, second].map(name => game.world.cities.find(city => city.name === name));
  const from = stationNear(game, here, YOU), path = findBuildPath(game.world, from, there, YOU);
  layTrack(game, path);
  return { from, path, to: stationNear(game, there, YOU) };
}

const SCENES = {
  'a rate war won, and trying again'() { const { game, war, maas, sittard } = warOverMaastricht(); buyTrain(game, availableLocos(game)[0].id, ['mail'], [sittard.id, maas.id]); war.score = [1e6, 0]; year(game); return game; },
  'a rate war lost'(listener) {
    const { game, war, maas, sittard } = warOverMaastricht();
    buyTrain(game, availableLocos(game)[0].id, ['mail'], [sittard.id, maas.id]);
    listener.said(game, 'track', layTrack(game, findBuildPath(game.world, sittard, maas, YOU)));
    war.score = [0, 1e6]; year(game);
    game.cash = 1e7;
    listener.said(game, 'track', layTrack(game, findBuildPath(game.world, sittard, maas, YOU))); // (so soon after: not allowed)
    return game;
  },
  'a rate war over a station that changes hands'() { const { game, maas } = warOverMaastricht(); maas.owner = YOU; year(game, 1); return game; },
  'a rate war over a station another railroad gets'() { const { game, maas, rival } = warOverMaastricht(); maas.owner = game.rivals.find(other => other.id !== rival.id)?.id ?? 77; year(game, 1); return game; },
  'a rate war with nowhere to fight it from'() { const { game } = warOverMaastricht(); for (const station of game.stations) if (station.owner === YOU) station.owner = -9; year(game, 1); return game; },
  'control of the railroad you fight'(listener) { const { game, rival, maas, sittard } = warOverMaastricht(); holding(game, rival, 0.6); year(game, 1); listener.said(game, 'track', layTrack(game, findBuildPath(game.world, sittard, maas, YOU))); return game; },
  'taking over the railroad you fight'(listener) { const { game, rival } = warOverMaastricht(); listener.said(game, 'takeover', takeOver(game, rival.id)); holding(game, rival, 0.6); takeOver(game, rival.id); listener.said(game, 'takeover', takeOver(game, 99)); return game; },
  'the railroad you fight dissolved'() { const { game, rival } = warOverMaastricht(); dissolveRival(game, rival); return game; },
  'a railroad that fights you for a station dissolved'() {
    const { game, rival, maas, city } = warOverMaastricht({ yours: false });
    const sittard = stationNear(game, city('Sittard'), YOU);
    layTrack(game, findBuildPath(game.world, maas, sittard, rival.id), rival.id); // (its track into your station: a rate war)
    dissolveRival(game, rival);
    return game;
  },
  'a rival loses its last station'() { const { game, war, rival, maas } = warOverMaastricht(); for (const station of game.stations) if (station.owner === rival.id && station !== maas) station.owner = -9; war.score = [1e6, 0]; war.months = 11; year(game, 1); return game; },
  'you lose your last station'() {
    const { game, rival, maas, city } = warOverMaastricht({ yours: false });
    const sittard = stationNear(game, city('Sittard'), YOU);
    layTrack(game, findBuildPath(game.world, maas, sittard, rival.id), rival.id);
    for (const war of game.rateWars) war.score = [1e6, 0];
    year(game);
    return game;
  },
  'a rival buys into you, threatens, takes over'() {
    const game = quiet(), rival = addRival(game); rival.cash = 0;
    for (const shares of [26000, 41000, 52000]) { game.stock.holders = { [rival.id]: shares }; year(game, 1); }
    return game;
  },
  'the stockholders lose patience'() { const game = quiet(); for (let k = 0; k < 14 && !game.over; k++) { game.stock.price = Math.max(0.5, 40 - 3 * k); year(game, 12); } return game; },
  'bankruptcy, and building after it'(listener) {
    const game = quiet({ map: 'nl' }), [first, second] = game.world.cities;
    placeStation(game, first.x, first.y);
    listener.said(game, 'repay', api.repayBond(game));
    game.cash = -2e6;
    listener.said(game, 'repay', api.repayBond(game));
    for (let k = 0; k < 20; k++) listener.said(game, 'bond', api.issueBond(game));
    game.cash = -2e6;
    api.declareBankruptcy(game);
    listener.said(game, 'track', layTrack(game, findBuildPath(game.world, first, second)));
    game.cash = 1e8; while (api.repayBond(game).ok); listener.said(game, 'repay', api.repayBond(game));
    return game;
  },
  'bankruptcy without bonds to cancel'() { const game = quiet(); game.cash = 1e8; while (api.repayBond(game).ok); game.cash = 10; api.declareBankruptcy(game); return game; },
  'a railroad you control, ordered about'(listener) {
    const game = quiet({ map: 'nl' }), having = owner => game.stations.filter(station => station.owner === owner).length; game.cash = 1e7;
    line(game, 'Groningen', 'Assen');
    year(game, 70);
    const [rival] = game.rivals.filter(railroad => railroad.active).toSorted((a, b) => having(b.id) - having(a.id)), order = what => listener.said(game, 'operate', operate(game, rival.id, what));
    order({ take: 100000 }); listener.said(game, 'operate', operate(game, 99, {}));
    holding(game, rival, 0.6);
    const towns = game.world.cities, served = towns.filter(town => game.stations.some(station => station.owner === rival.id && servesTown(game, station, town.id)));
    const [home] = served, others = operateTargets(game, rival.id, home.id).near.map(target => target.city.id);
    for (const what of [{ take: 1 }, { give: 1 }, {}, { buyBack: true }]) order(what);
    rival.bonds = 0; order({ buyBack: true }); rival.bonds = 500000;
    const { cash } = rival; rival.cash = 1000;
    order({ buyBack: true }); order({ take: 100000 }); for (const to of others) order({ build: { from: home.id, to } });
    // a station of its own far from its lines, to be linked (which it cannot pay for), and a town across the water
    const reached = town => game.stations.some(station => !station.gone && servesTown(game, station, town.id)), far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    rival.cash = 1e6;
    const site = town => { try { return firstStation(game, town, rival.id); } catch { return null; } }; // (no room near some towns)
    const apart = towns.filter(town => !reached(town) && far(town, home) > 12 && far(town, home) < 30).toSorted((a, b) => far(a, home) - far(b, home)).find(site);
    rival.cash = 0;
    order({ build: { from: home.id, to: apart.id } });
    rival.cash = cash + 1e8;
    order({ build: { from: home.id, to: towns.find(town => town.name === 'Vlissingen').id } });
    for (const from of [home, towns.find(town => town.name === 'Groningen')]) for (const to of [...others, ...served.map(town => town.id), towns.find(town => town.name === 'Assen').id]) order({ build: { from: from.id, to } });
    for (let k = 0; k < 6; k++) order({ build: { from: any(served, k).id, to: towns[(k * 37) % towns.length].id } });
    rival.cash = 0; for (const from of served) for (const to of served) if (from !== to) order({ build: { from: from.id, to: to.id } });
    listener.said(game, 'sell shares', sellShares(game, YOU, YOU));
    for (const holder of [YOU, rival.id, 7]) listener.said(game, 'tender', tender(game, YOU, rival.id, holder));
    game.stock.holders = { [rival.id]: 20000 }; game.cash = 0;
    listener.said(game, 'tender', tender(game, YOU, YOU, rival.id));
    game.cash = 1e9; while (listener.said(game, 'buy shares', buyShares(game, YOU, YOU)).ok);
    while (listener.said(game, 'buy shares', buyShares(game, YOU, rival.id)).ok);
    while (listener.said(game, 'sell shares', sellShares(game, YOU, YOU)).ok);
    return game;
  },
  'a stock split'() { const game = quiet(); game.stock.peak = 140; game.stock.price = 140; year(game, 12); return game; },
  'every engine, and every climate'() {
    const game = quiet(); game.cash = 1e9; newYears(game, 95);
    for (let month = 0; month < 900 && game.economy.state !== 'boom'; month++) advance(game, 30); // (should no boom have come in those Decembers)
    return game;
  },
  'oil is struck'() { const game = quiet({ map: 'us' }); newYears(game, 32); return game; },
  'priority shipments: every cargo, delivered, late, lost'() {
    const game = quiet({ map: 'nl' }); game.cash = 1e8;
    const { from, to } = line(game, 'Haarlem', 'Leiden');
    for (const cargo of Object.keys(CARGO)) api.offerPriority(game, { cargo, from: from.id, to: to.id });
    game.priority.fee = 20001; year(game, 1);
    buyTrain(game, availableLocos(game)[0].id, ['mail'], [from.id, to.id]);
    api.offerPriority(game, { cargo: 'mail', from: from.id, to: to.id });
    for (let day = 0; day < 700 && game.priority; day++) advance(game, 1);
    api.offerPriority(game, { cargo: 'mail', from: from.id, to: to.id });
    to.owner = 5; priorityLost(game, to);
    return game;
  },
  'trains: refused, renamed, cut off'(listener) {
    const game = quiet({ map: 'nl' }), said = (what, result) => listener.said(game, what, result); game.cash = 1e8;
    const { from, to, path } = line(game, 'Haarlem', 'Leiden'), [loco] = availableLocos(game);
    said('train', buyTrain(game, 'nohab', ['mail'], [from.id, to.id]));
    said('train', buyTrain(game, api.LOCOS_EU.at(-1).id, ['mail'], [from.id, to.id]));
    said('train', buyTrain(game, loco.id, ['mail'], [from.id]));
    said('train', buyTrain(game, loco.id, ['mail'], [from.id, from.id]));
    said('train', buyTrain(game, loco.id, ['mail'], [from.id, to.id, from.id]));
    said('train', buyTrain(game, loco.id, Array(12).fill('mail'), [from.id, to.id]));
    for (const route of [[from], [from, to, to], [from, to, from]]) said('route', { error: routeProblem(game, route.map(station => station.id)) });
    said('train', buyTrain(game, loco.id, null, [from.id, to.id]));
    const { train } = buyTrain(game, loco.id, ['mail'], [from.id, to.id]);
    said('rename', api.renameTrain(game, train, '  '));
    game.cash = 0;
    said('train', buyTrain(game, loco.id, ['mail'], [from.id, to.id]));
    said('refit', api.refitTrain(game, train, { cars: ['mail', 'mail', 'mail'], stops: [from.id, to.id] }));
    said('engine', api.replaceEngine(game, train, loco.id));
    said('engine', api.replaceEngine(game, train, api.LOCOS_EU.at(-1).id));
    said('upgrade', api.upgradeStation(game, from.id));
    said('improvement', api.buyImprovement(game, from.id, 'hotel'));
    said('improvement', api.buyImprovement(game, from.id, 'engineshop'));
    said('improvement', api.buyImprovement(game, from.id, 'moonbase'));
    game.cash = 1e8;
    from.improvements = [];
    said('train', buyTrain(game, loco.id, ['mail'], [from.id, to.id]));
    said('retire', api.retireTrain(game, { id: 99 }));
    advance(game, 60);
    const [x, y] = path.tiles[Math.floor(path.tiles.length / 2)];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) said('tear up', tearUp(game, x + dx, y + dy));
    advance(game, 120);
    return game;
  },
  'track: where it may not go'(listener) {
    const { game, rival, maas, sittard, city } = warOverMaastricht(), track = (from, to, owner = YOU) => listener.said(game, 'track', layTrack(game, findBuildPath(game.world, from, to, owner), owner));
    track(city('Groningen'), city('Assen'));
    listener.said(game, 'track step', layStep(game, city('Groningen'), 0));
    for (let d = 0; d < 8; d++) listener.said(game, 'track step', layStep(game, sittard, d));
    for (let d = 0; d < 8; d++) listener.said(game, 'track step', layStep(game, { x: sittard.x + 1, y: sittard.y }, d));
    const { tiles } = findBuildPath(game.world, maas, city('Aken'), rival.id);
    for (const [x, y] of tiles) listener.said(game, 'tear up', tearUp(game, x, y));
    listener.said(game, 'station', placeStation(game, -3, 4));
    const third = game.rivals.find(other => other.id !== rival.id) ?? addRival(game);
    const base = firstStation(game, city('Venlo'), third.id); third.cash = 1e7;
    track(base, maas, third.id); // (a war over it is on already)
    holding(game, rival, 0.6);
    game.rateWars = [];
    track(sittard, maas);
    return game;
  },
  'a railroad you control builds into your station'(listener) {
    const { game, rival, maas, city } = warOverMaastricht({ yours: false }), sittard = stationNear(game, city('Sittard'), YOU);
    holding(game, rival, 0.6);
    listener.said(game, 'track', layTrack(game, findBuildPath(game.world, maas, sittard, rival.id), rival.id));
    return game;
  },
  'towns and industries, up and down'() {
    const game = quiet({ map: 'nl' });
    for (const size of [1, 2]) { for (const city of game.world.cities.filter(town => town.size === size)) city.served = 1e6; newYears(game, 1); }
    for (let k = 0; k < 12; k++) { for (const city of game.world.cities) city.served = 1e6; newYears(game, 1); }
    for (const industry of game.world.industries) industry.level = 3;
    for (const industry of game.world.industries.slice(0, 9)) industry.carried = 1e6;
    newYears(game, 3);
    return game;
  },
  'station names, all of them'() { // (as many as fit around a town far from others)
    const game = quiet(), city = game.world.cities.find(candidate => candidate.name === 'Fort William'); game.cash = 1e9;
    // (each placed as if it were your first, so on any square that will take one)
    for (let dy = -14; dy <= 14; dy++) for (let dx = -14; dx <= 14; dx++) { game.stations.forEach(station => (station.owner = -9)); placeStation(game, city.x + dx, city.y + dy, YOU); }
    return game;
  },
  'a game ended twice stays as it ended'() { const game = quiet(); endGame(game, 'thrownOut', { company: game.company }); endGame(game, 'takenOver', { company: game.company, railroad: 'Another' }); return game; },
};

export function simulationLines() {
  const listener = createListener();
  for (const [map, vary, years, cash] of [['gb', 'a', 12], ['us', 'b', 8, 3e6], ['nl', 'c', 12, 3e6], ['eu', 'd', 6, 3e7]]) play(listener, { map, vary, years, cash });
  for (const [name, scene] of Object.entries(SCENES)) {
    let game;
    try { game = scene(listener); } catch (error) { throw new Error(`the scene “${name}”: ${error.message}`, { cause: error }); }
    listener.read(game);
  }
  return listener.lines();
}
