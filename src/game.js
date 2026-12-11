// A game: its world and state (createGame), and time passing (advance): each day the trains run, each month and
// year the economy, rivals, towns and books move on. The other game modules' public names are exported from here too,
// so the rest of the code uses this one module for the game's rules.
import { newEconomy, climate, climateMonthly, CLIMATES } from './climate.js';
import { generateEU } from './maps/eu.js';
import { generateGB } from './maps/gb.js';
import { generateUS } from './maps/us.js';
import { generateNL } from './maps/nl.js';
import { rivalsMonthly, rivalsYearly } from './rivals.js';
import { seedState } from './rng.js';
import { monthlyMarket, newStock, splitStocks } from './stocks.js';
import { generateWorld } from './world.js';
import { newLedger, announce, openStations } from './company.js';
import { annualCosts } from './finance.js';
import { judgeStockholders, newBoard, JUDGED_FROM } from './board.js';
import { priorityMonthly } from './priority.js';
import { growIndustries, growCities, openIndustries } from './growth.js';
import { DAYS_PER_MONTH, SCENARIOS, WEAR, OVERDRAFT_RATE, BOND_SIZE, DEFAULT_COMPANY } from './rules.js';
import { stationsMonthly, refreshStation } from './stations.js';
import { stepTrain, trainMaintenance } from './trains.js';
import { cash } from './format.js';

// The map for a game. A real map when a map is named without a seed, its town sizes and industries shifted by `vary`
// (a seed for the game; none: always the same); with a seed and no map, the small generated map, for tests.
export function worldFor(spec) {
  if (spec.seed !== undefined) return generateWorld({ seed: spec.seed, w: spec.w, h: spec.h });
  return ({ gb: generateGB, eu: generateEU, nl: generateNL }[spec.map] ?? generateUS)({ vary: spec.vary });
}

export function createGame({ seed, w = 144, h = 96, world, map, company, vary } = {}) {
  // (a map that changes for new games, so that saves no longer bring it back, is a new save format: see save.js)
  const spec = world ? null : map && seed === undefined ? { map, ...(vary != null ? { vary } : {}) } : { map: 'us', seed: seed ?? 'rails', w, h };
  map = spec?.map ?? map ?? 'us';
  const scenario = SCENARIOS[map] ?? SCENARIOS.us, year = scenario.startYear;
  return {
    // how to regenerate the map when loading a saved game (null: a hand-made world)
    worldSpec: spec,
    company: company || DEFAULT_COMPANY[map] || DEFAULT_COMPANY.us,
    world: world ?? worldFor(spec),
    scenario,
    startYear: year, // the map's era: 1830, or 1900 for Europe; freight rates fall from it
    day: 0,
    date: { year, month: 0, day: 1 },
    cash: 1000000, bondList: [{ amount: BOND_SIZE, rate: CLIMATES[newEconomy().state].bond, issued: year }], // (half the capital: a bond at the rate for a first one)
    get bonds() { return this.bondList.reduce((sum, bond) => sum + bond.amount, 0); },
    stations: [], trains: [], trainSeq: 0,
    news: [], newsSeq: 0,
    revenueTotal: 0,
    ledger: newLedger(), reports: [],
    events: [], // what the screen has yet to show: towns grown ({ kind: 'town' }), industries opened ('industry'); not saved
    trackVersion: 0, routeCache: new Map(),
    // the wider world of business
    rivals: [], rateWars: [], warBans: [], over: null,
    economy: newEconomy(),
    stock: newStock(),
    board: newBoard(), bankruptcies: 0,
    rngState: seedState(`${seed ?? vary ?? 'rails'}-business`), // the business news of this game
  };
}

function monthly(game) {
  const change = climateMonthly(game);
  if (change) announce(game, change.headline, change.body, 'economy');
  const more = climate(game).supply; // good times bring more cargo
  stationsMonthly(game, more);
  rivalsMonthly(game);
  monthlyMarket(game);
  priorityMonthly(game);
}

