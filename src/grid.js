// Distances on the map, in squares, between anything with an x and a y (towns, stations, industries, tiles).
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// the nearest of `list` to p; of equally near ones, the first (undefined for an empty list)
export const nearest = (list, p) => list.reduce((best, c) => (best === undefined || distance(c, p) < distance(best, p) ? c : best), undefined);
