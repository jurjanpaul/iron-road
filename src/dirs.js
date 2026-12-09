// 8 compass directions, clockwise from north: N NE E SE S SW W NW
export const DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

export const opposite = d => (d + 4) % 8;
export const isDiagonal = d => d % 2 === 1;
// a step's length, in squares: a diagonal √2
export const stepLength = d => (isDiagonal(d) ? Math.SQRT2 : 1);

// Rail can curve at most 45 degrees per tile: a right angle needs two tiles.
export function turnOk(fromDir, toDir) {
  const diff = Math.abs(fromDir - toDir) % 8;
  return Math.min(diff, 8 - diff) <= 1;
}
