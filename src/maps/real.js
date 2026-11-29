// Maps of real places, built from a description: the coastline, lakes and rivers from Natural Earth
// (public domain), hills and mountains along real ranges, towns, coalfields and ironworks at real
// coordinates. The geography is the same every game. With `vary` (a seed for the game), town sizes and
// industries shift a little: one game's Pittsburgh is a little bigger, a pit or an ironworks may not be
// open yet, the farms are elsewhere. Without it the map is exactly the same every time.
//
// A description (see gb.js, us.js):
//   id, seed            region id; seed for the fixed geography's noise
//   bbox, km, midLat    the map's extent in degrees, km per square, latitude for the east–west scale
//   land                coastline rings, [lon, lat]
//   lakes               { rings: [[lon, lat]…] } and/or { lines: [{ line: [[lat, lon]…], radius }] }
//   ranges, rivers      [{ name, line: [[lat, lon]…], w (km), h }], [{ name, line: [[lat, lon]…] }]
//   cities              [name, lat, lon, size (1 village, 2 town, 3 city)]
//   coal, iron          [[lat, lon]…]; farms: how many
import { createNoise2D } from 'simplex-noise';
import { T, isWater, emptyWorld, fbm, growCity, computeShore, addCity, addIndustry, inBounds } from '../world.js';
import { makeRng } from '../rng.js';
import { DIRS } from '../dirs.js';
import { ECONOMIES, INDUSTRY } from '../economy.js';

export function mapFrame({ bbox, km, midLat }) {
  const kmLon = 111.32 * Math.cos((midLat * Math.PI) / 180), kmLat = 111.2;
  const w = Math.round(((bbox.east - bbox.west) * kmLon) / km), h = Math.round(((bbox.north - bbox.south) * kmLat) / km);
  // continuous map coordinates, in squares
  const project = (lat, lon) => [((lon - bbox.west) * kmLon) / km, ((bbox.north - lat) * kmLat) / km];
  const latLonToTile = (lat, lon) => {
    const [x, y] = project(lat, lon);
    return { x: Math.max(0, Math.min(w - 1, Math.floor(x))), y: Math.max(0, Math.min(h - 1, Math.floor(y))) };
  };
  return { w, h, project, latLonToTile };
}

// ---------- geometry helpers (in squares) ----------
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function lineDist(px, py, pts) {
  if (pts.length === 1) return Math.hypot(px - pts[0][0], py - pts[0][1]);
  let d = Infinity;
  for (let k = 1; k < pts.length; k++) d = Math.min(d, segDist(px, py, pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]));
  return d;
}

// Even-odd scanline fill of polygons at each row's centre: calls fill(i) for each square inside.
function scanFill(world, rings, fill) {
  for (let y = 0; y < world.h; y++) {
    const cy = y + 0.5, xs = [];
    for (const ring of rings) for (let k = 0; k < ring.length; k++) {
      const [ax, ay] = ring[k], [bx, by] = ring[(k + 1) % ring.length];
      if ((ay <= cy) !== (by <= cy)) xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x < Math.min(world.w, Math.ceil(xs[k + 1] - 0.5)); x++) fill(y * world.w + x);
  }
}

// Small islands (the Wadden islands, say, at 12 km a square): too narrow for a square of land, so painted at full
// detail from their outline instead (terrain.js), and left out of the shore of the sea around them.
const ISLET_MAX = 1.5; // squares²
function ringArea(ring) {
  let a = 0;
  for (let k = 0; k < ring.length; k++) { const [x1, y1] = ring[k], [x2, y2] = ring[(k + 1) % ring.length]; a += x1 * y2 - x2 * y1; }
  return Math.abs(a) / 2;
}
// Chaikin's corner cutting: a coarse outline (Natural Earth gives these islands 4–9 points) made round
function smoothRing(ring, times) {
  for (let t = 0; t < times; t++) {
    const out = [];
    for (let k = 0; k < ring.length; k++) {
      const [x1, y1] = ring[k], [x2, y2] = ring[(k + 1) % ring.length];
      out.push([0.75 * x1 + 0.25 * x2, 0.75 * y1 + 0.25 * y2], [0.25 * x1 + 0.75 * x2, 0.25 * y1 + 0.75 * y2]);
    }
    ring = out;
  }
  return ring;
}

