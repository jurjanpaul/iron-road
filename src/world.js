import { createNoise2D } from 'simplex-noise';
import { makeRng } from './rng.js';
import { DIRS } from './dirs.js';
import { english } from './lang/index.js';
import { named, titleOf, inWords } from './titles.js';
import { inBounds, tileIndex, tileXY } from './grid.js';

export const T = { OCEAN: 0, LAKE: 1, CLEAR: 2, WOODS: 3, HILLS: 4, MOUNTAINS: 5 };
export const LAND = ['ocean', 'lake', 'farmland', 'woods', 'hills', 'mountains']; // (their names: src/lang, focus.land)
export const isWater = terrain => terrain === T.OCEAN || terrain === T.LAKE;
// trackOwner: which company owns the track or station on a square, if any
export const NO_OWNER = 255;
// Companies are numbered: YOU (0) is your railroad, rivals are 1… (game.rivals[owner - 1]).
export const YOU = 0;

const CITY_NAMES = [
  'Albany', 'Baltimore', 'Harrisburg', 'Wilmington', 'Trenton', 'Richmond', 'Lancaster',
  'Scranton', 'Allentown', 'Reading', 'Hagerstown', 'Frederick', 'Utica', 'Elmira',
  'Binghamton', 'Cumberland', 'Wheeling', 'Altoona', 'York', 'Easton', 'Norfolk',
  'Petersburg', 'Lynchburg', 'Winchester', 'Dover', 'Camden', 'Paterson', 'Newburgh',
];

export function emptyWorld(w, h) {
  const size = w * h;
  const minus = () => new Int16Array(size).fill(-1);
  return {
    w, h,
    terrain: new Uint8Array(size).fill(T.CLEAR),
    elev: new Float32Array(size).fill(0.3),
    river: new Uint8Array(size), rivers: [],
    wet: new Float32Array(size).fill(0.4), shore: new Float32Array(size).fill(9),
    track: new Uint8Array(size), trackOwner: new Uint8Array(size).fill(NO_OWNER),
    // what each stretch of track cost to build, for the books: one entry per square and direction N, NE,
    // E, SE (the other four are the same stretches seen from the other end; see segmentSlot in track.js)
    trackValue: new Int32Array(size * 4),
    cityAt: minus(), industryAt: minus(), stationAt: minus(),
    cities: [], industries: [],
  };
}

export const flatWorld = (w, h) => emptyWorld(w, h);


export function fbm(noise, x, y, octaves = 4) {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(x * freq, y * freq);
    norm += amp; amp *= 0.5; freq *= 2;
  }
  return (sum / norm + 1) / 2; // 0..1
}

function shapeLand(world, rng) {
  const { w, h } = world;
  const nElev = createNoise2D(rng), nCoast = createNoise2D(rng);
  const nWet = createNoise2D(rng), nRidge = createNoise2D(rng);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h, i = tileIndex(world, x, y);
    const coastX = 0.74 + 0.1 * (v - 0.5) + 0.09 * (fbm(nCoast, u * 3, v * 3) - 0.5);
    if (u > coastX || x >= w - 2) { world.terrain[i] = T.OCEAN; world.elev[i] = 0; continue; }
    // the Appalachian ridge runs diagonally SW -> NE
    const ridgeX = 0.12 + 0.3 * (1 - v) + 0.06 * (fbm(nRidge, v * 4, 0.3) - 0.5);
    const ridge = Math.exp(-(((u - ridgeX) / 0.1) ** 2));
    const elev = 0.08 + 0.3 * fbm(nElev, u * 5, v * 5) + 0.62 * ridge * (0.55 + 0.45 * fbm(nElev, u * 9 + 7, v * 9));
    world.elev[i] = elev;
    const wet = fbm(nWet, u * 6, v * 6);
    world.wet[i] = wet;
    world.terrain[i] = elev > 0.6 ? T.MOUNTAINS : elev > 0.44 ? T.HILLS : wet > 0.58 ? T.WOODS : T.CLEAR;
    if (elev < 0.3 && wet > 0.74 && u < coastX - 0.08) world.terrain[i] = T.LAKE;
  }
}

