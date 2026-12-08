// Rival railroads: companies with visible track and stations whose trains run unseen. They are chartered, build
// out to new towns, link up their stations, trade shares, and may fold. (Their network and what it earns:
// rival-network.js; rate wars between railroads: ratewars.js; a railroad you control: operate.js.)
import { newStock, buyShares, sellShares, floatOf, tender, tenderCost, controller, controlledBy, BLOCK, BROKER_FEE } from './stocks.js';
import { trackCost, layTrack } from './construction.js';
import { placeStation, upgradeStation } from './stations.js';
import { announce, stationsOf, openStations, companies, companyName } from './company.js';
import { isLive, warAt, warBan, endWar, scoreRateWars } from './ratewars.js';
import { fundamentalValue } from './valuation.js';
import { servesTown, servedBy, ownStations, siteIn, earnings, planLink } from './rival-network.js';
import { findBuildPath, pruneTrack, removeOwnersTrack } from './track.js';
import { YOU } from './world.js';
import { nextRandom } from './rng.js';
import { climate } from './climate.js';
import { cash } from './format.js';
import { distance, nearest } from './grid.js';

// Fictional companies and presidents for each map.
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
    { name: 'Rhenish Continental', president: 'Baron Konrad von Elmshorn' },
    { name: 'Compagnie du Midi-Orient', president: 'Émile Duvernay' },
    { name: 'Danube & Adriatic Line', president: 'Count Ferenc Szalay' },
    { name: 'Nordic Express Union', president: 'Axel Lindqvist' },
    { name: 'Iberia & Gascony Railway', president: 'Don Rafael Montero' },
    { name: 'Baltic & Vistula Line', president: 'Stanisław Wierzbicki' },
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
export const rivalRoster = g => RIVALS[g.scenario?.id] ?? RIVALS.us;
const SPAWN_DAYS = [180, 720, 1440]; // rivals appear after six months, two years and four years
// At most three rivals in business. When one has gone (dissolved, or taken over by you), a new one may be chartered:
// not within a year, and then with these odds each month.
export const MAX_RIVALS = 3;
const NEWCOMER_WAIT = 360, NEWCOMER_ODDS = 1 / 6;
// A rival's colour: the first of these no other rival in business has (so the first three are blue, purple, green).
const COLORS = [0x2f5fa8, 0x8a3a8a, 0x2f8a6a];

export function addRival(g, { cash = 1000000 } = {}) {
  const id = g.rivals.length + 1;
  const roster = rivalRoster(g);
  // the next name not yet used; in a long game, the names come round again as new companies: the New Allegheny Central
  const used = name => g.rivals.some(r => r.name === name);
  const again = roster[(id - 1) % roster.length];
  const spec = roster.find(s => !used(s.name)) ?? { ...again, name: used(`New ${again.name}`) ? `${again.name} (${id})` : `New ${again.name}` };
  const taken = g.rivals.filter(r => r.active).map(r => r.color);
  const color = COLORS.find(c => !taken.includes(c)) ?? COLORS[(id - 1) % COLORS.length];
  const r = {
    id, name: spec.name, color, active: true, founded: g.day,
    president: { name: spec.president },
    cash, bonds: 500000, revenueYear: 0, costYear: 0,
    stock: newStock(),
  };
  g.rivals.push(r);
  return r;
}

function spawn(g) {
  const next = g.rivals.length;
  if (g.rivals.filter(r => r.active).length >= MAX_RIVALS) return;
  if (next < SPAWN_DAYS.length) { if (g.day < SPAWN_DAYS[next]) return; } // the first three, on their schedule
  else if (g.day < (g.rivalGone ?? 0) + NEWCOMER_WAIT || nextRandom(g) >= NEWCOMER_ODDS) return; // later ones, in time
  const mine = stationsOf(g, YOU);
  const towns = g.world.cities
    .filter(c => !servedBy(g, c.id, () => true))
    .map(c => ({ c, far: mine.length ? Math.min(...mine.map(s => distance(s, c))) : 50 }))
    .filter(t => t.far >= 15)
    .sort((a, b) => b.c.size - a.c.size || b.far - a.far);
  const pick = towns[Math.floor(nextRandom(g) * Math.min(3, towns.length))];
  if (!pick) return;
  const r = addRival(g);
  const site = siteIn(g, pick.c, r.id);
  if (!site || !placeStation(g, site.x, site.y, r.id).ok) { g.rivals.pop(); return; }
  announce(g, `${r.name} chartered in ${pick.c.name}`, `${r.president.name} has founded a new railroad. Expect competition.`, 'rival');
}

