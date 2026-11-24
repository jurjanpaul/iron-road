// Build-time: cut the eastern United States (and southern Canada) out of Natural Earth 1:10m data
// (public domain): land from world-atlas, natural lakes and major rivers from the Natural Earth
// GeoJSON files (ne_10m_lakes, ne_10m_rivers_lake_centerlines), passed as arguments.
// node scripts/extract-us.mjs <ne_10m_lakes.geojson> <ne_10m_rivers_lake_centerlines.geojson>
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';
import { US_BBOX as BBOX } from '../src/maps/us-bbox.js';

const [lakesFile, riversFile] = process.argv.slice(2);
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
// fewer points: drop any closer than `min` degrees to the last one kept
function thin(points, min) {
  const out = [];
  for (const [lon, lat] of points) {
    const p = [Math.round(lon * 1000) / 1000, Math.round(lat * 1000) / 1000], last = out.at(-1);
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > min) out.push(p);
  }
  return out;
}
const polygons = g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);

// land: the outer rings (lakes come separately)
const topo = JSON.parse(readFileSync('node_modules/world-atlas/land-10m.json', 'utf8'));
const land = [];
for (const f of feature(topo, topo.objects.land).features)
  for (const poly of polygons(f.geometry)) {
    if (!poly[0].some(inBox)) continue;
    const ring = thin(clip(poly[0]), 0.02);
    if (ring.length >= 4) land.push(ring);
  }

// natural lakes only: the reservoirs came long after 1830
const LAKES = ['Lake Superior', 'Lake Michigan', 'Lake Huron', 'Lake Erie', 'Lake Ontario', 'Lake Saint Clair', 'Georgian Bay', 'Saginaw Bay',
  'North Channel', 'Whitefish Bay', 'Oneida Lake', 'Lake Winnebago', 'Lake Champlain', 'Seneca Lake', 'Cayuga Lake', 'Keuka Lake', 'Lake Nipissing',
  'Lake Simcoe', 'Lake Winnipesaukee', 'Moosehead Lake', 'Sebago Lake', 'Canandaigua Lake'];
const lakes = [];
for (const f of JSON.parse(readFileSync(lakesFile, 'utf8')).features) {
  if (!LAKES.includes(f.properties.name)) continue;
  for (const poly of polygons(f.geometry)) {
    if (!poly[0].some(inBox)) continue;
    const ring = thin(clip(poly[0]), 0.02);
    if (ring.length >= 4) lakes.push({ name: f.properties.name, ring });
  }
}

// the major rivers, as lines (each river may come in several pieces)
const RIVERS = ['St. Lawrence', 'Ohio', 'Allegheny', 'Monongahela', 'Niagara', 'St. Clair', 'Tennessee', 'Cumberland', 'Ottawa', 'Hudson', 'Mohawk',
  'Delaware', 'Susquehanna', 'Potomac', 'Roanoke', 'Cape Fear', 'Great Pee Dee', 'Santee', 'Savannah', 'Altamaha', 'Chattahoochee', 'Alabama',
  'Tombigbee', 'Connecticut', 'Merrimack', 'Kennebec', 'Saint John', 'Wabash', 'Illinois', 'Kanawha', 'Scioto', 'Muskingum', 'Richelieu', 'Mississippi'];
const rivers = [];
for (const f of JSON.parse(readFileSync(riversFile, 'utf8')).features) {
  const name = f.properties.name;
  if (!RIVERS.includes(name)) continue;
  const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const line of lines) {
    const inside = line.filter(inBox);
    if (inside.length < 2) continue;
    rivers.push({ name, line: thin(inside, 0.04) });
  }
}

writeFileSync('src/maps/us-geo.json', JSON.stringify({ land, lakes, rivers }));
console.log(`land ${land.length} rings / ${land.reduce((n, r) => n + r.length, 0)} pts; lakes ${lakes.length}; rivers ${rivers.length} pieces / ${new Set(rivers.map(r => r.name)).size} rivers`);
