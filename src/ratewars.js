// Rate wars: a railroad that lays track into a competitor's station fights it for the town for a year; the better-served
// side takes the station, and the loser's line into it is torn up. Also what changing hands means for your trains.
import { changeRoute } from './trains.js';
import { trackLost, nearestByRail } from './ways.js';
import { pruneTrack } from './track.js';
import { routeOf, routeWithout } from './plans.js';
import { announce, rivalOf, stationsOf, companyName, endGame } from './company.js';
import { MONTHS } from './rules.js';
import { DIRS, opposite, turnOk } from './dirs.js';
import { NO_OWNER, YOU } from './world.js';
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
    `${companyName(g, challenger)} has built into ${companyName(g, station.owner)}’s ${station.name}. In a year the better-served railroad takes it; the loser’s line into it is torn up.`, 'ratewar',
    w.owners.includes(YOU) ? { urgent: true, show: { station: station.id } } : {});
  return w;
}

const nearestCity = (g, s) => nearest(g.world.cities, s);

// Tear up the loser's line(s) into a station: along each line out of it, up to the next station or
// junction, so that lines running elsewhere survive. A plain crossing of another line is passed through.
function tearUpLines(g, station, loser) {
  const { world } = g;
  const removed = new Set(), cuts = [];
  // (for your trains on their way, your stations nearest by rail as the track lies before: one whose track goes from
  // under it is put at the nearest left)
  const nearest = new Map(loser === YOU ? g.trains.filter(t => t.state === 'moving').map(t => [t.id, nearestByRail(g, t)]) : []);
  const unlink = (x, y, d) => { // cut the link from (x,y) in direction d, both sides
    world.track[tileIndex(world, x, y)] &= ~(1 << d);
    world.track[tileIndex(world, x + DIRS[d][0], y + DIRS[d][1])] &= ~(1 << opposite(d));
    cuts.push(tileIndex(world, x, y), tileIndex(world, x + DIRS[d][0], y + DIRS[d][1]));
  };
  for (let d0 = 0; d0 < 8; d0++) {
    if (!(world.track[tileIndexOf(world, station)] & (1 << d0))) continue;
    let px = station.x, py = station.y, came = d0;
    for (;;) {
      const x = px + DIRS[came][0], y = py + DIRS[came][1], i = tileIndex(world, x, y);
      if (world.trackOwner[i] !== loser) {
        if (px === station.x && py === station.y) break; // the winner's own line: keep it
        unlink(px, py, came); break;
      }
      if (world.stationAt[i] >= 0) { unlink(px, py, came); break; }
      const bits = world.track[i], back = opposite(came);
      const dirs = [];
      for (let d = 0; d < 8; d++) if (bits & (1 << d) && d !== back) dirs.push(d);
      const onward = dirs.filter(d => turnOk(came, d));
      const rest = dirs.filter(d => !onward.includes(d));
      const joins = (a, b) => turnOk(opposite(a), b);
      const crossing = onward.length === 1 && rest.length > 0 && rest.every(r => !joins(r, back) && !joins(r, onward[0]));
      if (onward.length > 1 || (rest.length && !crossing)) { unlink(px, py, came); break; } // a junction
      if (crossing) { // keep the other line, take ours out of the tile (if that leaves a stub, it goes later)
        world.track[i] &= ~((1 << back) | (1 << onward[0]));
        world.track[tileIndex(world, px, py)] &= ~(1 << came);
        cuts.push(i);
      } else {
        world.track[i] = 0; world.trackOwner[i] = NO_OWNER;
        world.track[tileIndex(world, px, py)] &= ~(1 << came);
      }
      removed.add(i);
      if (!onward.length) break; // a dead end
      px = x; py = y; came = onward[0];
    }
  }
  for (const i of pruneTrack(world, loser, cuts, stationsOf(g, loser))) removed.add(i);
  // the loser's own trains on their way over it: on another way from where they are, or put at the station nearest
  if (loser === YOU && removed.size) for (const t of g.trains) if (t.state === 'moving' && t.path?.some(([x, y]) => removed.has(tileIndex(world, x, y)))) trackLost(g, t, removed, nearest.get(t.id) ?? []);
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
      win === 0 ? `${b.name} passes to ${companyName(g, winner)}; ${companyName(g, loser)}’s line into it is torn up.`
        : `${companyName(g, winner)} keeps ${b.name}; ${companyName(g, loser)}’s line into it is torn up.`, 'ratewar');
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
