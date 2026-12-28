// One robot game, told as it goes: every line built, every bond, each year's books.
//   node scripts/balance/one.mjs <map> <player> <seed> <years>      (BALANCE_SRC: another source folder, as play.mjs --src)
import { play } from './robots.mjs';

const [map = 'gb', player = 'beginner', seed = '1', years = '10'] = process.argv.slice(2);
const result = play({ map, vary: +seed, years: +years, policy: player, trace: true });
const k = amount => `${Math.round(amount / 1e3)}k`;
for (const y of result.yearly) {
  console.log(`${y.year}: revenue ${k(y.revenue)}, other ${k(y.other)}, costs ${k(y.costs)}, interest ${k(y.interest)}, net ${k(y.net)}, cash ${k(y.cash)}, bonds ${k(y.bonds)}, book ${k(y.book)}, share ${y.price}, mood ${y.mood}, `
    + `${y.trains} trains, ${y.stations} stations, new: ${y.newLines} lines ${y.newTrains} trains, ${y.climate}; rivals ${y.rivals.map(rival => `${k(rival.value)}/${rival.stations}`).join(' ')}`);
}
console.log(result.over ? `out of office: ${result.over}, in year ${result.overYear}` : 'still in office', JSON.stringify(result.stats));