// No train across the sea. At 12 km a square an island's land squares may touch the mainland's across a strait
// a few km wide (Sicily at Messina); so where land squares of two coasts (rings) touch, side by side or diagonally,
// the one of the smaller coast becomes sea, until none do. Where a railway crossed by the map's start the coasts
// count as one (def.joined: a point on the island). Straits within one coast (def.straits: lines, e.g. the
// Bosporus) are made sea along their length, a channel 1.5 squares wide. world.coastOf: each land square's coast.
// Returns the coasts left with no squares at all (gone: to be painted from their outlines, like small islands) and
// the channels' outlines (for the shore along them) and the squares made sea (cut).
function separateCoasts(world, rings, def, frame) {
  const { w, h } = world, n = w * h;
  const areas = rings.map(ringArea);
  const coastOf = new Int32Array(n).fill(-1);
  // each land square's coast: the smallest one around its centre
  rings.forEach((ring, k) => scanFill(world, [ring], i => {
    if (world.terrain[i] !== T.OCEAN && (coastOf[i] < 0 || areas[k] < areas[coastOf[i]])) coastOf[i] = k;
  }));
  const main = areas.indexOf(Math.max(...areas));
  // an island joined by rail counts as part of the (largest) coast it touches
  for (const [lat, lon] of def.joined ?? []) {
    const [px, py] = frame.project(lat, lon);
    const k = rings.findIndex(r => pointIn(r, px, py));
    if (k < 0) continue;
    let to = -1;
    for (let i = 0; i < n; i++) if (coastOf[i] === k) for (const [dx, dy] of DIRS) {
      const x = (i % w) + dx, y = Math.floor(i / w) + dy, c = x >= 0 && y >= 0 && x < w && y < h ? coastOf[y * w + x] : -1;
      if (c >= 0 && c !== k && (to < 0 || areas[c] > areas[to])) to = c;
    }
    if (to >= 0) for (let i = 0; i < n; i++) if (coastOf[i] === k) coastOf[i] = to;
  }
  const cut = [];
  const sea = i => { world.terrain[i] = T.OCEAN; coastOf[i] = -1; cut.push(i); };
  // straits within a coast: every square whose centre is within 0.75 of the line
  const channels = [];
  for (const line of def.straits ?? []) {
    const [[ax, ay], [bx, by]] = line.map(([lat, lon]) => frame.project(lat, lon));
    const len = Math.hypot(bx - ax, by - ay), nx = ((ay - by) / len) * 0.75, ny = ((bx - ax) / len) * 0.75;
    channels.push([[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]]);
    for (let y = Math.floor(Math.min(ay, by) - 2); y <= Math.max(ay, by) + 2; y++)
      for (let x = Math.floor(Math.min(ax, bx) - 2); x <= Math.max(ax, bx) + 2; x++)
        if (x >= 0 && y >= 0 && x < w && y < h && segDist(x + 0.5, y + 0.5, ax, ay, bx, by) < 0.75) sea(y * w + x);
  }
  for (let changed = true; changed;) {
    changed = false;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (coastOf[i] < 0) continue;
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        const nx = x + dx, ny = y + dy, j = ny * w + nx;
        if (nx < 0 || nx >= w || ny >= h || coastOf[j] < 0 || coastOf[j] === coastOf[i]) continue;
        sea(areas[coastOf[j]] < areas[coastOf[i]] ? j : i);
        changed = true;
        if (coastOf[i] < 0) break;
      }
    }
  }
  // crumbs: a square or two cut off from the rest of its coast by the above becomes sea too
  const part = new Int32Array(n).fill(-1), sizes = [], biggest = new Map();
  for (let i = 0; i < n; i++) {
    if (coastOf[i] < 0 || part[i] >= 0) continue;
    const id = sizes.length, todo = [i], k = coastOf[i];
    let size = 0;
    part[i] = id;
    while (todo.length) {
      const j = todo.pop(), x = j % w, y = Math.floor(j / w);
      size++;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy, m = ny * w + nx;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && part[m] < 0 && coastOf[m] === k) { part[m] = id; todo.push(m); }
      }
    }
    sizes.push(size);
    biggest.set(k, Math.max(biggest.get(k) ?? 0, size));
  }
  for (let i = 0; i < n; i++) if (part[i] >= 0 && sizes[part[i]] <= 2 && biggest.get(coastOf[i]) > 2) sea(i);
  world.coastOf = Array.from(coastOf);
  const left = new Set(coastOf);
  return { gone: rings.filter((r, k) => !left.has(k) && k !== main), channels, cut };
}
function pointIn(ring, x, y) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// The coastline where seas are cut out of the land (def.seas: a map's sea as it was, drawn over today's land) and
// islands put back (def.isles): the land's edges not under a sea, the seas' edges over land (and not under another
// sea or an island), and the islands' edges; as single stretches (two-point rings) for refineShore.
function coastOf(land, seas, isles) {
  const mid = (r, k) => { const [ax, ay] = r[k], [bx, by] = r[(k + 1) % r.length]; return [(ax + bx) / 2, (ay + by) / 2]; };
  const inLand = (x, y) => land.reduce((n, r) => n + (pointIn(r, x, y) ? 1 : 0), 0) % 2 === 1;
  const out = [];
  const edges = (r, keep) => { for (let k = 0; k < r.length; k++) if (keep(...mid(r, k))) out.push([r[k], r[(k + 1) % r.length]]); };
  for (const r of land) edges(r, (x, y) => !seas.some(s => pointIn(s, x, y)));
  for (const s of seas) edges(s, (x, y) => inLand(x, y) && !seas.some(o => o !== s && pointIn(o, x, y)) && !isles.some(i => pointIn(i, x, y)));
  for (const r of isles) edges(r, () => true);
  return out;
}

