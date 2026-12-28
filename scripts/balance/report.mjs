// A round of robot games summed up: per map and player the median net profit year by year, who was thrown out, and
// how busy the game was.   node scripts/balance/report.mjs [balance-out/<name>] [maps] [players]
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const load = dir => readdirSync(dir).filter(file => file.endsWith('.json')).map(file => JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')));
const median = list => { const sorted = list.filter(value => value != null && !Number.isNaN(value)).sort((a, b) => a - b); return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : NaN; };
const short = amount => (Number.isNaN(amount) ? '-' : Math.abs(amount) >= 1e6 ? `${(amount / 1e6).toFixed(1)}M` : `${Math.round(amount / 1e3)}k`);
const YEARS = [1, 2, 3, 5, 8, 10, 15, 20, 30];
const PLAY = { eu: 1 }; // days a second at Play (the others: 2)

// the games of one map and player
function summary(set, map) {
  const at = (year, key) => median(set.map(game => game.yearly[year - 1]?.[key]));
  const firstYear = test => median(set.map(game => { const k = game.yearly.findIndex(test); return k < 0 ? 99 : k + 1; }));
  const sum = (game, key, years) => game.yearly.slice(0, years).reduce((total, year) => total + year[key], 0);
  const buys = (from, to) => median(set.map(game => { const years = game.yearly.slice(from - 1, to); return years.length ? years.reduce((total, year) => total + year.newLines + year.newTrains, 0) / years.length : NaN; }));
  const seconds = perYear => (perYear > 0 ? `${Math.round((360 / (PLAY[map] ?? 2)) / perYear)} s` : '-');
  return {
    net: YEARS.map(year => at(year, 'net')),
    out: set.filter(game => game.over).map(game => `${game.over} in year ${game.yearly.length}`).join(', ') || 'none',
    costs: median(set.map(game => (sum(game, 'costs', 10) + sum(game, 'interest', 10)) / Math.max(1, sum(game, 'revenue', 10)))),
    priority: median(set.map(game => game.stats.prioFees / Math.max(1, game.yearly.length))),
    rich: firstYear(year => year.cash >= 5e6),
    rival: median(set.map(game => { const year = game.yearly[Math.min(9, game.yearly.length - 1)]; return year ? Math.max(0, ...year.rivals.map(rival => rival.value)) / Math.max(1, year.book) : NaN; })),
    lost: median(set.map(game => game.stats.lost)),
    early: seconds(buys(1, 3)), later: seconds(buys(4, 10)),
    trains: at(10, 'trains'), stations: at(10, 'stations'),
  };
}

export function report(dir, maps = ['nl', 'gb', 'us', 'eu'], players = null) {
  const games = load(dir);
  for (const map of maps) {
    const here = games.filter(game => game.map === map);
    if (!here.length) continue;
    console.log(`\n${dir}, ${map}: net profit a year (median)`);
    console.log(`${'player'.padEnd(24)}${YEARS.map(year => `y${year}`.padStart(7)).join('')}`);
    for (const player of players ?? [...new Set(here.map(game => game.policy))]) {
      const set = here.filter(game => game.policy === player);
      if (!set.length) continue;
      const s = summary(set, map);
      console.log(`${player.padEnd(24)}${s.net.map(net => short(net).padStart(7)).join('')}   (${set.length} games; out of office: ${s.out})`);
      console.log(`${''.padEnd(24)}costs ${(s.costs * 100).toFixed(0)}% of revenue; priority shipments ${short(s.priority)} a year; 5M in cash in year ${s.rich}; best rival in year 10 ${(s.rival * 100).toFixed(0)}% of you; `
        + `${s.lost} stations lost; a purchase every ${s.early} at Play in years 1-3, every ${s.later} in years 4-10; year 10: ${s.trains} trains, ${s.stations} stations`);
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir = 'balance-out/now', maps, players] = process.argv.slice(2);
  report(dir, maps?.split(','), players?.split(','));
}
