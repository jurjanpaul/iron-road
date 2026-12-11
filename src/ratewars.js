// Rate wars: a railroad that lays track into a competitor's station fights it for the town for a year; the better-served
// side takes the station, and the loser's track around it is torn up (down to its fastest ways between its other stations). Also what changing hands means for your trains.
import { changeRoute } from './trains.js';
import { nearestBefore, trainsOffGoneTrack } from './ways.js';
import { keepFastestWays } from './track.js';
import { routeOf, routeWithout } from './plans.js';
import { announce, rivalOf, stationsOf, companyName, endGame } from './company.js';
import { MONTHS } from './rules.js';
import { YOU } from './world.js';
import { nearest, tileIndexOf } from './grid.js';
import { dissolveRival } from './rivals.js';
import { priorityLost } from './priority.js';

const LEVEL = { depot: 1, station: 2, terminal: 3 };
const warPoints = station => LEVEL[station.type] + station.improvements.length * 0.5 + (station.owner === YOU ? station.traffic : station.service ?? 0) * 0.5;
export const isLive = (game, station) => station.owner === YOU || rivalOf(game, station.owner)?.active;

// A rate war starts when a railroad lays track into a competitor's station. For a year both
// compete for the town; the better-served side wins it.
export const warAt = (game, station) => game.rateWars.find(war => war.stations[1] === station.id) ?? null;

// After losing a rate war, a railroad waits 18 months before it may start another over that station.
export const WAR_BAN_MONTHS = 18;
const monthIndex = game => game.date.year * 12 + game.date.month;
export const warBan = (game, station, owner) =>
  game.warBans.find(ban => ban.station === station.id && ban.owner === owner && ban.until > monthIndex(game)) ?? null;
export const banEnds = ban => `${MONTHS[ban.until % 12]} ${Math.floor(ban.until / 12)}`;

export function startRateWar(game, station, challenger) {
  const near = nearest(stationsOf(game, challenger).filter(own => own.id !== station.id), station);
  const city = nearestCity(game, station);
  const war = { city: city.id, stations: [(near ?? station).id, station.id], owners: [challenger, station.owner], score: [0, 0], months: 0 };
  game.rateWars.push(war);
  announce(game, `Rate war in ${city.name}!`,
    `${companyName(game, challenger)} has built into ${companyName(game, station.owner)}’s ${station.name}. In a year the better-served railroad takes it; the loser’s track around it is torn up.`, 'ratewar',
    war.owners.includes(YOU) ? { urgent: true, show: { station: station.id } } : {});
  return war;
}

const nearestCity = (game, station) => nearest(game.world.cities, station);

// After a lost war the loser's track is cleared from around the station, so it is not in the winner's way: in each of
// its networks that was joined to the station only the fastest ways between its stations there stay (track.js
// keepFastestWays); spurs, loops, dead ends and its lines into the station go. Its other networks stay as they are.
function tearUpLines(game, station, loser) {
  const nearest = loser === YOU ? nearestBefore(game) : null; // (your trains' stations nearest by rail, as the track lies now)
  const { cleared, cut } = keepFastestWays(game.world, loser, tileIndexOf(game.world, station), stationsOf(game, loser));
  if (loser === YOU) trainsOffGoneTrack(game, cleared, cut, nearest);
  game.trackVersion++;
}

function transfer(game, station, owner) {
  const was = station.owner;
  station.owner = owner;
  station.visited = true; // served by its former owner: its first train came long ago
  station.linked = owner === YOU ? undefined : false;
  game.world.trackOwner[tileIndexOf(game.world, station)] = owner;
  game.trackVersion++;
  if (was === YOU) { dropFromRoutes(game, station); priorityLost(game, station); }
}

// Your trains stop calling at a station you no longer may use.
function dropFromRoutes(game, station) {
  for (const train of game.trains) {
    if (!routeOf(train).includes(station.id)) continue;
    const route = routeWithout(train.route, station.id);
    changeRoute(game, train, route);
    if (route.length < 2) {
      announce(game, `${train.name} has lost its route`, 'Give it a new route with “Change route & cars”.', 'warning');
    }
  }
}

// A rate war that ends before its year is out says so in the news, and why; if you were the challenger, your trains
// stop calling at the station you no longer may use.
export function endWar(game, war, why) {
  war.done = true;
  const contested = game.stations[war.stations[1]];
  if (war.owners[0] === YOU && contested.owner !== YOU) dropFromRoutes(game, contested);
  announce(game, `The rate war in ${game.world.cities[war.city].name} is over`, why, 'ratewar');
}

