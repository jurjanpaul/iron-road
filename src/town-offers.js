// A town's council buying new shares when your railway first reaches it. In the original, "the local city leaders may
// offer to buy 10,000 new shares" at the market price when you build into a new city, and you may accept or not. How
// often, and what a town can afford, it doesn't say: here a village offers 1 time in 5, a town 1 in 3, a city 1 in 2,
// and only while the shares cost no more than its budget (so as your price climbs, villages stop offering first,
// then towns; cities can always afford them, a split keeping the price under about 100). And not before the
// railroad's first annual report: a new railroad has no name yet, and a new player enough to think about.
import { servesTown } from './rival-network.js';
import { openStations } from './company.js';
import { BLOCK } from './rules.js';
import { nextRandom } from './rng.js';
import { YOU } from './world.js';
import { refuse } from './lang/index.js';

export const OFFER_CHANCE = [0, 0.2, 1 / 3, 0.5]; // by town size: village, town, city
export const TOWN_BUDGET = [0, 100000, 300000, 1000000];
const OFFERS_FROM = 1; // annual reports: not before the first (towns reached in the first year make no offer)

// After your station is built: an offer from the biggest town it newly brings onto your railway, or null.
// { city, name, shares, price, amount }. Each town has its one chance, when your railway first reaches it.
// (roll: the chance, decided; by default the game's own dice)
export function townOffer(game, station, roll = null) {
  if (station.owner !== YOU) return null;
  if ((game.reports?.length ?? 0) < OFFERS_FROM) return null; // a new railroad: no name yet that a council would buy into
  const asked = new Set(game.townsAsked ?? []);
  const yours = openStations(game).filter(other => other !== station && other.owner === YOU);
  const towns = game.world.cities.filter(town => !asked.has(town.id) && servesTown(game, station, town.id) && !yours.some(other => servesTown(game, other, town.id)));
  if (!towns.length) return null;
  game.townsAsked = [...asked, ...towns.map(town => town.id)];
  const city = towns.reduce((biggest, town) => (town.size > biggest.size ? town : biggest));
  const price = game.stock.price, amount = BLOCK * price;
  if (amount > TOWN_BUDGET[city.size]) return null; // more than it can afford
  if ((roll ?? nextRandom(game)) >= OFFER_CHANCE[city.size]) return null;
  return { city: city.id, name: city.name, shares: BLOCK, price, amount };
}

// Accepting: new shares, all to the public; the money to your railroad, with no broker's fee.
export function acceptTownOffer(game, offer) {
  if (offer.done) return refuse('offerTaken');
  offer.done = true;
  game.stock.shares += offer.shares;
  game.cash += offer.amount;
  return { ok: true };
}
