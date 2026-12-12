// Running a game on in a test, a little at a time (`step` days): `runWhile` as long as `going()` holds, for at most
// `days`; `runFor` for `days`.
import { advance } from '../src/game.js';

export function runWhile(game, going, days = 300, step = 0.05) {
  for (let day = 0; day < days && going(); day += step) advance(game, step);
}
export const runFor = (game, days, step = 0.05) => runWhile(game, () => true, days, step);
