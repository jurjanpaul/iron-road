import { tileIndex } from './grid.js';
// What a click on square (x, y) selects: only what is on that very square.
// trainAt(x, y) returns the id of a train whose engine is on that square, or null.
export function pickAt(game, x, y, trainAt) {
  const i = tileIndex(game.world, x, y);
  if (game.world.stationAt[i] >= 0) return { kind: 'station', id: game.world.stationAt[i] };
  if (game.world.industryAt[i] >= 0) return { kind: 'industry', id: game.world.industryAt[i] };
  const train = trainAt(x, y);
  if (train != null) return { kind: 'train', id: train };
  return { kind: 'tile', x, y };
}
