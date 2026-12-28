// Robot players play a round of games, and the round is summed up (report.mjs).
//   node scripts/balance/play.mjs [--out=name] [--src=folder] [maps] [players] [seeds] [years] [stop at this much cash]
//   npm run balance                                  all four maps, beginner, average and expert, two games each, 20 years
//   npm run balance -- gb,us novice,beginner 1,2,3 30
//   npm run balance -- --out=dearer --src=balance-out/variants/dearer/src    (a copy with other numbers: variant.mjs)
// A player with changes: average+maxPerLine=1+priority=false (robots.mjs, POLICIES). Europe's towns lie far apart:
// there the beginner and the average player look further (EUROPE below) unless a range is given.
// Each game is kept in balance-out/<name>/<map>-<player>-<seed>.json (not in git).
import { writeFileSync, mkdirSync } from 'node:fs';

const options = Object.fromEntries(process.argv.slice(2).filter(arg => arg.startsWith('--')).map(arg => arg.slice(2).split('=')));
const [maps = 'nl,gb,us,eu', players = 'beginner,average,expert', seeds = '1,2', years = '20', stop = '60000000'] = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
if (options.src) process.env.BALANCE_SRC = options.src;
const { play } = await import('./robots.mjs'), { report } = await import('./report.mjs');
const out = `balance-out/${options.out ?? 'now'}`;
mkdirSync(out, { recursive: true });
const EUROPE = { beginner: 'beginner+maxDist=30', average: 'average+maxDist=36' };
for (const map of maps.split(',')) for (const player of players.split(',')) for (const seed of seeds.split(',')) {
  const began = Date.now(), policy = map === 'eu' ? EUROPE[player] ?? player : player;
  const { game: _game, ...result } = play({ map, vary: +seed, years: +years, policy, stopCash: +stop });
  writeFileSync(`${out}/${map}-${player}-${seed}.json`, JSON.stringify({ ...result, policy: player }));
  const last = result.yearly.at(-1);
  console.log(`${map} ${player} ${seed}: ${result.yearly.length} years${result.over ? `, out (${result.over})` : ''}, net ${last?.net}, cash ${last?.cash}, ${last?.trains} trains (${Math.round((Date.now() - began) / 1000)} s)`);
}
report(out);
