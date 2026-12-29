// Priority shipments, as in the original: now and then a shipment waits at one of your stations, to be rushed to
// another of yours. Any train of yours with a car for that cargo that calls where it waits picks it up (every one, not
// just the first), and leaves it at each station it calls at on the way ("stocks" it), where other such trains pick it
// up too. The first to bring it to its destination is paid the fee of that moment, as other income. The fee falls
// month by month; at 10,000 the shipment is cancelled.
// (The original's manual doesn't give the fee or how fast it falls: 2,000 a square, between 20,000 and 100,000, falling
// 5% a month; offered on average about once a year. By the square, so that it is worth the same on every map, and
// about as much as two dozen ordinary loads over that distance: worth a train out of its way, not a fortune. At half
// that, players and robots alike let the shipments expire; at 3,000 a beginner's railroad lives off them.)
import { tell, stationsOf, inMoney } from './company.js';
import { titleOf } from './titles.js';
import { economyOf } from './economy.js';
import { tileRng } from './rng.js';
import { distance } from './grid.js';
import { YOU } from './world.js';

export const PRIORITY_MIN_FEE = 10000;
export const PRIORITY_DECLINE = 0.05; // a month
export const MIN_START_FEE = 20000, MAX_START_FEE = 100000;
const PER_SQUARE = 2000, ODDS = 1 / 12; // (each month without one)

export const priorityFee = game => (game.priority ? Math.round(game.priority.fee) : 0);
const carTypes = train => train.wagons.map(wagon => wagon.type);
// the shipments' own luck, so that they leave the rest of the game's (rivals, markets) as it was: from a number taken
// once from the game's business luck, and the month
const luck = (game, salt) => tileRng((game.priorityLuck ??= game.rngState), Math.floor(game.day / 30), 0, salt);

// Offer a shipment (`spec` for tests; otherwise chosen: a cargo of this map, two stations of yours far apart).
export function offerPriority(game, spec = null) {
  const mine = stationsOf(game, YOU);
  if (!spec) {
    if (mine.length < 2) return null;
    const rand = luck(game, 2), cars = economyOf(game.world).cars, pick = list => list[Math.floor(rand() * list.length) % list.length];
    const from = pick(mine);
    // the destination: one of the farther half of your other stations
    const others = mine.filter(station => station !== from).sort((a, b) => distance(from, b) - distance(from, a));
    const to = pick(others.slice(0, Math.max(1, Math.ceil(others.length / 2))));
    spec = { cargo: pick(cars), from: from.id, to: to.id };
  }
  const fromStation = game.stations[spec.from], toStation = game.stations[spec.to];
  const fee = Math.min(MAX_START_FEE, Math.max(MIN_START_FEE, Math.round((distance(fromStation, toStation) * PER_SQUARE) / 1000) * 1000));
  game.priority = { cargo: spec.cargo, from: spec.from, to: spec.to, fee, stocked: [spec.from], since: game.day };
  tell(game, 'priority.offered', { goods: spec.cargo, from: titleOf(fromStation), to: titleOf(toStation), fee: inMoney(game, fee), least: inMoney(game, PRIORITY_MIN_FEE) },
    'priority', { urgent: true, show: { station: spec.from } });
  return game.priority;
}

// Each month: the fee falls (cancelled at 20,000); without a shipment, now and then a new one.
export function priorityMonthly(game) {
  const shipment = game.priority;
  if (shipment) {
    shipment.fee *= 1 - PRIORITY_DECLINE;
    if (shipment.fee <= PRIORITY_MIN_FEE) {
      tell(game, 'priority.late', { goods: shipment.cargo, to: titleOf(game.stations[shipment.to]) }, 'priority-end');
      endPriority(game);
    }
    return;
  }
  if (luck(game, 1)() < ODDS) offerPriority(game);
}

// A station of the shipment's is no longer yours: it cannot be delivered, and is cancelled.
export function priorityLost(game, station) {
  const shipment = game.priority;
  if (!shipment || (shipment.from !== station.id && shipment.to !== station.id)) return;
  tell(game, 'priority.lost', { goods: shipment.cargo, station: titleOf(station), to: titleOf(game.stations[shipment.to]) }, 'priority-end');
  endPriority(game);
}

function endPriority(game) {
  game.priority = null;
  for (const train of game.trains) train.priority = false;
}

// A train of yours calling at a station: delivers it (paid), or picks it up, or leaves it there for others.
export function priorityAt(game, train, station) {
  const shipment = game.priority;
  if (!shipment || station.owner !== YOU) return;
  const carries = carTypes(train).includes(shipment.cargo);
  if (train.priority && station.id === shipment.to) {
    const fee = Math.round(shipment.fee);
    game.cash += fee; game.ledger.other = (game.ledger.other ?? 0) + fee; // (other income: not freight revenue)
    tell(game, 'priority.delivered', { goods: shipment.cargo, train: titleOf(train), station: titleOf(station), fee: inMoney(game, fee) }, 'priority-end', { front: true });
    endPriority(game);
    return;
  }
  if (train.priority && !shipment.stocked.includes(station.id)) shipment.stocked.push(station.id);
  else if (!train.priority && carries && shipment.stocked.includes(station.id)) train.priority = true;
}

// A train without the car any more (refitted) can't carry it on (it still waits where it was left).
export function priorityRefit(train, game) {
  if (train.priority && !carTypes(train).includes(game.priority?.cargo)) train.priority = false;
}
