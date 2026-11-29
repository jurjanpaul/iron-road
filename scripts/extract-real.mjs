// Build-time: cut a map's region out of Natural Earth 1:10m data (public domain): land from world-atlas,
// natural lakes and major rivers from the Natural Earth GeoJSON files (ne_10m_lakes,
// ne_10m_rivers_lake_centerlines), passed as arguments. Writes src/maps/<region>-geo.json.
// node scripts/extract-real.mjs us|eu|nl <ne_10m_lakes.geojson> <ne_10m_rivers_lake_centerlines.geojson>
// (nl: … <earth-seas-100m.geo.json>)
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';
import { US_BBOX } from '../src/maps/us-bbox.js';
import { EU_BBOX } from '../src/maps/eu-bbox.js';
import { NL_GEO_BBOX } from '../src/maps/nl-bbox.js';

const REGIONS = {
  // natural lakes only (the reservoirs came later), and the major rivers
  us: {
    bbox: US_BBOX,
    lakes: ['Lake Superior', 'Lake Michigan', 'Lake Huron', 'Lake Erie', 'Lake Ontario', 'Lake Saint Clair', 'Georgian Bay', 'Saginaw Bay',
      'North Channel', 'Whitefish Bay', 'Oneida Lake', 'Lake Winnebago', 'Lake Champlain', 'Seneca Lake', 'Cayuga Lake', 'Keuka Lake', 'Lake Nipissing',
      'Lake Simcoe', 'Lake Winnipesaukee', 'Moosehead Lake', 'Sebago Lake', 'Canandaigua Lake'],
    rivers: ['St. Lawrence', 'Ohio', 'Allegheny', 'Monongahela', 'Niagara', 'St. Clair', 'Tennessee', 'Cumberland', 'Ottawa', 'Hudson', 'Mohawk',
      'Delaware', 'Susquehanna', 'Potomac', 'Roanoke', 'Cape Fear', 'Great Pee Dee', 'Santee', 'Savannah', 'Altamaha', 'Chattahoochee', 'Alabama',
      'Tombigbee', 'Connecticut', 'Merrimack', 'Kennebec', 'Saint John', 'Wabash', 'Illinois', 'Kanawha', 'Scioto', 'Muskingum', 'Richelieu', 'Mississippi'],
  },
  eu: {
    bbox: EU_BBOX,
    thin: 0.05, minIsland: 0.1, digits: 2, // at 12 km a square, finer detail and smaller islets don't show
    // the IJsselmeer outline stands in for the Zuiderzee, still open sea in 1900
    lakes: ['Lake Ladoga', 'Vänern', 'Lake Onega', 'Lake Saimaa', 'Mälaren', 'IJsselmeer', 'Päijänne', 'Lake Pskov', 'Kaliningradskiy Zaliv', 'Zalew Wislany',
      'Lake Peipus', 'Lake Geneva', 'Lough Neagh', 'Vättern', 'Lake Il\'Men\'', 'Storsjön', 'Bodensee', 'Hjälmaren', 'Lake Beloye', 'Lake Balaton', 'Võrtsjärv',
      'Lake Skadar', 'Siljan', 'Lago di Como', 'Lago di Garda', 'Lough Derg', 'Lough Ree', 'Mjøsa', 'Pielinen', 'Femunden', 'Loch Ness', 'Müritz'],
    rivers: ['Danube', 'Donau', 'Volga', 'Rhein', 'Rhine', 'Rhin', 'Waal', 'Dnipro', 'Dnepre', 'Seine', 'Oder', 'Ebro', 'Elbe', 'Tajo', 'Tejo', 'Vistula',
      'Neva', 'Daugava', 'Loire', 'Dniester', 'Rhône', 'Rhne', 'Don', 'Thames', 'Duero', 'Glomma', 'Tisa', 'Garonne', 'Po', 'Guadiana', 'Narva', 'Morava',
      'Tevere', 'Oka', 'Sava', 'Mosel', 'Weser', 'Neman', 'Drau', 'Shannon', 'Southern Bug', 'Inn', 'Warta', 'Main', 'Guadalquivir', 'Bug', 'Schelde',
      'Trent', 'Adige', 'Severn', 'Maas', 'Vltava', 'Dalälven', 'Volkhov', 'Prut', 'Desna', 'Pripyat', 'Mur', 'Olt', 'Mures', 'Sane', 'Doubs', 'Dordogne'],
  },
};
// the Netherlands of 1839 at 2 km a square: the IJsselmeer and Lauwerszee outlines kept as `lakes` here, but drawn as
// the sea they still were (see nl.js)
// Its coastline, finer than Natural Earth's, from OpenStreetMap's (simplified to 100 m: geo-maps earth-seas-100m,
// ODbL), passed as a fourth argument: written as `seas` (the sea, cut out of the land: see real.js) and `land` (the
// islands, holes in the sea).
REGIONS.nl = {
  bbox: NL_GEO_BBOX, thin: 0.006, digits: 3, minIsland: 0.012, seas: true,
  lakes: ['IJsselmeer', 'Lauwerszee'],
  rivers: ['IJssel', 'Nederrijn', 'Lek', 'Rhine', 'Waal', 'Ems', 'Schelde', 'Maas'],
};
const [region, lakesFile, riversFile, seasFile] = process.argv.slice(2);
const { bbox: BBOX, lakes: LAKES, rivers: RIVERS, thin: THIN = 0.02, minIsland = 0, digits = 3, seas = false } = REGIONS[region];
const ROUND = 10 ** digits;
const span = ring => Math.max(Math.max(...ring.map(p => p[0])) - Math.min(...ring.map(p => p[0])), Math.max(...ring.map(p => p[1])) - Math.min(...ring.map(p => p[1])));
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
    const p = [Math.round(lon * ROUND) / ROUND, Math.round(lat * ROUND) / ROUND], last = out.at(-1);
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > min) out.push(p);
  }
  return out;
}
const polygons = g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);

