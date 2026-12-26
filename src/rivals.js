// Rival railroads: companies with visible track and stations whose trains run unseen. They are chartered, build
// out to new towns, link up their stations, trade shares, and may fold. (Their network and what it earns:
// rival-network.js; rate wars between railroads: ratewars.js; a railroad you control: operate.js.)
import { newStock, buyShares, sellShares, floatOf, tender, tenderCost, controller, controlledBy, BLOCK, BROKER_FEE } from './stocks.js';
import { trackCost, layTrack } from './construction.js';
import { placeStation, upgradeStation } from './stations.js';
import { tell, stationsOf, openStations, companies, companyName, closeCompany } from './company.js';
import { spoken } from './lang/index.js';
import { titleOf } from './titles.js';
import { isLive, warAt, warBan, endWarsBetween, scoreRateWars, forfeitWars } from './ratewars.js';
import { fundamentalValue } from './valuation.js';
import { servesTown, servedBy, ownStations, siteIn, earnings, planLink } from './rival-network.js';
import { findBuildPath, pruneTrack, removeOwnersTrack } from './track.js';
import { YOU } from './world.js';
import { nextRandom } from './rng.js';
import { distance, nearest, tileIndexOf } from './grid.js';

// Fictional companies and presidents for each map, in the language of the country; Europe has none of its own, so there
// a company is named in the language spoken when it is founded (`nl`: its Dutch name), and keeps that name.
const RIVALS = {
  us: [
    { name: 'Allegheny Central', president: 'Cornelius Hale' },
    { name: 'Chesapeake & Western', president: 'Josiah Pembrook' },
    { name: 'Mohawk Valley Line', president: 'Ezra Whitcombe' },
    { name: 'Susquehanna & Lakes', president: 'Silas Thorndike' },
    { name: 'Great Valley Rail Road', president: 'Obadiah Fenwick' },
    { name: 'Cumberland Northern', president: 'Horace Langdon' },
  ],
  gb: [
    { name: 'Northern Counties Union', president: 'Sir Edmund Marlow' },
    { name: 'Western Valleys Railway', president: 'Thaddeus Grey' },
    { name: 'Albion Midland Line', president: 'Lord Ashcombe' },
    { name: 'Pennine & Humber Railway', president: 'Sir Rupert Calloway' },
    { name: 'Severn Junction Railway', president: 'Bartholomew Pryce' },
    { name: 'East Anglian Counties', president: 'Ambrose Whitfield' },
  ],
  eu: [
    { name: 'Rhenish Continental', nl: 'Rijnsche Continentale', president: 'Baron Konrad von Elmshorn' },
    { name: 'Compagnie du Midi-Orient', president: 'Émile Duvernay' },
    { name: 'Danube & Adriatic Line', nl: 'Donau-Adriatische Lijn', president: 'Count Ferenc Szalay' },
    { name: 'Nordic Express Union', nl: 'Noordsche Expres-Unie', president: 'Axel Lindqvist' },
    { name: 'Iberia & Gascony Railway', nl: 'Iberisch-Gasconsche Spoorweg', president: 'Don Rafael Montero' },
    { name: 'Baltic & Vistula Line', nl: 'Baltische Weichsellijn', president: 'Stanisław Wierzbicki' },
  ],
  nl: [
    { name: 'Hollandsche IJzeren Weg', president: 'Willem van der Hoeven' },
    { name: 'Rhijnsche Spoorweg', president: 'Jacob Schimmelpenninck' },
    { name: 'Brabantsche Staatslijn', president: 'Pieter Verhagen' },
    { name: 'Geldersche Spoorweg', president: 'Hendrik van Zuylen' },
    { name: 'Friesch-Groningsche Lijn', president: 'Tjeerd Hoekstra' },
    { name: 'Zeeuwsche Spoorweg', president: 'Cornelis de Wolff' },
  ],
};
// names are Dutch in the Netherlands, and in Europe where Dutch is spoken
const isDutch = game => game.scenario?.id === 'nl' || (game.scenario?.id === 'eu' && spoken().tag === 'nl');
export const rivalRoster = game => RIVALS[game.scenario?.id] ?? RIVALS.us;
const SPAWN_DAYS = [180, 720, 1440]; // rivals appear after six months, two years and four years
// At most three rivals in business. When one has gone (dissolved, or taken over by you), a new one may be chartered:
// not within a year, and then with these odds each month.
const MAX_RIVALS = 3;
const NEWCOMER_WAIT = 360, NEWCOMER_ODDS = 1 / 6;
// A rival's colour: the first of these no other rival in business has (so the first three are blue, purple, green).
const COLORS = [0x2f5fa8, 0x8a3a8a, 0x2f8a6a];

