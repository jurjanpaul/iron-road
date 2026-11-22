// Great Britain (and the north-east corner of Ireland) at about 6 km a square.
// Coastline: Natural Earth 1:10m land (public domain), cut out by scripts/extract-gb.mjs.
// Hills, rivers, towns and coalfields are placed from real coordinates.
import { createNoise2D } from 'simplex-noise';
import LAND from './gb-land.json' with { type: 'json' };
import { T, isWater, emptyWorld, fbm, growCity, computeShore, addCity, addIndustry, inBounds } from '../world.js';
import { makeRng } from '../rng.js';
import { DIRS } from '../dirs.js';

const BBOX = { west: -6.7, south: 49.85, east: 2.0, north: 58.75 };
const KM = 6; // per square
const KM_LON = 111.32 * Math.cos((54.3 * Math.PI) / 180), KM_LAT = 111.2;
export const GB_W = Math.round(((BBOX.east - BBOX.west) * KM_LON) / KM);
export const GB_H = Math.round(((BBOX.north - BBOX.south) * KM_LAT) / KM);

// Continuous map coordinates, in squares.
const project = (lat, lon) => [((lon - BBOX.west) * KM_LON) / KM, ((BBOX.north - lat) * KM_LAT) / KM];
export function latLonToTile(lat, lon) {
  const [x, y] = project(lat, lon);
  return { x: Math.max(0, Math.min(GB_W - 1, Math.floor(x))), y: Math.max(0, Math.min(GB_H - 1, Math.floor(y))) };
}

// [lat, lon] polylines; width in km; height in elevation units (hills > 0.44, mountains > 0.6).
const RANGES = [
  { name: 'Highlands (south)', line: [[56.3, -5.2], [56.75, -4.4], [57.0, -3.5], [57.05, -2.9]], w: 45, h: 0.28 },
  { name: 'Highlands (north)', line: [[56.9, -5.3], [57.5, -5.0], [58.2, -4.7]], w: 45, h: 0.28 },
  { name: 'Lochaber & Grampians', line: [[56.65, -5.3], [56.8, -5.0], [56.85, -4.4], [56.95, -3.8]], w: 20, h: 0.28 },
  { name: 'Cairngorms', line: [[57.08, -3.65]], w: 18, h: 0.3 },
  { name: 'North-West Highlands', line: [[58.4, -4.9], [57.9, -5.1], [57.4, -5.3], [57.1, -5.4]], w: 22, h: 0.25 },
  { name: 'Monadhliath', line: [[57.15, -4.2]], w: 20, h: 0.15 },
  { name: 'Southern Uplands', line: [[55.05, -4.7], [55.3, -3.9], [55.45, -3.3], [55.55, -2.8], [55.75, -2.5]], w: 18, h: 0.36 },
  { name: 'Cheviots', line: [[55.42, -2.2]], w: 12, h: 0.32 },
  { name: 'Pennines', line: [[55.0, -2.45], [54.7, -2.35], [54.25, -2.15], [53.9, -2.05], [53.6, -1.95], [53.35, -1.85], [53.1, -1.85]], w: 16, h: 0.42 },
  { name: 'Lake District', line: [[54.48, -3.1]], w: 14, h: 0.52 },
  { name: 'North York Moors', line: [[54.38, -0.95]], w: 14, h: 0.34 },
  { name: 'Snowdonia', line: [[53.07, -3.95]], w: 12, h: 0.56 },
  { name: 'Cambrian Mountains', line: [[52.9, -3.75], [52.5, -3.75], [52.15, -3.85]], w: 20, h: 0.38 },
  { name: 'Brecon Beacons', line: [[51.88, -3.75], [51.88, -3.43], [51.92, -3.1]], w: 10, h: 0.44 },
  { name: 'South Wales Valleys', line: [[51.7, -3.4]], w: 15, h: 0.2 },
  { name: 'Exmoor', line: [[51.13, -3.65]], w: 10, h: 0.36 },
  { name: 'Dartmoor', line: [[50.58, -3.92]], w: 9, h: 0.46 },
  { name: 'Bodmin Moor', line: [[50.55, -4.6]], w: 7, h: 0.3 },
  { name: 'Cotswolds', line: [[52.0, -1.85], [51.6, -2.25]], w: 10, h: 0.12 },
  { name: 'Mourne Mountains', line: [[54.18, -6.0]], w: 9, h: 0.42 },
  { name: 'Antrim Plateau', line: [[54.95, -6.2]], w: 18, h: 0.25 },
  { name: 'Isle of Man', line: [[54.25, -4.5]], w: 8, h: 0.3 },
  { name: 'Arran', line: [[55.6, -5.25]], w: 6, h: 0.35 },
  { name: 'Skye', line: [[57.25, -6.2]], w: 10, h: 0.35 },
  { name: 'Mull', line: [[56.45, -5.95]], w: 8, h: 0.3 },
];

