// Running a game on in a test, a little at a time (`step` days): `runWhile` as long as `going()` holds, for at most
// `days`; `runFor` for `days`.
import { advance } from '../src/game.js';

export function runWhile(g, going, days = 300, step = 0.05) {
  for (let d = 0; d < days && going(); d += step) advance(g, step);
}
export const runFor = (g, days, step = 0.05) => runWhile(g, () => true, days, step);