// land: the outer rings (lakes come separately); or, from a map of the seas, their holes
const land = [], sea = [];
const add = (list, min) => outer => {
  if (!outer.some(inBox)) return;
  const ring = thin(clip(outer), THIN);
  if (ring.length >= 4 && span(ring) >= min) list.push(ring);
};
const addLand = add(land, minIsland);
if (seas) {
  for (const g of JSON.parse(readFileSync(seasFile, 'utf8')).geometries) for (const poly of polygons(g)) {
    add(sea, 0)(poly[0]);
    poly.slice(1).forEach(addLand);
  }
} else {
  const topo = JSON.parse(readFileSync('node_modules/world-atlas/land-10m.json', 'utf8'));
  for (const f of feature(topo, topo.objects.land).features) for (const poly of polygons(f.geometry)) addLand(poly[0]);
}

const lakes = [];
for (const f of JSON.parse(readFileSync(lakesFile, 'utf8')).features) {
  if (!LAKES.includes(f.properties.name)) continue;
  for (const poly of polygons(f.geometry)) {
    if (!poly[0].some(inBox)) continue;
    const ring = thin(clip(poly[0]), THIN);
    if (ring.length >= 4) lakes.push({ name: f.properties.name, ring });
  }
}

// the major rivers, as lines (each river may come in several pieces)
const rivers = [];
for (const f of JSON.parse(readFileSync(riversFile, 'utf8')).features) {
  const name = f.properties.name;
  if (!RIVERS.includes(name)) continue;
  const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const line of lines) {
    const inside = line.filter(inBox);
    if (inside.length < 2) continue;
    rivers.push({ name, line: thin(inside, THIN * 2) });
  }
}

writeFileSync(`src/maps/${region}-geo.json`, JSON.stringify({ land, lakes, rivers, ...(seas ? { seas: sea } : {}) }));
console.log(`seas ${sea.length} rings / ${sea.reduce((n, r) => n + r.length, 0)} pts; land ${land.length} rings / ${land.reduce((n, r) => n + r.length, 0)} pts; lakes ${lakes.length}; rivers ${rivers.length} pieces / ${new Set(rivers.map(r => r.name)).size} rivers`);