// Twice a year a rival lays a line from its network to a promising town.
function expand(g, r) {
  const own = ownStations(g, r);
  if (!own.length) return;
  const cands = [];
  for (const c of g.world.cities) {
    if (own.some(s => servesTown(g, s, c.id))) continue;
    let from = null, d = Infinity;
    for (const s of own) { const e = distance(s, c); if (e < d) { d = e; from = s; } }
    if (d < 6 || d > 24) continue;
    const contested = servedBy(g, c.id, s => s.owner !== r.id);
    if (contested && nextRandom(g) > 0.3) continue; // only sometimes picks a fight
    cands.push({ c, from, score: c.size * 8 - d * 0.6 + (contested ? 4 : 0) + nextRandom(g) * 4 });
  }
  for (const { c, from } of cands.sort((a, b) => b.score - a.score).slice(0, 3)) {
    // a town a competitor already serves: build into its station and fight a rate war for it
    const theirs = nearest(openStations(g).filter(s => s.owner !== r.id && isLive(g, s) && servesTown(g, s, c.id) && !warAt(g, s) && !warBan(g, s, r.id)), from);
    if (theirs) {
      const path = findBuildPath(g.world, from, theirs, r.id, { reuse: true });
      if (!path || trackCost(g, path) > r.cash * 0.8) continue;
      if (layTrack(g, path, r.id).ok) return;
      continue;
    }
    const site = siteIn(g, c, r.id);
    if (!site) continue;
    const path = findBuildPath(g.world, from, site, r.id, { reuse: true });
    if (!path || trackCost(g, path) + 25000 > r.cash * 0.8) continue;
    if (!layTrack(g, path, r.id).ok) continue;
    if (placeStation(g, site.x, site.y, r.id).ok) announce(g, `${r.name} reaches ${c.name}`, '', 'news');
    return;
  }
}

// A rival railroad trades stock with its own cash, keeping a reserve for building:
// it defends itself when raided, buys its own stock cheap, and raids undervalued railroads.
function trade(g, r) {
  const me = String(r.id);
  const can = price => r.cash >= BLOCK * price * (1 + BROKER_FEE) + 300000;
  const ownTreasury = r.stock.holders[me] ?? 0;
  const half = r.stock.shares / 2;
  const boss = controller(r.stock);
  if (boss !== null && boss !== me) return; // a railroad controlled by another does not trade on its own
  const affords = cost => r.cash >= cost + 300000;
  // defend against a raider: buy back its own stock, or once the public has none, tender for the raider's
  const raider = Object.entries(r.stock.holders).filter(([who, n]) => who !== me && n >= r.stock.shares * 0.3).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (raider && ownTreasury <= half) {
    if (floatOf(r.stock) >= BLOCK) { if (can(r.stock.price)) { buyShares(g, r.id, r.id); return; } }
    else if (affords(tenderCost(r.stock, raider))) { tender(g, r.id, r.id, raider); return; }
  }
  if (nextRandom(g) > 0.25) return;
  const options = companies(g).map(c => ({ ...c, value: fundamentalValue(g, c.owner) / c.stock.price }));
  // the best bargain: its own stock (up to half) or another railroad's
  const target = options
    .filter(o => o.value > 1.15 && (o.owner !== r.id || ownTreasury < r.stock.shares / 2))
    .sort((a, b) => b.value - a.value)[0];
  if (target && floatOf(target.stock) >= BLOCK) { if (can(target.stock.price)) { buyShares(g, r.id, target.owner); return; } }
  else if (target && target.owner !== r.id) {
    // no public stock: tender for the holding that gives it control, the cheapest one if several do
    const mine = target.stock.holders[me] ?? 0;
    const holder = Object.entries(target.stock.holders).filter(([who, n]) => who !== me && mine <= half && mine + n > half)
      .sort((a, b) => a[1] - b[1])[0]?.[0];
    if (holder && affords(tenderCost(target.stock, holder))) { tender(g, r.id, target.owner, holder); return; }
  }
  const sell = options.find(o => o.owner !== r.id && (o.stock.holders[me] ?? 0) >= BLOCK && o.value < 0.7);
  if (sell) sellShares(g, r.id, sell.owner);
}

