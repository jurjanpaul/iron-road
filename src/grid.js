// Distances on the map, in squares, between anything with an x and a y (towns, stations, industries, tiles).
// whether (x, y) is a square of the map
export const inBounds = (world, x, y) => x >= 0 && y >= 0 && x < world.w && y < world.h;
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// the nearest of `list` to p; of equally near ones, the first (undefined for an empty list)
export const nearest = (list, p) => list.reduce((best, c) => (best === undefined || distance(c, p) < distance(best, p) ? c : best), undefined);

// The first square around (x, y), ring by ring from `from` squares out to `to`, that `ok(index)` accepts, keeping off
// the map's edge; null if none. (Within a ring, the first in reading order.)
export function aroundFirst(world, x, y, ok, { from = 0, to }) {
  for (let r = from; r <= to; r++)
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) === r && nx > 0 && ny > 0 && nx < world.w - 1 && ny < world.h - 1 && ok(ny * world.w + nx)) return { x: nx, y: ny };
    }
  return null;
}