export function addRival(game, { cash = 1000000 } = {}) {
  const id = game.rivals.length + 1;
  const roster = rivalRoster(game);
  // the next company not yet used, whatever language it was named in; in a long game, they come round again as new
  // ones: the New Allegheny Central
  const used = name => game.rivals.some(rival => rival.name === name), named = company => company[spoken().tag] ?? company.name;
  const fresh = roster.find(company => !used(company.name) && !used(company.nl)), company = fresh ?? roster[(id - 1) % roster.length];
  const again = isDutch(game) ? `Nieuwe ${named(company)}` : `New ${named(company)}`;
  const name = fresh ? named(company) : used(again) ? `${named(company)} (${id})` : again;
  const taken = game.rivals.filter(rival => rival.active).map(rival => rival.color);
  const color = COLORS.find(hue => !taken.includes(hue)) ?? COLORS[(id - 1) % COLORS.length];
  const rival = {
    id, name, color, active: true, founded: game.day,
    president: { name: company.president },
    cash, bonds: 500000, revenueYear: 0, costYear: 0,
    stock: newStock(),
  };
  game.rivals.push(rival);
  return rival;
}

function spawn(game) {
  const next = game.rivals.length;
  if (game.rivals.filter(rival => rival.active).length >= MAX_RIVALS) return;
  if (next < SPAWN_DAYS.length) { if (game.day < SPAWN_DAYS[next]) return; } // the first three, on their schedule
  else if (game.day < (game.rivalGone ?? 0) + NEWCOMER_WAIT || nextRandom(game) >= NEWCOMER_ODDS) return; // later ones, in time
  const mine = stationsOf(game, YOU);
  const towns = game.world.cities
    .filter(city => !servedBy(game, city.id, () => true))
    .map(city => ({ city, far: mine.length ? Math.min(...mine.map(station => distance(station, city))) : 50 }))
    .filter(town => town.far >= 15)
    .sort((a, b) => b.city.size - a.city.size || b.far - a.far);
  const pick = towns[Math.floor(nextRandom(game) * Math.min(3, towns.length))];
  if (!pick) return;
  const rival = addRival(game);
  const site = siteIn(game, pick.city, rival.id);
  if (!site || !placeStation(game, site.x, site.y, rival.id).ok) { game.rivals.pop(); return; }
  tell(game, 'rival.chartered', { railroad: rival.name, town: titleOf(pick.city), president: rival.president.name }, 'rival');
}

// Twice a year a rival lays a line from its network to a promising town.
function expand(game, rival) {
  const own = ownStations(game, rival);
  if (!own.length) return;
  const cands = [];
  for (const city of game.world.cities) {
    if (own.some(station => servesTown(game, station, city.id))) continue;
    let from = null, nearestDist = Infinity;
    for (const station of own) { const dist = distance(station, city); if (dist < nearestDist) { nearestDist = dist; from = station; } }
    if (nearestDist < 6 || nearestDist > 24) continue;
    const contested = servedBy(game, city.id, station => station.owner !== rival.id);
    if (contested && nextRandom(game) > 0.3) continue; // only sometimes picks a fight
    cands.push({ city, from, score: city.size * 8 - nearestDist * 0.6 + (contested ? 4 : 0) + nextRandom(game) * 4 });
  }
  for (const { city, from } of cands.sort((a, b) => b.score - a.score).slice(0, 3)) {
    // a town a competitor already serves: build into its station and fight a rate war for it
    const theirs = nearest(openStations(game).filter(station => station.owner !== rival.id && isLive(game, station) && servesTown(game, station, city.id) && !warAt(game, station) && !warBan(game, station, rival.id)), from);
    if (theirs) {
      const path = findBuildPath(game.world, from, theirs, rival.id, { reuse: true });
      if (!path || trackCost(game, path) > rival.cash * 0.8) continue;
      if (layTrack(game, path, rival.id).ok) return;
      continue;
    }
    const site = siteIn(game, city, rival.id);
    if (!site) continue;
    const path = findBuildPath(game.world, from, site, rival.id, { reuse: true });
    if (!path || trackCost(game, path) + 25000 > rival.cash * 0.8) continue;
    if (!layTrack(game, path, rival.id).ok) continue;
    if (placeStation(game, site.x, site.y, rival.id).ok) tell(game, 'rival.reaches', { railroad: rival.name, town: titleOf(city) });
    return;
  }
}

