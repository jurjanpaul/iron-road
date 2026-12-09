// Rate wars: a railroad that lays track into a competitor's station fights it for the town for a year; the better-served
// side takes the station, and the loser's track around it is torn up (down to its shortest ways between its other stations). Also what changing hands means for your trains.
import { changeRoute } from './trains.js';
import { trackLost, nearestByRail } from './ways.js';
import { keepShortestWays } from './track.js';
import { routeOf, routeWithout } from './plans.js';
import { announce, rivalOf, stationsOf, companyName, endGame } from './company.js';
import { MONTHS } from './rules.js';
import { YOU } from './world.js';
import { nearest, tileIndex, tileIndexOf } from './grid.js';
import { dissolveRival } from './rivals.js';
import { priorityLost } from './priority.js';

const LEVEL = { depot: 1, station: 2, terminal: 3 };
const warPoints = s => LEVEL[s.type] + s.improvements.length * 0.5 + (s.owner === YOU ? s.traffic : s.service ?? 0) * 0.5;
export const isLive = (g, s) => s.owner === YOU || rivalOf(g, s.owner)?.active;

// A rate war starts when a railroad lays track into a competitor's station. For a year both
// compete for the town; the better-served side wins it.
export const warAt = (g, station) => g.rateWars.find(w => w.stations[1] === station.id) ?? null;

// After losing a rate war, a railroad waits 18 months before it may start another over that station.
export const WAR_BAN_MONTHS = 18;
const monthIndex = g => g.date.year * 12 + g.date.month;
export const warBan = (g, station, owner) =>
  g.warBans.find(b => b.station === station.id && b.owner === owner && b.until > monthIndex(g)) ?? null;
export const banEnds = b => `${MONTHS[b.until % 12]} ${Math.floor(b.until / 12)}`;

export function startRateWar(g, station, challenger) {
  const near = nearest(stationsOf(g, challenger).filter(s => s.id !== station.id), station);
  const city = nearestCity(g, station);
  const w = { city: city.id, stations: [(near ?? station).id, station.id], owners: [challenger, station.owner], score: [0, 0], months: 0 };
  g.rateWars.push(w);
  announce(g, `Rate war in ${city.name}!`,
    `${companyName(g, challenger)} has built into ${companyName(g, station.owner)}’s ${station.name}. In a year the better-served railroad takes it; the loser’s track around it is torn up.`, 'ratewar',
    w.owners.includes(YOU) ? { urgent: true, show: { station: station.id } } : {});
  return w;
}

const nearestCity = (g, s) => nearest(g.world.cities, s);

// After a lost war the loser's track is cleared from around the station, so it is not in the winner's way: in each of
// its networks that was joined to the station only the shortest ways between its stations there stay (track.js
// keepShortestWays); spurs, loops, dead ends and its lines into the station go. Its other networks stay as they are.
function tearUpLines(g, station, loser) {
  const { world } = g;
  // (for your trains on their way, your stations nearest by rail as the track lies before: one whose track goes from
  // under it is put at the nearest left)
  const nearest = new Map(loser === YOU ? g.trains.filter(t => t.state === 'moving').map(t => [t.id, nearestByRail(g, t)]) : []);
  const { cleared, cut } = keepShortestWays(world, loser, tileIndexOf(world, station), stationsOf(g, loser));
  const removed = new Set(cleared), gone = new Set();
  for (let k = 0; k < cut.length; k += 2) gone.add(`${cut[k]}>${cut[k + 1]}`).add(`${cut[k + 1]}>${cut[k]}`);
  // the loser's own trains on their way over it: on another way from where they are, or put at the station nearest
  // (a train on a link taken out, between two squares that stay, is as one on track gone from under it)
  if (loser === YOU && cut.length) for (const t of g.trains) {
    if (t.state !== 'moving' || !t.path) continue;
    const at = t.path.map(([x, y]) => tileIndex(world, x, y));
    if (!at.some((i, k) => removed.has(i) || (k && gone.has(`${at[k - 1]}>${i}`)))) continue;
    const under = gone.has(`${at[t.seg]}>${at[t.seg + 1]}`) ? new Set([...removed, at[t.seg], at[t.seg + 1]]) : removed;
    trackLost(g, t, under, nearest.get(t.id) ?? []);
  }
  g.trackVersion++;
  return removed.size;
}

function transfer(g, station, owner) {
  const was = station.owner;
  station.owner = owner;
  station.visited = true; // served by its former owner: its first train came long ago
  station.linked = owner === YOU ? undefined : false;
  g.world.trackOwner[tileIndexOf(g.world, station)] = owner;
  g.trackVersion++;
  if (was === YOU) { dropFromRoutes(g, station); priorityLost(g, station); }
}