function paintLand(world, rings) {
  world.terrain.fill(T.OCEAN);
  scanFill(world, rings, i => (world.terrain[i] = T.CLEAR));
}

function shapeRelief(world, rng, ranges) {
  const nBase = createNoise2D(rng), nMod = createNoise2D(rng), nWet = createNoise2D(rng);
  for (let y = 0; y < world.h; y++) for (let x = 0; x < world.w; x++) {
    const i = y * world.w + x;
    if (isWater(world.terrain[i])) { world.elev[i] = 0; continue; }
    const px = x + 0.5, py = y + 0.5;
    const m = 0.85 + 0.3 * (fbm(nMod, px * 0.15, py * 0.15) - 0.5);
    let e = 0.1 + 0.16 * fbm(nBase, px * 0.08, py * 0.08);
    for (const r of ranges) e += r.h * m * Math.exp(-((lineDist(px, py, r.pts) / r.w) ** 2));
    world.elev[i] = e;
    const wet = fbm(nWet, px * 0.12, py * 0.12);
    world.wet[i] = wet;
    world.terrain[i] = e > 0.6 ? T.MOUNTAINS : e > 0.44 ? T.HILLS : wet > 0.63 ? T.WOODS : T.CLEAR;
  }
}

function paintLakes(world, lakes, frame, km) {
  // each lake on its own: where outlines overlap (a bay drawn over its lake), even-odd would cancel them out
  for (const ring of lakes.rings ?? []) scanFill(world, [ring], i => { if (!isWater(world.terrain[i]) || world.terrain[i] === T.LAKE) { world.terrain[i] = T.LAKE; world.elev[i] = 0; } });
  for (const lake of lakes.lines ?? []) {
    const pts = lake.pts, r = (lake.radius ?? 0) / km;
    for (let y = 0; y < world.h; y++) for (let x = 0; x < world.w; x++) {
      const d = lineDist(x + 0.5, y + 0.5, pts);
      if (d <= Math.max(0.55, r)) world.terrain[y * world.w + x] = T.LAKE;
    }
  }
}