const LAKES = [
  { name: 'Loch Ness', line: [[57.15, -4.75], [57.42, -4.35]] },
  { name: 'Loch Lomond', line: [[56.05, -4.6], [56.28, -4.68]] },
  { name: 'Lough Neagh', line: [[54.62, -6.42]], radius: 13 },
];

// Source to sea.
const RIVERS = [
  { name: 'Thames', line: [[51.69, -2.03], [51.75, -1.6], [51.75, -1.26], [51.6, -1.12], [51.47, -0.97], [51.45, -0.6], [51.42, -0.3], [51.5, -0.12], [51.49, 0.2], [51.48, 0.45], [51.5, 0.75]] },
  { name: 'Severn', line: [[52.49, -3.73], [52.52, -3.3], [52.7, -3.0], [52.71, -2.75], [52.63, -2.48], [52.4, -2.3], [52.19, -2.22], [51.99, -2.16], [51.86, -2.25], [51.7, -2.45], [51.58, -2.7]] },
  { name: 'Trent', line: [[53.08, -2.14], [52.9, -2.0], [52.8, -1.63], [52.87, -1.3], [52.94, -1.13], [53.08, -0.81], [53.4, -0.77], [53.65, -0.7]] },
  { name: 'Ouse', line: [[54.1, -1.45], [53.96, -1.08], [53.8, -1.0], [53.7, -0.87], [53.7, -0.6]] },
  { name: 'Mersey', line: [[53.42, -2.1], [53.42, -2.4], [53.39, -2.75], [53.4, -2.95]] },
  { name: 'Tyne', line: [[54.97, -2.2], [54.97, -1.7], [54.97, -1.6], [55.0, -1.43]] },
  { name: 'Tees', line: [[54.65, -2.2], [54.55, -1.8], [54.57, -1.3], [54.62, -1.15]] },
  { name: 'Wye', line: [[52.45, -3.7], [52.25, -3.4], [52.05, -2.72], [51.75, -2.65], [51.62, -2.66]] },
  { name: 'Dee', line: [[52.9, -3.6], [52.97, -3.2], [53.08, -2.95], [53.19, -2.89], [53.25, -3.05]] },
  { name: 'Great Ouse', line: [[52.1, -0.9], [52.13, -0.46], [52.33, -0.2], [52.4, 0.26], [52.6, 0.38], [52.78, 0.38]] },
  { name: 'Avon', line: [[51.6, -2.1], [51.38, -2.36], [51.45, -2.6], [51.49, -2.7]] },
  { name: 'Exe', line: [[51.1, -3.6], [50.9, -3.5], [50.72, -3.53], [50.62, -3.43]] },
  { name: 'Tamar', line: [[50.85, -4.45], [50.55, -4.22], [50.37, -4.18]] },
  { name: 'Clyde', line: [[55.45, -3.6], [55.7, -3.85], [55.86, -4.25], [55.9, -4.45], [55.95, -4.7]] },
  { name: 'Forth', line: [[56.2, -4.4], [56.12, -3.95], [56.05, -3.7]] },
  { name: 'Tay', line: [[56.5, -4.2], [56.6, -3.6], [56.4, -3.45], [56.42, -3.1]] },
  { name: 'Spey', line: [[57.0, -4.4], [57.2, -3.85], [57.45, -3.3], [57.67, -3.1]] },
  { name: 'Aberdeen Dee', line: [[57.0, -3.6], [57.05, -3.0], [57.1, -2.4], [57.14, -2.08]] },
  { name: 'Tweed', line: [[55.5, -3.3], [55.6, -2.8], [55.65, -2.3], [55.77, -2.0]] },
];

