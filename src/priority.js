// Priority shipments, as in the original: now and then a shipment waits at one of your stations, to be rushed to
// another of yours. Any train of yours with a car for that cargo that calls where it waits picks it up (every one, not
// just the first), and leaves it at each station it calls at on the way ("stocks" it), where other such trains pick it
// up too. The first to bring it to its destination is paid the fee of that moment, as other income. The fee falls
// month by month; at 20,000 the shipment is cancelled.
// (The original's manual doesn't give the fee or how fast it falls: about 1,000 a kilometre, between 100,000 and
// 500,000, falling 5% a month; offered on average about once a year.)
import { announce, stationsOf } from './company.js';
import { cash } from './format.js';
import { CARGO, economyOf } from './economy.js';
import { milesBetween } from './miles.js';
import { tileRng } from './rng.js';
import { YOU } from './world.js';

export const PRIORITY_MIN_FEE = 20000;
export const PRIORITY_DECLINE = 0.05; // a month
export const MIN_START_FEE = 100000, MAX_START_FEE = 500000;
const PER_KM = 1000, ODDS = 1 / 12; // (each month without one)

export const priorityFee = game => (game.priority ? Math.round(game.priority.fee) : 0);
const cargoName = cargo => CARGO[cargo].name.toLowerCase();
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
    const others = mine.filter(station => station !== from).sort((a, b) => milesBetween(game.world, from, b) - milesBetween(game.world, from, a));
    const to = pick(others.slice(0, Math.max(1, Math.ceil(others.length / 2))));
    spec = { cargo: pick(cars), from: from.id, to: to.id };
  }
  const fromStation = game.stations[spec.from], toStation = game.stations[spec.to];
  const km = milesBetween(game.world, fromStation, toStation) * 1.609;
  const fee = Math.min(MAX_START_FEE, Math.max(MIN_START_FEE, Math.round((km * PER_KM) / 1000) * 1000));
  game.priority = { cargo: spec.cargo, from: spec.from, to: spec.to, fee, stocked: [spec.from], since: game.day };
  announce(game, `Priority shipment: ${CARGO[spec.cargo].name} for ${toStation.name}`,
    `A consignment of ${cargoName(spec.cargo)} waits at ${fromStation.name}, to be rushed to ${toStation.name}. Any train of yours with a ${cargoName(spec.cargo)} car that calls at ${fromStation.name} picks it up. Delivered now it pays ${cash(game, fee)}; the fee falls every month, and at ${cash(game, PRIORITY_MIN_FEE)} the shipment is cancelled.`, 'priority', { urgent: true, show: { station: spec.from } });
  return game.priority;
}

// Each month: the fee falls (cancelled at 20,000); without a shipment, now and then a new one.
export function priorityMonthly(game) {
  const shipment = game.priority;
  if (shipment) {
    shipment.fee *= 1 - PRIORITY_DECLINE;
    if (shipment.fee <= PRIORITY_MIN_FEE) {
      announce(game, 'Priority shipment cancelled', `The ${cargoName(shipment.cargo)} for ${game.stations[shipment.to].name} was not delivered in time.`, 'priority-end');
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
  announce(game, 'Priority shipment cancelled', `${station.name} is no longer yours: the ${cargoName(shipment.cargo)} for ${game.stations[shipment.to].name} cannot be delivered.`, 'priority-end');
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
    announce(game, 'Priority shipment delivered!', `${train.name} brings the ${cargoName(shipment.cargo)} into ${station.name}: ${cash(game, fee)}.`, 'priority-end', { front: true });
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