// Rasterise each river into chains of 4-adjacent land squares. A river stops at the sea; one that runs
// through a lake (or starts in one) carries on beyond it as a further chain, if `throughLakes`.
// (enter: a river's course begins where it first comes onto the map's land for good, rather than not at all when it
// rises off the map or its outline begins at sea, or crosses a sliver of land first; the Netherlands map)
function paintRivers(world, rivers, throughLakes, enter = false) {
  for (const river of rivers) {
    let course = [];
    const finish = () => { if (course.length >= 3) { for (const i of course) world.river[i] = 1; world.rivers.push(course); } course = []; };
    const push = (x, y) => {
      const i = y * world.w + x, last = course.at(-1);
      if (last === i) return true;
      if (last !== undefined) {
        const lx = last % world.w, ly = Math.floor(last / world.w);
        if (lx !== x && ly !== y && !push(x, ly)) return false; // turn a diagonal step into two
      }
      if (!inBounds(world, x, y) || isWater(world.terrain[i])) return false;
      course.push(i);
      return true;
    };
    const pts = river.pts;
    outer: for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 4);
      for (let s = 0; s <= steps; s++) {
        const x = Math.floor(ax + ((bx - ax) * s) / steps), y = Math.floor(ay + ((by - ay) * s) / steps);
        if (push(x, y)) continue;
        if (enter && course.length < 3) { course = []; continue; } // (nor a stray square or two of it before)
        if (!throughLakes || !inBounds(world, x, y) || world.terrain[y * world.w + x] === T.OCEAN) break outer;
        finish(); // across a lake: a new chain begins on the far side
      }
    }
    finish();
  }
}

// Sub-square accuracy along the sea coast, so the painted shoreline follows the real one.
function refineShore(world, rings) {
  // bucket coastline segments into 4×4-square cells so each square checks only its neighbourhood
  const C = 4, cw = Math.ceil(world.w / C) + 2, ch = Math.ceil(world.h / C) + 2;
  const cells = Array.from({ length: cw * ch }, () => []);
  for (const ring of rings) for (let k = 0; k < ring.length; k++) {
    const [ax, ay] = ring[k], [bx, by] = ring[(k + 1) % ring.length];
    const x0 = Math.floor(Math.min(ax, bx) / C), x1 = Math.floor(Math.max(ax, bx) / C);
    const y0 = Math.floor(Math.min(ay, by) / C), y1 = Math.floor(Math.max(ay, by) / C);
    for (let cy = Math.max(0, y0); cy <= Math.min(ch - 1, y1); cy++)
      for (let cx = Math.max(0, x0); cx <= Math.min(cw - 1, x1); cx++) cells[cy * cw + cx].push(ax, ay, bx, by);
  }
  for (let y = 0; y < world.h; y++) for (let x = 0; x < world.w; x++) {
    const i = y * world.w + x;
    if (Math.abs(world.shore[i]) > 3) continue;
    let lake = world.terrain[i] === T.LAKE;
    for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (inBounds(world, nx, ny) && world.terrain[ny * world.w + nx] === T.LAKE) lake = true; }
    if (lake) continue;
    let d = Infinity;
    const cx = Math.floor((x + 0.5) / C), cy = Math.floor((y + 0.5) / C);
    for (let yy = Math.max(0, cy - 1); yy <= Math.min(ch - 1, cy + 1); yy++)
      for (let xx = Math.max(0, cx - 1); xx <= Math.min(cw - 1, cx + 1); xx++) {
        const e = cells[yy * cw + xx];
        for (let k = 0; k < e.length; k += 4) d = Math.min(d, segDist(x + 0.5, y + 0.5, e[k], e[k + 1], e[k + 2], e[k + 3]));
      }
    if (d === Infinity) continue;
    world.shore[i] = (isWater(world.terrain[i]) ? -1 : 1) * Math.max(0.03, Math.min(d, Math.abs(world.shore[i]) + 0.5));
  }
}

function nearestSite(world, x, y, ok, r = 3) {
  let best = null, bd = Infinity;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const nx = x + dx, ny = y + dy;
    if (!inBounds(world, nx, ny) || !ok(ny * world.w + nx)) continue;
    const d = Math.hypot(dx, dy);
    if (d < bd) { bd = d; best = { x: nx, y: ny }; }
  }
  return best;
}

// A town's size this game: with variation, villages and towns may be a size bigger or smaller
// (cities stay cities); and growCity picks how many squares within the size, from the same stream.
function sizeThisGame(size, vrng) {
  if (!vrng || size === 3) return size;
  const r = vrng();
  return r < 0.2 ? Math.max(1, size - 1) : r > 0.8 ? Math.min(3, size + 1) : size;
}