// Towns of 1830: name, lat, lon, size (1 village, 2 town, 3 city).
export const GB_CITIES = [
  ['London', 51.507, -0.128, 3], ['Birmingham', 52.486, -1.89, 3], ['Manchester', 53.48, -2.24, 3], ['Liverpool', 53.41, -2.98, 3],
  ['Glasgow', 55.86, -4.25, 3], ['Edinburgh', 55.95, -3.19, 3], ['Bristol', 51.454, -2.587, 3], ['Leeds', 53.8, -1.55, 3],
  ['Sheffield', 53.38, -1.47, 2], ['Newcastle', 54.97, -1.61, 2], ['Hull', 53.74, -0.33, 2], ['Norwich', 52.63, 1.3, 2],
  ['Nottingham', 52.95, -1.15, 2], ['Leicester', 52.64, -1.13, 2], ['Plymouth', 50.37, -4.14, 2], ['Portsmouth', 50.8, -1.09, 2],
  ['York', 53.96, -1.08, 2], ['Preston', 53.76, -2.7, 2], ['Merthyr Tydfil', 51.75, -3.38, 2], ['Dundee', 56.46, -2.97, 2],
  ['Aberdeen', 57.15, -2.09, 2], ['Belfast', 54.6, -5.93, 2], ['Exeter', 50.72, -3.53, 1], ['Oxford', 51.75, -1.26, 1],
  ['Cambridge', 52.205, 0.12, 1], ['Brighton', 50.82, -0.14, 1], ['Dover', 51.13, 1.31, 1], ['Ipswich', 52.06, 1.15, 1],
  ['Northampton', 52.24, -0.9, 1], ['Gloucester', 51.86, -2.24, 1], ['Worcester', 52.19, -2.22, 1], ['Shrewsbury', 52.71, -2.75, 1],
  ['Chester', 53.19, -2.89, 1], ['Stoke', 53.0, -2.18, 1], ['Lincoln', 53.23, -0.54, 1], ['Lancaster', 54.05, -2.8, 1],
  ['Carlisle', 54.89, -2.93, 1], ['Scarborough', 54.28, -0.4, 1], ['Cardiff', 51.48, -3.18, 1], ['Swansea', 51.62, -3.94, 1],
  ['Aberystwyth', 52.41, -4.08, 1], ['Bangor', 53.23, -4.13, 1], ['Perth', 56.4, -3.43, 1], ['Inverness', 57.48, -4.22, 1],
  ['Stirling', 56.12, -3.94, 1], ['Ayr', 55.46, -4.63, 1], ['Dumfries', 55.07, -3.61, 1], ['Berwick', 55.77, -2.0, 1],
  ['Fort William', 56.82, -5.11, 1], ['Penzance', 50.12, -5.54, 1], ['Salisbury', 51.07, -1.79, 1], ['Reading', 51.45, -0.97, 1],
  ['Colchester', 51.89, 0.9, 1], ["King's Lynn", 52.75, 0.4, 1], ['Darlington', 54.52, -1.55, 1], ['Kendal', 54.33, -2.75, 1],
];

const COALFIELDS = [
  [51.7, -3.55], [51.68, -3.15], [51.8, -4.1], [51.3, -2.45], [51.8, -2.55], [52.6, -2.05], [53.03, -2.25], [52.5, -1.55],
  [53.1, -1.3], [52.98, -1.42], [53.55, -1.45], [53.7, -1.65], [53.55, -2.6], [53.6, -2.25], [53.05, -3.05], [54.6, -3.5],
  [54.75, -1.65], [55.0, -1.5], [55.15, -1.6], [55.8, -4.0], [55.7, -4.2], [55.5, -4.4], [56.12, -3.3], [55.88, -3.0],
];
const IRONWORKS = [[51.73, -3.3], [52.63, -2.48], [52.55, -1.98], [53.42, -1.4], [56.03, -3.8], [55.86, -4.02], [53.75, -1.75], [54.57, -1.22]];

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
const projLine = line => line.map(([lat, lon]) => project(lat, lon));
const RINGS = LAND.map(ring => ring.map(([lon, lat]) => project(lat, lon)));