// The rate wars between railroads A and B end (each with the news): `why` the reason, or a function of the war giving it.
export function endWarsBetween(game, railroadA, railroadB, why) {
  for (const war of game.rateWars.filter(war => !war.done && war.owners.includes(railroadA) && war.owners.includes(railroadB))) endWar(game, war, typeof why === 'function' ? why(war) : why);
  game.rateWars = game.rateWars.filter(war => !war.done);
}

// A railroad dissolved in the middle of its rate wars forfeits them (called before its stations vanish): the other
// side wins at once, taking the station from it, or keeping its own. `why`: the news's reason.
export function forfeitWars(game, owner, why) {
  for (const war of game.rateWars.filter(war => !war.done && war.owners.includes(owner))) {
    const contested = game.stations[war.stations[1]], winner = war.owners[0] === owner ? war.owners[1] : war.owners[0];
    const taken = contested.owner === owner;
    if (taken) transfer(game, contested, winner);
    war.done = true;
    announce(game, `${companyName(game, winner)} wins the rate war in ${game.world.cities[war.city].name}`,
      `${why} ${taken ? `${contested.name} passes to ${companyName(game, winner)}.` : `${companyName(game, winner)} keeps ${contested.name}.`}`, 'ratewar');
  }
  game.rateWars = game.rateWars.filter(war => !war.done);
}

export function scoreRateWars(game) {
  const lost = []; // (railroads that lost a station this month)
  for (const war of game.rateWars) {
    const contested = game.stations[war.stations[1]], [challenger, defender] = war.owners;
    if (contested.owner !== defender || !isLive(game, contested)) {
      endWar(game, war, contested.owner === challenger ? `${contested.name} belongs to ${companyName(game, challenger)} now.` : `${contested.name} has passed to ${companyName(game, contested.owner) ?? 'another railroad'}.`);
      continue;
    }
    // the challenger fights from whichever of its stations is now nearest the disputed one (a station of its may have
    // changed hands, or a takeover brought it a nearer one)
    const challengerStation = nearest(stationsOf(game, challenger).filter(station => station.id !== contested.id && isLive(game, station)), contested);
    if (!challengerStation) { endWar(game, war, `${companyName(game, challenger)} has no station left to fight it from.`); continue; }
    war.stations[0] = challengerStation.id;
    // the challenger also scores for its trains' work at the contested station (only yours are counted there)
    war.score[0] += warPoints(challengerStation) + (war.owners[0] === YOU ? contested.traffic * 0.5 : 0);
    war.score[1] += warPoints(contested);
    war.months++;
    if (war.months < 12) continue;
    const win = war.score[0] >= war.score[1] ? 0 : 1;
    const winner = war.owners[win], loser = war.owners[1 - win];
    if (win === 0) { transfer(game, contested, winner); lost.push(loser); }
    war.done = true;
    game.warBans = [...game.warBans.filter(ban => ban.until > monthIndex(game)), { station: contested.id, owner: loser, until: monthIndex(game) + WAR_BAN_MONTHS }];
    if (loser === YOU && win === 1) dropFromRoutes(game, contested); // your challenge failed: your trains no longer call there
    tearUpLines(game, contested, loser);
    announce(game, `${companyName(game, winner)} wins the rate war in ${game.world.cities[war.city].name}`,
      win === 0 ? `${contested.name} passes to ${companyName(game, winner)}; ${companyName(game, loser)}’s track around it is torn up.`
        : `${companyName(game, winner)} keeps ${contested.name}; ${companyName(game, loser)}’s track around it is torn up.`, 'ratewar');
  }
  game.rateWars = game.rateWars.filter(war => !war.done);
  // a railroad left without a station is finished: yours, the game is over; a rival's, it is dissolved
  for (const loser of new Set(lost)) {
    if (stationsOf(game, loser).length) continue;
    if (loser === YOU) endGame(game, `${game.company} has lost its last station!`, `${game.company} has lost its last station in a rate war: there is nothing left to run.`, 'Lost its last station');
    else {
      const rival = rivalOf(game, loser);
      if (rival?.active) dissolveRival(game, rival, `${rival.name} has lost its last station in a rate war.`);
    }
  }
}