// A rival railroad trades stock with its own cash, keeping a reserve for building:
// it defends itself when raided, buys its own stock cheap, and raids undervalued railroads.
function trade(game, rival) {
  const me = String(rival.id);
  const can = price => rival.cash >= BLOCK * price * (1 + BROKER_FEE) + 300000;
  const ownTreasury = rival.stock.holders[me] ?? 0;
  const half = rival.stock.shares / 2;
  const boss = controller(rival.stock);
  if (boss !== null && boss !== me) return; // a railroad controlled by another does not trade on its own
  const affords = cost => rival.cash >= cost + 300000;
  // defend against a raider: buy back its own stock, or once the public has none, tender for the raider's
  const raider = Object.entries(rival.stock.holders).filter(([who, shares]) => who !== me && shares >= rival.stock.shares * 0.3).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (raider && ownTreasury <= half) {
    if (floatOf(rival.stock) >= BLOCK) { if (can(rival.stock.price)) { buyShares(game, rival.id, rival.id); return; } }
    else if (affords(tenderCost(rival.stock, raider))) { tender(game, rival.id, rival.id, raider); return; }
  }
  if (nextRandom(game) > 0.25) return;
  const options = companies(game).map(company => ({ ...company, value: fundamentalValue(game, company.owner) / company.stock.price }));
  // the best bargain: its own stock (up to half) or another railroad's
  const target = options
    .filter(option => option.value > 1.15 && (option.owner !== rival.id || ownTreasury < rival.stock.shares / 2))
    .sort((a, b) => b.value - a.value)[0];
  if (target && floatOf(target.stock) >= BLOCK) { if (can(target.stock.price)) { buyShares(game, rival.id, target.owner); return; } }
  else if (target && target.owner !== rival.id) {
    // no public stock: tender for the holding that gives it control, the cheapest one if several do
    const mine = target.stock.holders[me] ?? 0;
    const holder = Object.entries(target.stock.holders).filter(([who, shares]) => who !== me && mine <= half && mine + shares > half)
      .sort((a, b) => a[1] - b[1])[0]?.[0];
    if (holder && affords(tenderCost(target.stock, holder))) { tender(game, rival.id, target.owner, holder); return; }
  }
  const sell = options.find(option => option.owner !== rival.id && (option.stock.holders[me] ?? 0) >= BLOCK && option.value < 0.7);
  if (sell) sellShares(game, rival.id, sell.owner);
}

function linkUp(game, rival) {
  const plan = planLink(game, rival);
  if (plan && trackCost(game, plan.path) < rival.cash - 100000) layTrack(game, plan.path, rival.id);
}

export function rivalsMonthly(game) {
  spawn(game);
  const month = Math.round(game.day / 30);
  for (const rival of game.rivals.filter(each => each.active)) {
    // how long its share price has been below 5 (not in its first two years: a new railroad is still building)
    rival.lowMonths = rival.stock.price < LOW_PRICE && game.day - (rival.founded ?? 0) > GRACE_DAYS ? (rival.lowMonths ?? 0) + 1 : 0;
    const ctl = controlledBy(game, rival.id);
    // under your control it builds only on your orders, and it is at peace with you
    if (ctl) endWarsBetween(game, YOU, rival.id, 'overByControl', war => ({ company: game.company, railroad: rival.name, owner: companyName(game, war.owners[1]) }));
    else if ((month + rival.id) % 6 === 0) expand(game, rival); // a new town every six months, cash permitting
    else if ((month + rival.id) % 3 === 1) linkUp(game, rival); // and links its stations where that pays
    earnings(game, rival, ctl);
    trade(game, rival);
  }
  scoreRateWars(game);
  for (const station of openStations(game)) station.traffic = 0;
}

export function rivalsYearly(game) {
  // a rival whose share price has stayed below $5 for two years may fold (not one you control: it is yours to run)
  for (const rival of game.rivals.filter(each => each.active)) if ((rival.lowMonths ?? 0) >= LOW_MONTHS && !controlledBy(game, rival.id) && nextRandom(game) < DISSOLVE_ODDS) dissolveRival(game, rival);
  for (const rival of game.rivals.filter(each => each.active)) {
    rival.revenueYear = 0; rival.costYear = 0;
    // a prosperous rival enlarges a depot in its biggest town (not one you control: it acts on your orders)
    if (rival.cash > 500000 && !controlledBy(game, rival.id)) {
      const depot = ownStations(game, rival).filter(station => station.type !== 'terminal').sort((a, b) => b.supply.passengers - a.supply.passengers)[0];
      if (depot) upgradeStation(game, depot.id, rival.id);
    }
  }
}

// ---------- failing ----------
// As in the original: if a rival's share price falls below $5 and stays there too long, it may be dissolved and
// disappear from the game: its track and stations vanish, and its stock is worthless (what it held of other railroads'
// stock goes back to the public).
export const LOW_PRICE = 5;
export const LOW_MONTHS = 24;
const DISSOLVE_ODDS = 0.5; // at each year's end, once it has been below $5 that long
const GRACE_DAYS = 720;

// (`why`: the news's text, src/lang, news.rival: folded, after years of a falling share price, or withoutStation)
export function dissolveRival(game, rival, why = 'folded') {
  const { world } = game;
  // its rate wars are lost: the other side takes or keeps the station (which stays on the map)
  forfeitWars(game, rival.id);
  // its stations and track vanish (another railroad's line that ran into one of its stations now stops short of it)
  for (const s of game.stations) if (s.owner === rival.id && !s.gone) { s.gone = true; world.stationAt[tileIndexOf(world, s)] = -1; }
  const touched = removeOwnersTrack(world, rival.id); // other railroads' squares that were joined to it
  // other rivals' lines into it that now lead nowhere go too (they never leave a line unfinished); yours stay as built
  for (const [owner, cuts] of touched) if (owner !== YOU) pruneTrack(world, owner, cuts, stationsOf(game, owner));
  for (const company of companies(game)) delete company.stock.holders[rival.id];
  closeCompany(game, rival);
  rival.dissolved = true;
  tell(game, `rival.${why}`, { railroad: rival.name, president: rival.president.name }, 'rival');
}