function yearly(game) {
  growIndustries(game);
  growCities(game);
  openStations(game).forEach(station => refreshStation(game, station));
  const costs = annualCosts(game);
  game.cash -= costs.upkeep + costs.interest;
  for (const key of ['trainMaint', 'trackMaint', 'stationMaint', 'interest']) game.ledger[key] += costs[key];
  // as in the original: a negative cash position at the year end is charged 12%
  if (game.cash < 0) { const overdraft = Math.round(-game.cash * OVERDRAFT_RATE); game.cash -= overdraft; game.ledger.interest += overdraft; }
  for (const train of game.trains) {
    train.lastYear = { revenue: train.revenueYear, maint: trainMaintenance(game, train) }; // for the train's report
    train.wear += train.serviced ? WEAR.maintained : WEAR.neglected; train.serviced = false;
  }
  const ledger = game.ledger;
  const report = { year: game.date.year, ...ledger, net: ledger.revenue + (ledger.other ?? 0) - ledger.trainMaint - ledger.trackMaint - ledger.stationMaint - ledger.interest, cash: game.cash, bonds: game.bonds };
  game.reports.push(report);
  announce(game, `Annual Report for ${game.date.year}`, '', 'report', { year: game.date.year });
  // the stockholders' verdict on the year, in the report (once they judge), and their news after it
  judgeStockholders(game);
  if (game.board.prices.length >= JUDGED_FROM) report.mood = game.board.mood;
  rivalsYearly(game);
  splitStocks(game); // (the new year's stock: after the stockholders have judged the old one's)
  for (const train of game.trains) train.revenueYear = 0;
  game.ledger = newLedger();
}

// A new engine on the market, at the start of its year: an advertisement in the news (not urgent).
function advertiseEngines(game) {
  for (const loco of game.scenario.locos.filter(loco => loco.year === game.date.year)) {
    announce(game, `Now available: the ${loco.name}`,
      `A ${loco.wheels} of ${loco.mph} miles an hour that draws ${loco.power} carriages at speed, to be had at any engine shop of your railroad for ${cash(game, loco.price)}.`,
      'engine', { loco: loco.id });
  }
}
function tickCalendar(game, before) {
  const d0 = Math.floor(before), d1 = Math.floor(game.day);
  for (let d = d0 + 1; d <= d1; d++) {
    if (d % DAYS_PER_MONTH !== 0) continue;
    monthly(game);
    if (game.date.month === 11) { yearly(game); game.date.month = 0; game.date.year++; openIndustries(game); advertiseEngines(game); }
    else game.date.month++;
  }
  game.date.day = 1 + (d1 % DAYS_PER_MONTH);
}

export function advance(game, days) {
  let remaining = days;
  while (remaining > 1e-9) {
    const dt = Math.min(0.25, remaining);
    const before = game.day;
    game.day += dt;
    for (const train of game.trains) stepTrain(game, train, dt);
    tickCalendar(game, before);
    remaining -= dt;
  }
}

// the game's rules, from its modules
export { MONTHS, STATION_TYPES, LOCOS, LOCOS_GB, LOCOS_EU, SCENARIOS, CAR_PRICE, CAR_UPKEEP, WEAR, SERVICED_SHARE, TRACK_UPKEEP, OVERDRAFT_RATE, MAX_CARS, MAX_STOPS, BOND_SIZE, IMPROVEMENTS, DEFAULT_COMPANY, GAME_SPEEDS, daysPerSecond } from './rules.js';
export { fmtDate, announce, rivalOf, stationsOf, openStations, spend, companyName, companies, stockOf } from './company.js';
export { loadDays, nextStationType, upgradeStation, refreshStation, buyImprovement, deliveryRevenue, canPlaceStation, competitorAreaAt, stationProblem, placeStation, callable, mainStation, stationUpkeep } from './stations.js';
export { routeProblem, planProblem, routeWithout, leavesWith, planOf, carsNeeded, wagonsNeeded, simplifyPlan, routeOf, routeFrom, stopStation, routeCargo, stopCargo } from './plans.js';
export { trackLost, nearestByRail } from './ways.js';
export { ownedCars, availableLocos, trainSpeed, engineShopFor, buyTrain, refitTrain, trainById, retireTrain, renameTrain, TRAIN_NAME_MAX, replaceEngine, changeRoute, trainMaintenance, trainBookValue, loadByType, standsAt, stopNow, stopNext, carTypes, wagonsOf } from './trains.js';
export { trackCost, trackSegments, layTrack, layStep, tearUp } from './construction.js';
export { offerPriority, priorityFee } from './priority.js';
export { townOffer, acceptTownOffer } from './town-offers.js';
export { bookValue } from './valuation.js';
export { annualCosts, nextBondRate, issueBond, repayBond, canIssueBond, declareBankruptcy, bankruptcyPlan, trackBanned, RESTARTED_SHARES, BOND_RATE_LIMIT } from './finance.js';