// Each town on the land nearest its real site. With variation, every town's centre is placed before any
// grows, so a bigger neighbour this game never pushes a town off its usual square; without, the
// original order (each town placed and grown in turn) is kept, so the map stays exactly as it was.
function placeTowns(world, cities, frame, rng, vrng) {
  const placed = [];
  for (const [name, lat, lon, size] of cities) {
    const t = frame.latLonToTile(lat, lon);
    const site = nearestSite(world, t.x, t.y, i => !isWater(world.terrain[i]) && world.cityAt[i] < 0);
    if (!site) continue;
    const city = addCity(world, { name, ...site, size: sizeThisGame(size, vrng) });
    if (vrng) { placed.push(city); continue; } // the centre stays claimed; grown below
    city.tiles = [];
    world.cityAt[site.y * world.w + site.x] = -1;
    growCity(world, city, rng);
  }
  for (const city of placed) {
    city.tiles = [];
    world.cityAt[city.y * world.w + city.x] = -1;
    growCity(world, city, vrng);
  }
}

// With variation, each pit or ironworks is open this game three times in four, a square or two off.
const OPEN = 0.75;
function placeIndustry(world, def, frame, rng, vrng, chains) {
  const later = new Set(); // squares of industries that open later (see addIndustry)
  const free = i => !isWater(world.terrain[i]) && world.cityAt[i] < 0 && world.industryAt[i] < 0 && !world.river[i] && !later.has(i);
  for (const [list, type] of [[def.coal, 'coalmine'], [def.iron, 'steelmill']])
    for (const [lat, lon] of list) {
      if (vrng && vrng() > OPEN) continue;
      const t = frame.latLonToTile(lat, lon);
      const [jx, jy] = vrng ? [vrng.int(-1, 1), vrng.int(-1, 1)] : [0, 0];
      const site = nearestSite(world, Math.max(0, Math.min(world.w - 1, t.x + jx)), Math.max(0, Math.min(world.h - 1, t.y + jy)), free);
      if (site) addIndustry(world, type, site.x, site.y);
    }
  const r = vrng ?? rng;
  for (let n = 0, tries = 0; n < def.farms && tries < 20000; tries++) {
    const x = r.int(1, world.w - 2), y = r.int(1, world.h - 2), i = y * world.w + x;
    if (world.terrain[i] !== T.CLEAR || !free(i)) continue;
    if (world.industries.some(o => Math.hypot(o.x - x, o.y - y) < 4)) continue;
    addIndustry(world, 'farm', x, y);
    n++;
  }
  if (!chains) return;
  // the region's other industries (games since December 2026): at their real sites, open three times in four,
  // then scattered over the land that suits them
  for (const [type, list] of Object.entries(def.sites ?? {}))
    for (const [k, [lat, lon, place]] of list.entries()) {
      // (the last site of a type is always open if none before it was: every industry is on every map)
      if (vrng && vrng() > OPEN && !(k === list.length - 1 && !world.industries.some(i => i.type === type))) continue;
      const t = frame.latLonToTile(lat, lon);
      const [jx, jy] = vrng ? [vrng.int(-1, 1), vrng.int(-1, 1)] : [0, 0];
      const site = nearestSite(world, Math.max(0, Math.min(world.w - 1, t.x + jx)), Math.max(0, Math.min(world.h - 1, t.y + jy)), free);
      if (!site) continue;
      const opens = def.opens?.[type];
      addIndustry(world, type, site.x, site.y, { opens, place });
      if (opens) later.add(site.y * world.w + site.x);
    }
  for (const [type, { n: count, on }] of Object.entries(def.scatter ?? {}))
    for (let n = 0, tries = 0; n < count && tries < 20000; tries++) {
      const x = r.int(1, world.w - 2), y = r.int(1, world.h - 2), i = y * world.w + x;
      if (!on.includes(world.terrain[i]) || !free(i)) continue;
      if (world.industries.some(o => Math.hypot(o.x - x, o.y - y) < 3)) continue;
      addIndustry(world, type, x, y);
      n++;
    }
  besideMills(world, def.id, free);
  world.economy = def.id;
}

