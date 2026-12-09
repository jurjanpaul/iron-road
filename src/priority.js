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

export const priorityFee = g => (g.priority ? Math.round(g.priority.fee) : 0);
const cargoName = c => CARGO[c].name.toLowerCase();
const carTypes = train => train.wagons.map(w => w.type);
// the shipments' own luck, so that they leave the rest of the game's (rivals, markets) as it was: from a number taken
// once from the game's business luck, and the month
const luck = (g, salt) => tileRng((g.priorityLuck ??= g.rngState), Math.floor(g.day / 30), 0, salt);

// Offer a shipment (`spec` for tests; otherwise chosen: a cargo of this map, two stations of yours far apart).
export function offerPriority(g, spec = null) {
  const mine = stationsOf(g, YOU);
  if (!spec) {
    if (mine.length < 2) return null;
    const rand = luck(g, 2), cars = economyOf(g.world).cars, pick = list => list[Math.floor(rand() * list.length) % list.length];
    const from = pick(mine);
    // the destination: one of the farther half of your other stations
    const others = mine.filter(s => s !== from).sort((a, b) => milesBetween(g.world, from, b) - milesBetween(g.world, from, a));
    const to = pick(others.slice(0, Math.max(1, Math.ceil(others.length / 2))));
    spec = { cargo: pick(cars), from: from.id, to: to.id };
  }
  const a = g.stations[spec.from], b = g.stations[spec.to];
  const km = milesBetween(g.world, a, b) * 1.609;
  const fee = Math.min(MAX_START_FEE, Math.max(MIN_START_FEE, Math.round((km * PER_KM) / 1000) * 1000));
  g.priority = { cargo: spec.cargo, from: spec.from, to: spec.to, fee, stocked: [spec.from], since: g.day };
  announce(g, `Priority shipment: ${CARGO[spec.cargo].name} for ${b.name}`,
    `A consignment of ${cargoName(spec.cargo)} waits at ${a.name}, to be rushed to ${b.name}. Any train of yours with a ${cargoName(spec.cargo)} car that calls at ${a.name} picks it up. Delivered now it pays ${cash(g, fee)}; the fee falls every month, and at ${cash(g, PRIORITY_MIN_FEE)} the shipment is cancelled.`, 'priority', { urgent: true, show: { station: spec.from } });
  return g.priority;
}

// Each month: the fee falls (cancelled at 20,000); without a shipment, now and then a new one.
export function priorityMonthly(g) {
  const p = g.priority;
  if (p) {
    p.fee *= 1 - PRIORITY_DECLINE;
    if (p.fee <= PRIORITY_MIN_FEE) {
      announce(g, 'Priority shipment cancelled', `The ${cargoName(p.cargo)} for ${g.stations[p.to].name} was not delivered in time.`, 'priority-end');
      endPriority(g);
    }
    return;
  }
  if (luck(g, 1)() < ODDS) offerPriority(g);
}

// A station of the shipment's is no longer yours: it cannot be delivered, and is cancelled.
export function priorityLost(g, station) {
  const p = g.priority;
  if (!p || (p.from !== station.id && p.to !== station.id)) return;
  announce(g, 'Priority shipment cancelled', `${station.name} is no longer yours: the ${cargoName(p.cargo)} for ${g.stations[p.to].name} cannot be delivered.`, 'priority-end');
  endPriority(g);
}

function endPriority(g) {
  g.priority = null;
  for (const t of g.trains) t.priority = false;
}

// A train of yours calling at a station: delivers it (paid), or picks it up, or leaves it there for others.
export function priorityAt(g, train, station) {
  const p = g.priority;
  if (!p || station.owner !== YOU) return;
  const carries = carTypes(train).includes(p.cargo);
  if (train.priority && station.id === p.to) {
    const fee = Math.round(p.fee);
    g.cash += fee; g.ledger.other = (g.ledger.other ?? 0) + fee; // (other income: not freight revenue)
    announce(g, 'Priority shipment delivered!', `${train.name} brings the ${cargoName(p.cargo)} into ${station.name}: ${cash(g, fee)}.`, 'priority-end', { front: true });
    endPriority(g);
    return;
  }
  if (train.priority && !p.stocked.includes(station.id)) p.stocked.push(station.id);
  else if (!train.priority && carries && p.stocked.includes(station.id)) train.priority = true;
}

// A train without the car any more (refitted) can't carry it on (it still waits where it was left).
export function priorityRefit(train, g) {
  if (train.priority && !carTypes(train).includes(g.priority?.cargo)) train.priority = false;
}