function carveRivers(world, rng, count) {
  const { w, h } = world;
  const sources = [];
  for (let i = 0; i < w * h; i++) if (world.terrain[i] === T.HILLS || world.terrain[i] === T.MOUNTAINS) sources.push(i);
  for (let r = 0, tries = 0; r < count && sources.length && tries < count * 6; tries++) {
    let i = rng.pick(sources);
    const seen = new Set();
    const course = [];
    const phase = rng() * Math.PI * 2, wave = 0.25 + rng() * 0.2;
    for (let step = 0; step < w * 2; step++) {
      const [x, y] = tileXY(world, i);
      if (isWater(world.terrain[i])) break;
      course.push(i); seen.add(i);
      let best = -1, bestScore = Infinity;
      for (const d of [0, 2, 4, 6]) {
        const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = tileIndex(world, nx, ny);
        if (seen.has(ni)) continue;
        const score = world.elev[ni] - 0.035 * DIRS[d][0] - 0.045 * Math.sin(step * wave + phase) * DIRS[d][1] + 0.03 * rng();
        if (score < bestScore) { bestScore = score; best = ni; }
      }
      if (best < 0) break;
      i = best;
    }
    const [ax, ay] = tileXY(world, course[0]), [bx, by] = tileXY(world, course.at(-1));
    const straight = Math.abs(ax - bx) + Math.abs(ay - by);
    if (course.length > 6 && course.length < straight * 1.8 + 6) {
      for (const tile of course) world.river[tile] = 1;
      world.rivers.push(course);
      r++;
    }
  }
}

function placeCities(world, rng) {
  const { w, h } = world;
  const names = [...CITY_NAMES];
  const cands = [];
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = tileIndex(world, x, y);
    if (world.terrain[i] !== T.CLEAR || world.river[i]) continue;
    let near = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const j = tileIndex(world, x + dx, y + dy);
      if (world.river[j] || world.terrain[j] === T.OCEAN) near = 1;
    }
    cands.push({ x, y, score: rng() + near * 0.8 });
  }
  cands.sort((a, b) => b.score - a.score);
  const target = Math.round((w * h) / 520);
  for (const cand of cands) {
    if (world.cities.length >= target) break;
    if (world.cities.some(other => Math.hypot(other.x - cand.x, other.y - cand.y) < 12)) continue;
    const roll = rng();
    const size = roll < 0.25 ? 3 : roll < 0.65 ? 2 : 1;
    const nameI = Math.floor(rng() * names.length);
    const city = named({ id: world.cities.length, title: { town: names.splice(nameI, 1)[0] }, x: cand.x, y: cand.y, size, tiles: [], served: 0 });
    growCity(world, city, rng);
    world.cities.push(city);
  }
}

export function growCity(world, city, rng) {
  const want = city.size === 3 ? rng.int(9, 14) : city.size === 2 ? rng.int(4, 6) : rng.int(1, 2);
  const claim = (x, y) => { world.cityAt[tileIndex(world, x, y)] = city.id; city.tiles.push([x, y]); };
  claim(city.x, city.y);
  for (let tries = 0; city.tiles.length < want && tries < 200; tries++) {
    const [bx, by] = rng.pick(city.tiles);
    const d = rng.int(0, 7);
    const x = bx + DIRS[d][0], y = by + DIRS[d][1];
    if (!inBounds(world, x, y)) continue;
    const i = tileIndex(world, x, y);
    if (world.cityAt[i] >= 0 || isWater(world.terrain[i]) || world.river[i] || world.terrain[i] === T.MOUNTAINS) continue;
    claim(x, y);
  }
}

const INDUSTRY_RULES = [
  // half the mines sit in the foothills within reach of a town, the rest deep in the mountains
  { type: 'coalmine', count: 5, ok: terrain => terrain === T.HILLS || terrain === T.MOUNTAINS, nearTown: 9 },
  { type: 'coalmine', count: 4, ok: terrain => terrain === T.HILLS || terrain === T.MOUNTAINS },
  { type: 'cattlefarm', count: 10, ok: terrain => terrain === T.CLEAR },
  { type: 'steelmill', count: 4, ok: terrain => terrain === T.CLEAR || terrain === T.WOODS },
];