// islets: small islands painted from their outlines (games since November 2026); without it, as maps were before,
// so saved games load the very map they were played on
// straits: no land squares of an island touching other land (games since November 2026): see separateCoasts
// Mills worked before the railways, on what was grown, dug or grazed around them: each mill without a supplier of
// what it takes within two squares (in one station's reach) gets one beside it, named for the mill's place. Not
// American cotton mills (cotton came by ship), nor factories, refineries or fertiliser works, which work on what
// other industry makes.
const BESIDE = { brewery: 'hopgarden', distillery: 'grainfarm', winery: 'vineyard', textilemill: 'sheepfarm', papermill: 'forest', stockyard: 'farm', chemicalworks: 'saltworks', steelmill: 'coalmine' };
function besideMills(world, economy, free) {
  const eco = ECONOMIES[economy];
  for (const mill of [...world.industries]) {
    const near = BESIDE[mill.type];
    if (!near || !eco.industries.includes(near)) continue;
    const inputs = INDUSTRY[mill.type].demand.filter(k => eco.cars.includes(k));
    const within = (a, r) => Math.max(Math.abs(a.x - mill.x), Math.abs(a.y - mill.y)) <= r;
    if (world.industries.some(i => i !== mill && inputs.some(k => INDUSTRY[i.type].supply[k]) && within(i, 2))) continue;
    let site = null;
    for (let r = 1; r <= 2 && !site; r++)
      for (let dy = -r; dy <= r && !site; dy++) for (let dx = -r; dx <= r && !site; dx++) {
        const x = mill.x + dx, y = mill.y + dy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r && x > 0 && y > 0 && x < world.w - 1 && y < world.h - 1 && free(y * world.w + x)) site = { x, y };
      }
    if (site) addIndustry(world, near, site.x, site.y, { place: mill.place });
  }
}

// chains: the region's economy and its industries, as in the original (games since December 2026): see economy.js
export function generateReal(def, { vary, islets: outlines = false, straits = false, chains = false } = {}) {
  const frame = mapFrame(def);
  const proj = line => line.map(([lat, lon]) => frame.project(lat, lon));
  const toMap = ring => ring.map(([lon, lat]) => frame.project(lat, lon));
  const rings = [...def.land, ...(def.isles ?? [])].map(toMap), seas = (def.seas ?? []).map(toMap), nLand = def.land.length;
  const rng = makeRng(def.seed);
  const vrng = vary == null ? null : makeRng(`${def.id}:${vary}`);
  const world = emptyWorld(frame.w, frame.h);
  world.seed = def.id;
  world.region = def.id;
  if (vary != null) world.vary = vary;
  // islands smaller than about a square and a half are no land squares: they are painted from their outlines
  const islet = ring => outlines && ringArea(ring) < ISLET_MAX;
  const land = rings.filter(r => !islet(r));
  if (outlines) world.islets = rings.filter(islet).map(r => smoothRing(r, 3));
  // land; or (def.seas) land, the seas cut out of it, and islands in them (def.isles) put back: see coastOf
  const [main, isles] = [rings.slice(0, nLand).filter(r => !islet(r)), rings.slice(nLand).filter(r => !islet(r))];
  paintLand(world, seas.length ? main : land);
  if (seas.length) {
    for (const sea of seas) scanFill(world, [sea], i => (world.terrain[i] = T.OCEAN));
    for (const isle of isles) scanFill(world, [isle], i => (world.terrain[i] = T.CLEAR));
  }
  const coast = seas.length ? coastOf(main, seas, isles) : land;
  const { gone = [], channels = [], cut = [] } = straits ? separateCoasts(world, land, def, frame) : {};
  for (const ring of gone) world.islets?.push(smoothRing(ring, 3));
  shapeRelief(world, rng, def.ranges.map(r => ({ ...r, pts: proj(r.line), w: r.w / def.km })));
  paintLakes(world, {
    rings: def.lakes.rings?.map(ring => ring.map(([lon, lat]) => frame.project(lat, lon))),
    lines: def.lakes.lines?.map(l => ({ ...l, pts: proj(l.line) })),
  }, frame, def.km);
  paintRivers(world, def.rivers.map(r => ({ ...r, pts: proj(r.line) })), !!def.riversThroughLakes, !!def.riversEnter);
  placeTowns(world, def.cities, frame, rng, vrng);
  computeShore(world);
  refineShore(world, [...coast, ...channels]); // (a strait's banks: its channel's sides)
  for (const i of cut) world.shore[i] = Math.min(world.shore[i], -0.6); // open water, though the outline says land
  placeIndustry(world, def, frame, rng, vrng, chains);
  return world;
}