function linkUp(g, r) {
  const plan = planLink(g, r);
  if (plan && trackCost(g, plan.path) < r.cash - 100000) layTrack(g, plan.path, r.id);
}

export function rivalsMonthly(g) {
  spawn(g);
  const month = Math.round(g.day / 30);
  for (const r of g.rivals.filter(x => x.active)) {
    // how long its share price has been below 5 (not in its first two years: a new railroad is still building)
    r.lowMonths = r.stock.price < LOW_PRICE && g.day - (r.founded ?? 0) > GRACE_DAYS ? (r.lowMonths ?? 0) + 1 : 0;
    const ctl = controlledBy(g, r.id);
    // under your control it builds only on your orders, and it is at peace with you
    if (ctl) {
      for (const w of g.rateWars.filter(w => w.owners.includes(YOU) && w.owners.includes(r.id)))
        endWar(g, w, `${g.company} now controls ${r.name}, so the two make peace; ${g.stations[w.stations[1]].name} stays ${companyName(g, w.owners[1])}’s.`);
      g.rateWars = g.rateWars.filter(w => !w.done);
    }
    else if ((month + r.id) % 6 === 0) expand(g, r); // a new town every six months, cash permitting
    else if ((month + r.id) % 3 === 1) linkUp(g, r); // and links its stations where that pays
    earnings(g, r, ctl);
    trade(g, r);
  }
  scoreRateWars(g);
  for (const s of openStations(g)) s.traffic = 0;
}

export function rivalsYearly(g) {
  // a rival whose share price has stayed below $5 for two years may fold (not one you control: it is yours to run)
  for (const r of g.rivals.filter(x => x.active)) if ((r.lowMonths ?? 0) >= LOW_MONTHS && !controlledBy(g, r.id) && nextRandom(g) < DISSOLVE_ODDS) dissolveRival(g, r);
  for (const r of g.rivals.filter(x => x.active)) {
    r.revenueYear = 0; r.costYear = 0;
    // a prosperous rival enlarges a depot in its biggest town (not one you control: it acts on your orders)
    if (r.cash > 500000 && !controlledBy(g, r.id)) {
      const depot = ownStations(g, r).filter(s => s.type !== 'terminal').sort((a, b) => b.supply.passengers - a.supply.passengers)[0];
      if (depot) upgradeStation(g, depot.id, r.id);
    }
  }
}

// ---------- failing ----------
// As in the original: if a rival's share price falls below $5 and stays there too long, it may be dissolved and
// disappear from the game: its track and stations vanish, and its stock is worthless (what it held of other railroads'
// stock goes back to the public).
export const LOW_PRICE = 5;
export const LOW_MONTHS = 24;
export const DISSOLVE_ODDS = 0.5; // at each year's end, once it has been below $5 that long
export const GRACE_DAYS = 720;

export function dissolveRival(g, r, why = 'After years of a falling share price, ' + r.president.name + '’s railroad has folded.') {
  const { world } = g, { w } = world;
  // its rate wars end, without a winner
  for (const war of g.rateWars.filter(x => x.owners.includes(r.id))) {
    war.done = true;
    announce(g, `The rate war in ${world.cities[war.city].name} is over`, `${r.name} has been dissolved.`, 'ratewar');
  }
  g.rateWars = g.rateWars.filter(x => !x.done);
  // its stations and track vanish (another railroad's line that ran into one of its stations now stops short of it)
  for (const s of g.stations) if (s.owner === r.id && !s.gone) { s.gone = true; world.stationAt[s.y * w + s.x] = -1; }
  const touched = removeOwnersTrack(world, r.id); // other railroads' squares that were joined to it
  // other rivals' lines into it that now lead nowhere go too (they never leave a line unfinished); yours stay as built
  for (const [o, cuts] of touched) if (o !== YOU) pruneTrack(world, o, cuts, stationsOf(g, o));
  for (const c of companies(g)) delete c.stock.holders[r.id];
  r.active = false; r.dissolved = true; r.cash = 0; r.bonds = 0;
  g.rivalGone = g.day;
  g.trackVersion++;
  announce(g, `${r.name} dissolved`, `${why} Its track and stations are gone, and its stock is worthless.`, 'rival');
}
