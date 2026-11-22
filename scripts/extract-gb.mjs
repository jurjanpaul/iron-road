// Build-time: cut the British Isles out of Natural Earth 1:10m land polygons.
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';

export const BBOX = { west: -6.7, south: 49.85, east: 2.0, north: 58.75 };
const topo = JSON.parse(readFileSync('node_modules/world-atlas/land-10m.json', 'utf8'));
const land = feature(topo, topo.objects.land);
const PAD = 0.3;
const box = { w: BBOX.west - PAD, e: BBOX.east + PAD, s: BBOX.south - PAD, n: BBOX.north + PAD };
const inBox = ([lon, lat]) => lon >= box.w && lon <= box.e && lat >= box.s && lat <= box.n;

// Sutherland–Hodgman clip of a ring against the (convex) padded box.
function clip(ring) {
  const edges = [
    [p => p[0] >= box.w, (a, b) => cut(a, b, 0, box.w)], [p => p[0] <= box.e, (a, b) => cut(a, b, 0, box.e)],
    [p => p[1] >= box.s, (a, b) => cut(a, b, 1, box.s)], [p => p[1] <= box.n, (a, b) => cut(a, b, 1, box.n)],
  ];
  let out = ring;
  for (const [inside, inter] of edges) {
    const src = out; out = [];
    for (let i = 0; i < src.length; i++) {
      const cur = src[i], prev = src[(i + src.length - 1) % src.length];
      if (inside(cur)) { if (!inside(prev)) out.push(inter(prev, cur)); out.push(cur); }
      else if (inside(prev)) out.push(inter(prev, cur));
    }
    if (!out.length) return [];
  }
  return out;
}
function cut(a, b, axis, v) {
  const t = (v - a[axis]) / (b[axis] - a[axis]);
  return axis === 0 ? [v, a[1] + (b[1] - a[1]) * t] : [a[0] + (b[0] - a[0]) * t, v];
}
const rings = [];
for (const f of land.features) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const poly of polys) {
    if (!poly[0].some(inBox)) continue;
    const outer = clip(poly[0]);
    const thin = [];
    for (const [lon, lat] of outer) {
      const p = [Math.round(lon * 1000) / 1000, Math.round(lat * 1000) / 1000];
      const last = thin.at(-1);
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.012) thin.push(p);
    }
    if (thin.length >= 4) rings.push(thin);
  }
}
writeFileSync('src/maps/gb-land.json', JSON.stringify(rings));
console.log(`${rings.length} rings, ${rings.reduce((n, r) => n + r.length, 0)} points`);