// Your trains stop calling at a station you no longer may use.
function dropFromRoutes(g, station) {
  for (const t of g.trains) {
    if (!routeOf(t).includes(station.id)) continue;
    const route = routeWithout(t.route, station.id);
    changeRoute(g, t, route);
    if (route.length < 2) {
      announce(g, `${t.name} has lost its route`, 'Give it a new route with “Change route & cars”.', 'warning');
    }
  }
}

// A rate war that ends before its year is out says so in the news, and why; if you were the challenger, your trains
// stop calling at the station you no longer may use.
export function endWar(g, w, why) {
  w.done = true;
  const b = g.stations[w.stations[1]];
  if (w.owners[0] === YOU && b.owner !== YOU) dropFromRoutes(g, b);
  announce(g, `The rate war in ${g.world.cities[w.city].name} is over`, why, 'ratewar');
}

// The rate wars between railroads a and b end (each with the news): `why` the reason, or a function of the war giving it.
export function endWarsBetween(g, a, b, why) {
  for (const w of g.rateWars.filter(x => !x.done && x.owners.includes(a) && x.owners.includes(b))) endWar(g, w, typeof why === 'function' ? why(w) : why);
  g.rateWars = g.rateWars.filter(w => !w.done);
}

// A railroad dissolved in the middle of its rate wars forfeits them (called before its stations vanish): the other
// side wins at once, taking the station from it, or keeping its own. `why`: the news's reason.
export function forfeitWars(g, owner, why) {
  for (const w of g.rateWars.filter(x => !x.done && x.owners.includes(owner))) {
    const b = g.stations[w.stations[1]], winner = w.owners[0] === owner ? w.owners[1] : w.owners[0];
    const taken = b.owner === owner;
    if (taken) transfer(g, b, winner);
    w.done = true;
    announce(g, `${companyName(g, winner)} wins the rate war in ${g.world.cities[w.city].name}`,
      `${why} ${taken ? `${b.name} passes to ${companyName(g, winner)}.` : `${companyName(g, winner)} keeps ${b.name}.`}`, 'ratewar');
  }
  g.rateWars = g.rateWars.filter(w => !w.done);
}

export function scoreRateWars(g) {
  const lost = []; // (railroads that lost a station this month)
  for (const w of g.rateWars) {
    const b = g.stations[w.stations[1]], [challenger, defender] = w.owners;
    if (b.owner !== defender || !isLive(g, b)) {
      endWar(g, w, b.owner === challenger ? `${b.name} belongs to ${companyName(g, challenger)} now.` : `${b.name} has passed to ${companyName(g, b.owner) ?? 'another railroad'}.`);
      continue;
    }
    // the challenger fights from whichever of its stations is now nearest the disputed one (a station of its may have
    // changed hands, or a takeover brought it a nearer one)
    const a = nearest(stationsOf(g, challenger).filter(s => s.id !== b.id && isLive(g, s)), b);
    if (!a) { endWar(g, w, `${companyName(g, challenger)} has no station left to fight it from.`); continue; }
    w.stations[0] = a.id;
    // the challenger also scores for its trains' work at the contested station (only yours are counted there)
    w.score[0] += warPoints(a) + (w.owners[0] === YOU ? b.traffic * 0.5 : 0);
    w.score[1] += warPoints(b);
    w.months++;
    if (w.months < 12) continue;
    const win = w.score[0] >= w.score[1] ? 0 : 1;
    const winner = w.owners[win], loser = w.owners[1 - win];
    if (win === 0) { transfer(g, b, winner); lost.push(loser); }
    w.done = true;
    g.warBans = [...g.warBans.filter(x => x.until > monthIndex(g)), { station: b.id, owner: loser, until: monthIndex(g) + WAR_BAN_MONTHS }];
    if (loser === YOU && win === 1) dropFromRoutes(g, b); // your challenge failed: your trains no longer call there
    tearUpLines(g, b, loser);
    announce(g, `${companyName(g, winner)} wins the rate war in ${g.world.cities[w.city].name}`,
      win === 0 ? `${b.name} passes to ${companyName(g, winner)}; ${companyName(g, loser)}’s track around it is torn up.`
        : `${companyName(g, winner)} keeps ${b.name}; ${companyName(g, loser)}’s track around it is torn up.`, 'ratewar');
  }
  g.rateWars = g.rateWars.filter(w => !w.done);
  // a railroad left without a station is finished: yours, the game is over; a rival's, it is dissolved
  for (const loser of new Set(lost)) {
    if (stationsOf(g, loser).length) continue;
    if (loser === YOU) endGame(g, `${g.company} has lost its last station!`, `${g.company} has lost its last station in a rate war: there is nothing left to run.`, 'Lost its last station');
    else {
      const r = rivalOf(g, loser);
      if (r?.active) dissolveRival(g, r, `${r.name} has lost its last station in a rate war.`);
    }
  }
}