// Even-odd scanline fill of the coastline polygons at each row's centre.
function paintLand(world) {
  for (let y = 0; y < world.h; y++) {
    const cy = y + 0.5, xs = [];
    for (const ring of RINGS) for (let k = 0; k < ring.length; k++) {
      const [ax, ay] = ring[k], [bx, by] = ring[(k + 1) % ring.length];
      if ((ay <= cy) !== (by <= cy)) xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((a, b) => a - b);
    for (let x = 0; x < world.w; x++) world.terrain[y * world.w + x] = T.OCEAN;
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x < Math.min(world.w, Math.ceil(xs[k + 1] - 0.5)); x++) world.terrain[y * world.w + x] = T.CLEAR;
  }
}

function shapeRelief(world, rng) {
  const nBase = createNoise2D(rng), nMod = createNoise2D(rng), nWet = createNoise2D(rng);
  const ranges = RANGES.map(r => ({ ...r, pts: projLine(r.line), w: r.w / KM }));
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

function paintLakes(world) {
  for (const lake of LAKES) {
    const pts = projLine(lake.line), r = (lake.radius ?? 0) / KM;
    for (let y = 0; y < world.h; y++) for (let x = 0; x < world.w; x++) {
      const d = lineDist(x + 0.5, y + 0.5, pts);
      if (d <= Math.max(0.55, r)) world.terrain[y * world.w + x] = T.LAKE;
    }
  }
}

// Rasterise a river into a chain of 4-adjacent land squares, stopping at the sea.
function paintRivers(world) {
  for (const river of RIVERS) {
    const pts = projLine(river.line), course = [];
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
    outer: for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 4);
      for (let s = 0; s <= steps; s++)
        if (!push(Math.floor(ax + ((bx - ax) * s) / steps), Math.floor(ay + ((by - ay) * s) / steps))) break outer;
    }
    if (course.length < 3) continue;
    for (const i of course) world.river[i] = 1;
    world.rivers.push(course);
  }
}

// Sub-square accuracy along the sea coast, so the painted shoreline follows the real one.
function refineShore(world) {
  // bucket coastline segments into 4×4-square cells so each square checks only its neighbourhood
  const C = 4, cw = Math.ceil(world.w / C) + 2, ch = Math.ceil(world.h / C) + 2;
  const cells = Array.from({ length: cw * ch }, () => []);
  for (const ring of RINGS) for (let k = 0; k < ring.length; k++) {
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

function placeTowns(world, rng) {
  for (const [name, lat, lon, size] of GB_CITIES) {
    const t = latLonToTile(lat, lon);
    const site = nearestSite(world, t.x, t.y, i => !isWater(world.terrain[i]) && world.cityAt[i] < 0);
    if (!site) continue;
    const city = addCity(world, { name, ...site, size });
    city.tiles = [];
    world.cityAt[site.y * world.w + site.x] = -1;
    growCity(world, city, rng);
  }
}

function placeIndustry(world, rng) {
  const free = i => !isWater(world.terrain[i]) && world.cityAt[i] < 0 && world.industryAt[i] < 0 && !world.river[i];
  for (const [list, type] of [[COALFIELDS, 'coalmine'], [IRONWORKS, 'steelmill']])
    for (const [lat, lon] of list) {
      const t = latLonToTile(lat, lon);
      const site = nearestSite(world, t.x, t.y, free);
      if (site) addIndustry(world, type, site.x, site.y);
    }
  for (let n = 0, tries = 0; n < 26 && tries < 20000; tries++) {
    const x = rng.int(1, world.w - 2), y = rng.int(1, world.h - 2), i = y * world.w + x;
    if (world.terrain[i] !== T.CLEAR || !free(i)) continue;
    if (world.industries.some(o => Math.hypot(o.x - x, o.y - y) < 4)) continue;
    addIndustry(world, 'farm', x, y);
    n++;
  }
}

export function generateGB() {
  const rng = makeRng('great-britain');
  const world = emptyWorld(GB_W, GB_H);
  world.seed = 'gb';
  world.region = 'gb';
  paintLand(world);
  shapeRelief(world, rng);
  paintLakes(world);
  paintRivers(world);
  placeTowns(world, rng);
  computeShore(world);
  refineShore(world);
  placeIndustry(world, rng);
  return world;
}
