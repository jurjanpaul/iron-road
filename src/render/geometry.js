import { DIRS, opposite } from '../dirs.js';

const edge = (cx, cy, d, S) => [cx + (DIRS[d][0] * S) / 2, cy + (DIRS[d][1] * S) / 2];

function quad(p0, ctrl, p1, t) {
  const u = 1 - t;
  return [u * u * p0[0] + 2 * u * t * ctrl[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * ctrl[1] + t * t * p1[1]];
}

function sampleSegment(p0, p1, ctrl, n) {
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    pts.push(ctrl ? quad(p0, ctrl, p1, t) : [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]);
  }
  return pts;
}

export function samplePiece(piece, x, y, S, n = 8) {
  const centre = [(x + 0.5) * S, (y + 0.5) * S];
  if (piece.kind === 'stub') return sampleSegment(centre, edge(centre[0], centre[1], piece.a, S), null, 2);
  const p0 = edge(centre[0], centre[1], piece.a, S), p1 = edge(centre[0], centre[1], piece.b, S);
  return sampleSegment(p0, p1, piece.kind === 'curve' ? centre : null, piece.kind === 'curve' ? n : 2);
}

function dirBetween([ax, ay], [bx, by]) {
  return DIRS.findIndex(([dx, dy]) => dx === bx - ax && dy === by - ay);
}

// Smooth polyline a train follows along a list of tiles (centre to centre).
export function routePolyline(tiles, S) {
  const pts = [];
  const push = arr => arr.forEach(p => {
    const last = pts.at(-1);
    if (!last || Math.hypot(last[0] - p[0], last[1] - p[1]) > 1e-6) pts.push(p);
  });
  tiles.forEach((tile, k) => {
    const centre = [(tile[0] + 0.5) * S, (tile[1] + 0.5) * S];
    const inE = k > 0 ? dirBetween(tile, tiles[k - 1]) : -1;
    const out = k < tiles.length - 1 ? dirBetween(tile, tiles[k + 1]) : -1;
    if (inE < 0) push(sampleSegment(centre, edge(centre[0], centre[1], out, S), null, 2));
    else if (out < 0) push(sampleSegment(edge(centre[0], centre[1], inE, S), centre, null, 2));
    else if (opposite(inE) === out) push(sampleSegment(edge(centre[0], centre[1], inE, S), edge(centre[0], centre[1], out, S), null, 2));
    else push(sampleSegment(edge(centre[0], centre[1], inE, S), edge(centre[0], centre[1], out, S), centre, 8));
  });
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, length: cum.at(-1) };
}

export function pointAt(poly, dist) {
  const { pts, cum } = poly;
  if (pts.length < 2) return { x: pts[0][0], y: pts[0][1], angle: 0 };
  if (dist <= 0) {
    const a = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]);
    return { x: pts[0][0] + Math.cos(a) * dist, y: pts[0][1] + Math.sin(a) * dist, angle: a };
  }
  if (dist >= poly.length) {
    const n = pts.length - 1;
    return { x: pts[n][0], y: pts[n][1], angle: Math.atan2(pts[n][1] - pts[n - 1][1], pts[n][0] - pts[n - 1][0]) };
  }
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= dist) lo = m; else hi = m; }
  const t = (dist - cum[lo]) / (cum[hi] - cum[lo] || 1);
  const [x0, y0] = pts[lo], [x1, y1] = pts[hi];
  return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, angle: Math.atan2(y1 - y0, x1 - x0) };
}

// A train's trail: the stretch of track it has just run along, followed by the leg
// it is on now. Wagons are placed behind the engine along this trail, so at a station
// they finish the journey in before following it out (folding over if it reverses).
// `hiddenBefore` marks where the train was born inside a station: wagons further back
// than that haven't been pulled out yet.
// A trail cut short at distance `at` along it (where a train on its way took a new way: the new leg goes on from there).
export function cutTrail(trail, at) {
  const pts = [], cum = [];
  trail.pts.forEach((p, i) => { if (trail.cum[i] < at) { pts.push(p); cum.push(trail.cum[i]); } });
  const end = pointAt(trail, at);
  pts.push([end.x, end.y]); cum.push(at);
  return { pts, cum, length: at, legStart: Math.min(trail.legStart, at), hiddenBefore: trail.hiddenBefore };
}

export function extendTrail(trail, leg, keep = 400) {
  const pts = [];
  let hiddenBefore = 0;
  if (trail) {
    const from = Math.max(0, trail.length - keep);
    const p0 = pointAt(trail, from);
    pts.push([p0.x, p0.y]);
    trail.pts.forEach((p, i) => { if (trail.cum[i] > from) pts.push(p); });
    hiddenBefore = trail.hiddenBefore < from ? -Infinity : trail.hiddenBefore - from;
  }
  const cum = [0];
  const add = p => {
    const last = pts.at(-1);
    if (last && Math.hypot(last[0] - p[0], last[1] - p[1]) < 1e-9) return;
    if (last) cum.push(cum.at(-1) + Math.hypot(p[0] - last[0], p[1] - last[1]));
    pts.push(p);
  };
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const legStart = cum.at(-1) ?? 0;
  leg.pts.forEach(add);
  return { pts, cum, length: cum.at(-1), legStart, hiddenBefore };
}
