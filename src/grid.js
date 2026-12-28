// Distances on the map, in squares, between anything with an x and a y (towns, stations, industries, tiles).
// whether (x, y) is a square of the map
export const inBounds = (world, x, y) => x >= 0 && y >= 0 && x < world.w && y < world.h;
// A square's index in the world's arrays, one entry per square row by row (terrain, track, stationAt, cityAt…): of
// (x, y), of anything standing on a square (a station, town, industry, { x, y }), and back to its [x, y] (or, where
// that array would cost too much, in the pathfinding's inner loop, its x and y by tileX and tileY).
export const tileIndex = (world, x, y) => y * world.w + x;
export const tileIndexOf = (world, point) => tileIndex(world, point.x, point.y);
export const tileX = (world, i) => i % world.w;
export const tileY = (world, i) => Math.floor(i / world.w);
export const tileXY = (world, i) => [tileX(world, i), tileY(world, i)];
// a path's length, in squares (a diagonal step √2): [[x, y], …]
export const pathLength = path => path.slice(1).reduce((len, [x, y], k) => len + Math.hypot(x - path[k][0], y - path[k][1]), 0);
export const sameTile = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y; // (null, no square, is the same as none)
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// the nearest of `list` to point; of equally near ones, the first (undefined for an empty list)
export const nearest = (list, point) => list.reduce((best, item) => (best === undefined || distance(item, point) < distance(best, point) ? item : best), undefined);

// The first square around (x, y), ring by ring from `from` squares out to `to`, that `ok(index)` accepts, keeping off
// the map's edge; null if none. (Within a ring, the first in reading order.)
export function aroundFirst(world, x, y, ok, { from = 0, to }) {
  for (let r = from; r <= to; r++)
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) === r && nx > 0 && ny > 0 && nx < world.w - 1 && ny < world.h - 1 && ok(tileIndex(world, nx, ny))) return { x: nx, y: ny };
    }
  return null;
}
