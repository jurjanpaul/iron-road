// A copy of the game's source with other numbers, for the robots to play (play.mjs --src):
//   node scripts/balance/variant.mjs <name> key=value ...     → balance-out/variants/<name>/src
//   npm run balance:variant -- dearer rate=0.15 townPassengers=0.3
//   npm run balance -- --out=dearer --src=balance-out/variants/dearer/src gb,us
// The keys are below, each with where its number lives. A number that is no longer found where it was (the source has
// changed) stops the script: mend its pattern here.
import { cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';

const [name, ...pairs] = process.argv.slice(2);
if (!name || name.includes('=')) throw new Error('a name for the variant first, then key=value ...');
const dir = `balance-out/variants/${name}/src`;
const NUMBER = '[\\d.]+(?: / [\\d.]+)?';
function patch(file, pattern, to) {
  const path = `${dir}/${file}`, text = readFileSync(path, 'utf8'), from = new RegExp(pattern, 'g');
  if (!from.test(text)) throw new Error(`${file}: nothing like ${pattern}`);
  writeFileSync(path, text.replace(new RegExp(pattern, 'g'), to));
}
const times = factor => (_, before, number) => `${before}${Math.round(number * factor)}`;
const PATCHES = {
  // ---- what there is to carry (economy.js): loads a month for each town, and for each of its squares ----
  townPassengers: v => patch('economy.js', `(TOWN_SUPPLY = \\{ passengers: )${NUMBER}`, `$1${v}`),
  townMail: v => patch('economy.js', `(TOWN_SUPPLY = \\{ passengers: ${NUMBER}, mail: )${NUMBER}`, `$1${v}`),
  passengers: v => patch('economy.js', `(CITY_SUPPLY = \\{ passengers: )${NUMBER}`, `$1${v}`),
  mail: v => patch('economy.js', `(CITY_SUPPLY = \\{ passengers: ${NUMBER}, mail: )${NUMBER}`, `$1${v}`),
  // ---- fares (economy.js; a map's own level: rules.js) ----
  rate: v => patch('economy.js', `(const RATE_SCALE = )${NUMBER}`, `$1${v}`),
  taperSquares: v => patch('economy.js', `(const TAPER = \\{ squares: )${NUMBER}`, `$1${v}`),
  taperExtra: v => patch('economy.js', `(const TAPER = \\{ squares: ${NUMBER}, extra: )${NUMBER}`, `$1${v}`),
  faresNL: v => patch('rules.js', `(startYear: 1839, fares: )${NUMBER}`, `$1${v}`),
  faresEU: v => patch('rules.js', `(trainPace: ${NUMBER}, fares: )${NUMBER}`, `$1${v}`),
  faresUS: v => patch('rules.js', '(locos: LOCOS, startYear: 1830)', `$1, fares: ${v}`),
  faresGB: v => patch('rules.js', '(locos: LOCOS_GB, startYear: 1828)', `$1, fares: ${v}`),
  // ---- costs (rules.js, track.js): ...X multiplies what is there ----
  trackUpkeep: v => patch('rules.js', `(TRACK_UPKEEP = )${NUMBER}`, `$1${v}`),
  carUpkeep: v => patch('rules.js', `(CAR_UPKEEP = )${NUMBER}`, `$1${v}`),
  engineUpkeepX: v => patch('rules.js', '(price: \\d+, upkeep: )(\\d+)', times(v)),
  enginePriceX: v => patch('rules.js', '(power: \\d+, price: )(\\d+)', times(v)),
  stationUpkeepX: v => patch('rules.js', '(radius: \\d, cost: \\d+, upkeep: )(\\d+)', times(v)),
  stationCostX: v => patch('rules.js', '(radius: \\d, cost: )(\\d+)', times(v)),
  trackCostX: v => patch('track.js', '(\\[T\\.(?:CLEAR|WOODS|HILLS|MOUNTAINS)\\]: )(\\d+)', times(v)),
  wearX: v => patch('rules.js', '((?:maintained|neglected): )(\\d+)', times(v)),
  // ---- trains and time ----
  trainPace: v => patch('trains.js', `(scenario\\?\\.trainPace \\?\\? )${NUMBER}`, `$1${v}`), // (not Europe: it has its own)
  loadDays: v => patch('stations.js', `(const LOAD_DAYS = )${NUMBER}`, `$1${v}`),
  // ---- priority shipments (priority.js) ----
  priorityPerSquare: v => patch('priority.js', `(PER_SQUARE = )${NUMBER}`, `$1${v}`),
  priorityLeast: v => patch('priority.js', `(MIN_START_FEE = )${NUMBER}`, `$1${v}`),
  priorityMost: v => patch('priority.js', `(MAX_START_FEE = )${NUMBER}`, `$1${v}`),
  priorityEnds: v => patch('priority.js', `(PRIORITY_MIN_FEE = )${NUMBER}`, `$1${v}`),
  priorityOdds: v => patch('priority.js', `(ODDS = )${NUMBER}`, `$1${v}`), // each month without one
  // ---- rivals, the start, the stockholders ----
  rivalCarry: v => patch('rival-network.js', `(const RIVAL_CARRY = )${NUMBER}`, `$1${v}`),
  startCash: v => patch('game.js', '(cash: )\\d+(, bondList)', `$1${v}$2`),
  badYear: v => patch('board.js', `(const BAD_YEAR = )${NUMBER}`, `$1${v}`),
};
const changes = pairs.map(pair => pair.split('='));
for (const [key] of changes) if (!PATCHES[key]) throw new Error(`no number called ${key}; there are: ${Object.keys(PATCHES).join(', ')}`);
rmSync(`balance-out/variants/${name}`, { recursive: true, force: true });
cpSync(new URL('../../src', import.meta.url), dir, { recursive: true });
for (const [key, value] of changes) PATCHES[key](+value);
console.log(`${dir}: ${changes.map(([key, value]) => `${key} ${value}`).join(', ') || 'as the game is'}`);