function placeIndustries(world, rng) {
  const { w, h } = world;
  for (const rule of INDUSTRY_RULES) {
    const count = Math.round(rule.count * (w * h) / (96 * 64));
    for (let placed = 0, tries = 0; placed < count && tries < 20000; tries++) {
      const x = rng.int(1, w - 2), y = rng.int(1, h - 2), i = tileIndex(world, x, y);
      if (!rule.ok(world.terrain[i]) || world.river[i] || world.cityAt[i] >= 0 || world.industryAt[i] >= 0) continue;
      if (world.industries.some(other => Math.hypot(other.x - x, other.y - y) < 4)) continue;
      if (rule.nearTown && !world.cities.some(city => { const dist = Math.hypot(city.x - x, city.y - y); return dist >= 3 && dist <= rule.nearTown; })) continue;
      // steel mills want to be near a city, like the real thing
      if (rule.type === 'steelmill' && !world.cities.some(city => Math.hypot(city.x - x, city.y - y) < 7)) continue;
      addIndustry(world, rule.type, x, y);
      placed++;
    }
  }
}



function nearestCity(world, x, y) {
  let best = null, bestDist = Infinity;
  for (const city of world.cities) { const dist = Math.hypot(city.x - x, city.y - y); if (dist < bestDist) { bestDist = dist; best = city; } }
  return best;
}

// opens: a year from which it works (oil, struck in 1859): till then not on the map (see openIndustries); place: the
// real place it is named for (else the nearest town)
export function addIndustry(world, type, x, y, { opens, place } = {}) {
  const nearCity = place ? null : nearestCity(world, x, y);
  const title = { industry: type, town: place ?? nearCity?.title.town ?? null }, name = inWords(title, english); // (numbered by its English name, whatever the language)
  const names = world.industries.map(other => inWords(titleOf(other), english));
  if (names.includes(name)) title.no = names.filter(other => other.startsWith(name)).length + 1;
  const ind = named({ id: world.industries.length, type, x, y, title, level: 1, carried: 0, idle: 0, ...(opens ? { opens } : {}), ...(place ? { place } : {}) });
  if (!opens) world.industryAt[tileIndex(world, x, y)] = ind.id;
  world.industries.push(ind);
  return ind;
}

export function addCity(world, { name, x, y, size = 1 }) {
  const city = named({ id: world.cities.length, title: { town: name }, x, y, size, tiles: [[x, y]], served: 0 });
  world.cityAt[tileIndex(world, x, y)] = city.id;
  world.cities.push(city);
  return city;
}

// Signed distance (in tiles) to the nearest shore: positive on land, negative on water.
export function computeShore(world) {
  const { w, h } = world;
  const size = w * h;
  const water = i => isWater(world.terrain[i]);
  const dist = new Float32Array(size).fill(Infinity);
  const queue = [];
  for (let i = 0; i < size; i++) {
    const [x, y] = tileXY(world, i);
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (water(tileIndex(world, nx, ny)) !== water(i)) { dist[i] = 0.5; queue.push(i); break; }
    }
  }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q], [x, y] = tileXY(world, i);
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = tileIndex(world, nx, ny);
      if (water(j) !== water(i)) continue;
      const nextDist = dist[i] + Math.hypot(dx, dy);
      if (nextDist < dist[j]) { dist[j] = nextDist; queue.push(j); }
    }
  }
  for (let i = 0; i < size; i++) world.shore[i] = (water(i) ? -1 : 1) * Math.min(dist[i], 12);
}

export function generateWorld({ seed = 'rails', w = 144, h = 96 } = {}) {
  const rng = makeRng(seed);
  const world = emptyWorld(w, h);
  world.seed = seed;
  world.economy = 'small';
  shapeLand(world, rng);
  carveRivers(world, rng, Math.round((w * h) / 900));
  computeShore(world);
  placeCities(world, rng);
  placeIndustries(world, rng);
  return world;
}
