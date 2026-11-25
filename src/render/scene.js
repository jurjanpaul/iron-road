import { Application, Container, Sprite, Graphics, Texture, CanvasSource, Text } from 'pixi.js';
import { samplePiece, routePolyline, pointAt, extendTrail } from './geometry.js';
import { tilePieces } from '../trackshape.js';
import { rivalOf } from '../game.js';
import { paintGrowth, paintPiece, growOnto } from './terrain.js';
import { needsSharp, inView, planSharp, SHARP_MAX } from './sharpen.js';
import { createGestures } from './gestures.js';
import { cash } from '../format.js';

export const S = 32; // world pixels per tile

const FONT_HEAD = '"Playfair Display", Georgia, serif';
const FONT_BODY = '"EB Garamond", Georgia, serif';

function softTexture(size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  return Texture.from(c);
}

function cloudTexture(seed) {
  const c = document.createElement('canvas');
  c.width = 384; c.height = 220;
  const ctx = c.getContext('2d');
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 14; k++) {
    const x = 70 + r() * 240, y = 70 + r() * 80, rad = 40 + r() * 50;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(0.6, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 384, 220);
  }
  return Texture.from(c);
}

// Walk a polyline at fixed spacing, calling cb(x, y, angle).
function walk(pts, step, cb, offset = step / 2) {
  let carry = offset;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (!len) continue;
    const a = Math.atan2(y1 - y0, x1 - x0);
    let d = carry;
    while (d <= len) { cb(x0 + ((x1 - x0) * d) / len, y0 + ((y1 - y0) * d) / len, a); d += step; }
    carry = d - len;
  }
}

function offsetLine(pts, off) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    return [p[0] - Math.sin(ang) * off, p[1] + Math.cos(ang) * off];
  });
}

function strokePaths(g, paths, style) {
  for (const pts of paths) { g.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]); }
  g.stroke({ cap: 'round', join: 'round', ...style });
}

// ---------- rolling stock, drawn facing +x ----------
const VS = 1.2; // rolling stock scale
const VEHICLE = { loco: 22 * VS, tender: 11 * VS, car: 15 * VS, gap: 2.5 * VS };
const CAR_STYLE = {
  passengers: { body: 0x6d2323, roof: 0x8d3a2e, trim: 0xc9a24a },
  mail: { body: 0x23493f, roof: 0x3a6a5c, trim: 0xc9a24a },
  livestock: { body: 0x7a5230, roof: 0x936640, trim: 0x4a3018 },
  coal: { body: 0x2c2c2e, roof: 0x3d3d40, trim: 0x55565a },
  steel: { body: 0x3e4247, roof: 0x5d7286, trim: 0x8a96a3 },
};

function drawLoco(g) {
  g.roundRect(-9.5, -3.6, 21, 9, 2).fill({ color: 0x000000, alpha: 0.28 }); // shadow
  g.rect(-11, -3.4, 21, 6.8).fill(0x151515); // frame
  g.roundRect(-4, -2.8, 13, 5.6, 2.6).fill(0x1f3b2d); // boiler
  g.rect(-4, -1.6, 13, 1.1).fill({ color: 0x8fb5a0, alpha: 0.35 });
  for (const x of [-1, 3, 7]) g.rect(x, -2.9, 0.9, 5.8).fill(0xc9a24a);
  g.roundRect(-11, -4, 7.5, 8, 1).fill(0x6b1f1f); // cab
  g.rect(-10.6, -3.6, 6.7, 7.2).fill(0x2a2a2a);
  g.rect(-10.6, -3.6, 6.7, 1.4).fill({ color: 0xffffff, alpha: 0.12 });
  g.circle(2, 0, 1.5).fill(0xc9a24a); // dome
  g.circle(7.4, 0, 2.2).fill(0x0d0d0d).circle(7.4, 0, 1.2).fill(0x333333); // smokestack
  g.poly([10, -3.4, 13, 0, 10, 3.4]).fill(0x9a2b1f); // cowcatcher
  g.circle(10.2, 0, 0.9).fill(0xffe9a8);
}

// Electric and diesel engines from above: a long body with a roof, cab windows at both ends (a pantograph
// on the electrics); no tender, no smoke.
function drawModernLoco(g, traction) {
  const body = traction === 'electric' ? 0x2f5a7a : 0x8a2a24;
  g.roundRect(-9.5, -3.6, 21, 9, 2).fill({ color: 0x000000, alpha: 0.28 }); // shadow
  g.roundRect(-11, -3.6, 23, 7.2, 2.4).fill(body);
  g.rect(-8.5, -2.4, 17, 4.8).fill({ color: 0xffffff, alpha: 0.1 }); // roof
  g.rect(9.2, -2.6, 1.6, 5.2).fill(0xcfe0e8).rect(-10.2, -2.6, 1.6, 5.2).fill(0xcfe0e8); // cab windows
  if (traction === 'electric') for (const x of [-4, 4]) g.rect(x - 1.5, -2.2, 3, 4.4).stroke({ width: 0.7, color: 0x1a1a1a });
  g.circle(11.6, 0, 0.9).fill(0xffe9a8);
}

function drawTender(g) {
  g.roundRect(-5, -3.2, 11.5, 8, 1.5).fill({ color: 0x000000, alpha: 0.28 });
  g.roundRect(-5.5, -3.4, 11, 6.8, 1).fill(0x1d1d1d);
  g.rect(-4.5, -2.4, 9, 4.8).fill(0x0c0c0c);
  for (let k = 0; k < 7; k++) g.circle(-3.6 + (k % 4) * 2.4, -1.2 + Math.floor(k / 4) * 2.2, 0.7).fill(0x3a3a3a);
}

function drawCar(g, type, loaded) {
  const st = CAR_STYLE[type];
  g.roundRect(-6.5, -3.2, 14.5, 8, 1.5).fill({ color: 0x000000, alpha: 0.28 });
  g.roundRect(-7.5, -3.6, 15, 7.2, 1.2).fill(st.body);
  if (type === 'coal') {
    g.rect(-6.5, -2.6, 13, 5.2).fill(0x48484b);
    if (loaded) { g.roundRect(-6.2, -2.3, 12.4, 4.6, 2).fill(0x101010); for (let k = 0; k < 6; k++) g.circle(-4.5 + k * 1.8, (k % 2) - 0.5, 0.6).fill(0x5a5a5a); }
  } else if (type === 'steel') {
    g.rect(-7, -3, 14, 6).fill(0x2a2d31);
    if (loaded) for (const y of [-1.9, 0, 1.9]) g.rect(-6, y - 0.7, 12, 1.4).fill(0x9aa8b6);
  } else if (type === 'livestock') {
    g.rect(-6.8, -2.9, 13.6, 5.8).fill(st.roof);
    for (let x = -6; x <= 6; x += 2) g.rect(x, -2.9, 0.7, 5.8).fill(st.trim);
  } else {
    g.roundRect(-6.8, -2.6, 13.6, 5.2, 1).fill(st.roof);
    g.rect(-6.2, -0.6, 12.4, 1.2).fill({ color: 0xffffff, alpha: 0.12 });
    g.rect(-7.5, -3.6, 15, 0.6).fill(st.trim); g.rect(-7.5, 3, 15, 0.6).fill(st.trim);
  }
}

// ---------- stations ----------
function drawStation(station, world, companyColor = null) {
  const c = new Container();
  const body = new Graphics();
  let [len, dep, roof, wall] = { depot: [0.8, 0.3, 0x7a3a2a, 0xb98a5a], station: [1.15, 0.36, 0x4c535c, 0xa04a32], terminal: [1.6, 0.46, 0x3e5a52, 0xb0a48a] }[station.type];
  if (companyColor != null) roof = companyColor;
  const L = len * S, D = dep * S;
  // platforms either side of the line
  for (const y0 of [-S * 0.4, S * 0.2]) {
    body.roundRect(-L / 2 + 1.5, y0 + 1.5, L, S * 0.2, 2).fill({ color: 0x000000, alpha: 0.25 });
    body.roundRect(-L / 2, y0, L, S * 0.2, 2).fill(0xd9ccb0).stroke({ width: 1, color: 0x8f8068 });
    body.rect(-L / 2, y0 + (y0 < 0 ? S * 0.17 : 0), L, S * 0.03).fill({ color: 0xf4efe0, alpha: 0.9 });
  }
  // station house behind the far platform
  const by = S * 0.42, bw = L * 0.78;
  body.roundRect(-bw / 2 + 3, by + 3, bw, D, 2).fill({ color: 0x000000, alpha: 0.32 });
  body.roundRect(-bw / 2, by, bw, D, 2).fill(wall);
  body.roundRect(-bw / 2 + 1.5, by + 1.5, bw - 3, D - 3, 1.5).fill(roof);
  body.rect(-bw / 2 + 1.5, by + 1.5, bw - 3, (D - 3) / 2).fill({ color: 0xffffff, alpha: 0.14 });
  body.moveTo(-bw / 2 + 2, by + D / 2).lineTo(bw / 2 - 2, by + D / 2).stroke({ width: 1, color: 0x000000, alpha: 0.35 });
  for (const ox of [-0.3, 0.3]) body.rect(ox * bw - 1.5, by + D * 0.2, 3, 3).fill(0x3a2a22);
  // canopy over the near platform
  if (station.type !== 'depot') {
    const cw = L * 0.7;
    body.rect(-cw / 2 + 2, S * 0.22, cw, S * 0.17).fill({ color: 0x000000, alpha: 0.2 });
    body.rect(-cw / 2, S * 0.2, cw, S * 0.17).fill(0x6d2323);
    for (let x = -cw / 2; x < cw / 2; x += 6) body.rect(x, S * 0.2, 3, S * 0.17).fill({ color: 0xf3ead2, alpha: 0.75 });
  }
  if (station.type === 'terminal') {
    body.circle(0, by + D / 2, S * 0.16).fill(0x2f5d50).stroke({ width: 1.2, color: 0xc9a24a });
    body.circle(0, by + D / 2, S * 0.06).fill(0xecd08a);
  }
  drawImprovements(body, station, L, by, D);
  body.rotation = station.angle ?? 0; // no direction until its first track
  c.addChild(body);
  c.position.set((station.x + 0.5) * S, (station.y + 0.5) * S);
  return c;
}

// Little outbuildings for each station improvement.
function drawImprovements(g, station, L, by, D) {
  const slots = [[-L / 2 - 8, by + D / 2], [L / 2 + 8, by + D / 2], [-L / 2 - 8, by + D + 7], [L / 2 + 8, by + D + 7], [0, by + D + 9]];
  const hut = (x, y, w, h, roof, wall = 0xcbb999) => {
    g.roundRect(x - w / 2 + 2, y - h / 2 + 2, w, h, 1.5).fill({ color: 0x000000, alpha: 0.3 });
    g.roundRect(x - w / 2, y - h / 2, w, h, 1.5).fill(wall);
    g.roundRect(x - w / 2 + 1, y - h / 2 + 1, w - 2, h - 2, 1).fill(roof);
    g.rect(x - w / 2 + 1, y - h / 2 + 1, w - 2, (h - 2) / 2).fill({ color: 0xffffff, alpha: 0.15 });
  };
  let k = 0;
  for (const id of station.improvements) {
    if (id === 'engineshop') { engineShed(g, L); continue; }
    if (id === 'yard') {
      for (const off of [-S * 0.62, -S * 0.78]) {
        g.moveTo(-L / 2, off).lineTo(L / 2, off).stroke({ width: S * 0.12, color: 0xb3a68c, alpha: 0.9 });
        for (let x = -L / 2 + 2; x < L / 2; x += 4) g.moveTo(x, off - 3).lineTo(x, off + 3).stroke({ width: 1.6, color: 0x5a3f2a });
        g.moveTo(-L / 2, off - 2).lineTo(L / 2, off - 2).moveTo(-L / 2, off + 2).lineTo(L / 2, off + 2).stroke({ width: 1.1, color: 0x34373c });
      }
      continue;
    }
    const [x, y] = slots[k++ % slots.length];
    if (id === 'postoffice') { hut(x, y, 11, 9, 0x3f5f8a); g.rect(x - 2.5, y - 1.5, 5, 3.4).fill(0xf3ead2); g.moveTo(x - 2.5, y - 1.5).lineTo(x, y + 0.5).lineTo(x + 2.5, y - 1.5).stroke({ width: 0.6, color: 0x3f5f8a }); }
    else if (id === 'restaurant') { hut(x, y, 11, 9, 0x8a4a2a); for (let i = -4; i < 5; i += 2) g.rect(x + i, y + 3.5, 1, 1.6).fill(i % 4 ? 0xf3ead2 : 0x8a2a2a); }
    else if (id === 'hotel') { hut(x, y, 15, 11, 0x4a5a6a, 0xe2d6bc); for (let i = -5; i <= 5; i += 2.5) g.rect(x + i - 0.6, y - 3, 1.2, 1.2).fill(0xecd08a); }
    else if (id === 'pens') { g.rect(x - 6, y - 5, 12, 10).fill({ color: 0x8a6a3a, alpha: 0.55 }).stroke({ width: 1.2, color: 0x5a3a1a }); g.moveTo(x - 6, y).lineTo(x + 6, y).stroke({ width: 0.8, color: 0x5a3a1a }); }
    else if (id === 'storage') { hut(x, y, 13, 9, 0x6a6e73); g.moveTo(x - 5, y).lineTo(x + 5, y).stroke({ width: 0.8, color: 0x2a2a2a, alpha: 0.6 }); }
  }
}

// The engine shop: a long brick shed with a slate roof and smoke vents, beyond one end of the station,
// a siding running in through its arched doors.
function engineShed(g, L) {
  const x0 = L / 2 + 4, len = 24, w = 12, y = -S * 0.56;
  // the siding, from the platform end into the shed
  for (const dy of [-2, 2]) g.moveTo(L / 2 - 10, y + dy).lineTo(x0 + 3, y + dy).stroke({ width: 1.1, color: 0x34373c });
  for (let x = L / 2 - 9; x < x0 + 2; x += 3.5) g.moveTo(x, y - 3.2).lineTo(x, y + 3.2).stroke({ width: 1.4, color: 0x5a3f2a });
  // shadow, brick walls, slate roof with its ridge
  g.roundRect(x0 + 2, y - w / 2 + 2, len, w, 1.5).fill({ color: 0x000000, alpha: 0.32 });
  g.roundRect(x0, y - w / 2, len, w, 1.5).fill(0x8a4a32);
  g.roundRect(x0 + 1, y - w / 2 + 1, len - 2, w - 2, 1).fill(0x3d4248);
  g.rect(x0 + 1, y - w / 2 + 1, len - 2, (w - 2) / 2).fill({ color: 0xffffff, alpha: 0.12 });
  g.moveTo(x0 + 1, y).lineTo(x0 + len - 1, y).stroke({ width: 0.8, color: 0x1f2226 });
  // smoke vents along the ridge
  for (const vx of [x0 + 7, x0 + 15]) { g.rect(vx - 1.6, y - 1.6, 3.2, 3.2).fill(0x26282c); g.rect(vx - 0.8, y - 0.8, 1.6, 1.6).fill(0x4a4d52); }
  // the arched doors, at the end facing the station
  g.roundRect(x0 - 0.6, y - 4.4, 1.6, 3.6, 0.8).fill(0x1a1410);
  g.roundRect(x0 - 0.6, y + 0.8, 1.6, 3.6, 0.8).fill(0x1a1410);
}

// Medallion marking an industry, with level pips.
const INDUSTRY_BADGE = { coalmine: 0x2b2b2b, farm: 0x5f7f34, steelmill: 0x5d7286 };
function drawBadge(g, ind) {
  g.clear();
  g.circle(1.5, 1.5, 11).fill({ color: 0x000000, alpha: 0.35 });
  g.poly([-4, 8, 4, 8, 0, 15]).fill(0xc9a24a);
  g.circle(0, 0, 11).fill(0xc9a24a);
  g.circle(0, 0, 9.3).fill(INDUSTRY_BADGE[ind.type]);
  if (ind.type === 'coalmine') {
    g.moveTo(-5, 5).lineTo(0, -5).lineTo(5, 5).stroke({ width: 1.6, color: 0xd8c79f });
    g.circle(0, -5, 1.6).fill(0xd8c79f);
    for (const [x, y] of [[-3, 4], [0, 5.5], [3, 4.2], [-1.5, 2.8], [1.6, 3]]) g.circle(x, y, 1.3).fill(0x8a8a8a);
  } else if (ind.type === 'farm') {
    g.rect(-5.5, -1, 11, 6).fill(0x9b2f25);
    g.poly([-6.5, -1, 0, -6.5, 6.5, -1]).fill(0xb8442f);
    g.rect(-1.5, 1.5, 3, 3.5).fill(0xf3ead2);
  } else {
    g.rect(-6, -1, 12, 6).fill(0xd8d4cc);
    g.rect(-5, -7, 2.5, 6).fill(0xd8d4cc);
    g.rect(0, -5, 2.5, 4).fill(0xd8d4cc);
    g.circle(-3.8, -9, 1.6).fill({ color: 0xffffff, alpha: 0.6 });
  }
  for (let k = 0; k < 4; k++) g.circle(-6 + k * 4, 19, 1.5).fill(k < ind.level ? 0xecd08a : 0x000000).stroke({ width: 0.6, color: 0xc9a24a, alpha: k < ind.level ? 1 : 0.6 });
}

function plaque(text, size = 13, stripe = null) {
  const c = new Container();
  const t = new Text({ text, style: { fontFamily: FONT_BODY, fontWeight: '600', fontSize: size, fill: 0x2b2418 }, resolution: 3 });
  t.anchor.set(0.5);
  const bg = new Graphics();
  const w = t.width + 12, h = t.height + 2;
  bg.roundRect(-w / 2 + 1.5, -h / 2 + 2, w, h, 4).fill({ color: 0x000000, alpha: 0.3 });
  bg.roundRect(-w / 2, -h / 2, w, h, 4).fill(0xf3ead2).stroke({ width: 1.2, color: stripe ?? 0x9a7b3a });
  if (stripe != null) bg.roundRect(-w / 2, -h / 2, 5, h, 2).fill(stripe);
  c.addChild(bg, t);
  return c;
}

export async function createScene(host, game, terrain) {
  const app = new Application();
  await app.init({
    resizeTo: host, antialias: true, backgroundColor: 0x10171a, autoDensity: true,
    resolution: Math.min(2, window.devicePixelRatio || 1), preference: 'webgl',
  });
  host.appendChild(app.canvas);
  const W = game.world.w * S, H = game.world.h * S;

  const cam = new Container();
  app.stage.addChild(cam);
  const layers = {};
  for (const name of ['terrain', 'track', 'overlay', 'stations', 'trains', 'smoke', 'shadows', 'labels', 'fx', 'clouds', 'ui'])
    cam.addChild((layers[name] = new Container()));

  const chunkTex = new Map();
  const chunkSprites = terrain.chunks.map(c => {
    const tex = new Texture({ source: new CanvasSource({ resource: c.canvas, autoGenerateMipmaps: true, scaleMode: 'linear', addressMode: 'clamp-to-edge' }) });
    chunkTex.set(c, tex);
    const sp = new Sprite(tex);
    sp.position.set(c.tx * S, c.ty * S);
    sp.scale.set(1 / (terrain.k ?? 1)); // drawn coarser on a phone (see bakeScale): stretched to full size
    return sp;
  });
  const frameG = new Graphics();
  for (let k = 1; k <= 6; k++) frameG.rect(-k * 6, -k * 6, W + k * 12, H + k * 12).stroke({ width: 6, color: 0x000000, alpha: 0.09 });
  frameG.rect(-10, -10, W + 20, H + 20).stroke({ width: 3, color: 0xc9a24a, alpha: 0.8 });
  frameG.rect(-16, -16, W + 32, H + 32).stroke({ width: 1, color: 0xc9a24a, alpha: 0.45 });
  layers.terrain.addChild(frameG, ...chunkSprites);
  const coarseSprite = new Map(terrain.chunks.map((c, i) => [c, chunkSprites[i]]));

  // ---------- sharp pieces (a coarsely drawn landscape, on a phone: see sharpen.js) ----------
  const sharp = new Map(); // piece → { sprite, tex, canvas }
  const lastSeen = new Map(); // piece → when last in view (sharp pieces only)
  let job = null; // the piece being painted: { chunk, steps }
  const SLICE_MS = 6; // painting time a frame, so the view keeps moving smoothly
  const sharpFrames = []; // over how many frames each sharp piece was painted (for tests)
  function addSharp(c, canvas) {
    const tex = new Texture({ source: new CanvasSource({ resource: canvas, autoGenerateMipmaps: true, scaleMode: 'linear', addressMode: 'clamp-to-edge' }) });
    const sprite = new Sprite(tex);
    sprite.position.set(c.tx * S, c.ty * S);
    const coarse = coarseSprite.get(c);
    layers.terrain.addChildAt(sprite, layers.terrain.getChildIndex(coarse) + 1);
    coarse.visible = false;
    sharp.set(c, { sprite, tex, canvas });
  }
  function dropSharp(c) {
    const s = sharp.get(c);
    if (!s) return;
    s.sprite.destroy();
    s.tex.destroy(true);
    s.canvas.width = s.canvas.height = 0; // let the browser have the memory back at once
    coarseSprite.get(c).visible = true;
    sharp.delete(c);
    lastSeen.delete(c);
  }
  function stepSharp(now) {
    if (!(terrain.k < 1)) return;
    const v = { x: -cam.x / view.z, y: -cam.y / view.z, w: app.screen.width / view.z, h: app.screen.height / view.z };
    const wanted = needsSharp({ z: view.z, dpr: app.renderer.resolution, k: terrain.k }) ? inView(terrain.chunks, v, S) : [];
    const plan = planSharp({ wanted, have: lastSeen, now });
    for (const c of plan.evict) dropSharp(c);
    if (job && !wanted.slice(0, SHARP_MAX).includes(job.chunk)) job = null; // out of view before it was done
    if (!job && plan.next) job = { chunk: plan.next, steps: paintPiece(terrain.paint, game.world, S, plan.next, 1), frames: 0 };
    if (!job) return;
    job.frames++;
    const t0 = performance.now();
    let step;
    do step = job.steps.next(); while (!step.done && performance.now() - t0 < SLICE_MS);
    if (step.done) { addSharp(job.chunk, step.value); lastSeen.set(job.chunk, now); sharpFrames.push(job.frames); job = null; }
  }

  // ---------- track ----------
  const trackG = new Graphics();
  layers.track.addChild(trackG);
  function redrawTrack() {
    const { world } = game;
    trackG.clear();
    const ballast = [], bridges = [], rails = [], railsBy = new Map();
    for (let y = 0; y < world.h; y++) for (let x = 0; x < world.w; x++) {
      const i = y * world.w + x, bits = world.track[i];
      if (!bits) continue;
      const owner = world.trackOwner[i];
      if (!railsBy.has(owner)) railsBy.set(owner, []);
      for (const piece of tilePieces(bits)) {
        const pts = samplePiece(piece, x, y, S);
        (world.river[i] ? bridges : ballast).push(pts);
        rails.push(pts);
        railsBy.get(owner).push(pts);
      }
    }
    strokePaths(trackG, ballast, { width: S * 0.42, color: 0x8f846f, alpha: 0.55 });
    strokePaths(trackG, ballast, { width: S * 0.32, color: 0xb3a68c, alpha: 0.9 });
    strokePaths(trackG, bridges, { width: S * 0.5, color: 0x3a2a1a, alpha: 0.6 });
    strokePaths(trackG, bridges, { width: S * 0.4, color: 0x7a5a3a });
    strokePaths(trackG, bridges.flatMap(p => [offsetLine(p, S * 0.2), offsetLine(p, -S * 0.2)]), { width: 1.4, color: 0x3a2a1a });
    for (const pts of rails) walk(pts, 4.2, (x, y, a) => {
      const dx = -Math.sin(a) * S * 0.15, dy = Math.cos(a) * S * 0.15;
      trackG.moveTo(x - dx, y - dy).lineTo(x + dx, y + dy);
    });
    trackG.stroke({ width: 2, color: 0x5a3f2a });
    // your rails are steel-grey; a rival's are painted in its company colour
    for (const [owner, list] of railsBy) {
      const railLines = list.flatMap(p => [offsetLine(p, S * 0.075), offsetLine(p, -S * 0.075)]);
      const color = owner === 0 ? 0x34373c : rivalOf(game, owner)?.color ?? 0x34373c;
      strokePaths(trackG, railLines, { width: owner === 0 ? 1.7 : 2.2, color });
      strokePaths(trackG, railLines, { width: 0.6, color: 0xdfe2e6, alpha: owner === 0 ? 0.8 : 0.5 });
    }
  }

  // ---------- stations & labels ----------
  const stationViews = new Map();
  function redrawStations() {
    for (const s of game.stations) {
      const color = s.owner ? rivalOf(game, s.owner)?.color ?? null : null;
      const old = stationViews.get(s.id);
      // destroy, not just remove, and with its drawing (context): only then is its memory, GPU too, freed
      if (old) old.body.destroy({ children: true, context: true });
      const body = drawStation(s, game.world, color);
      layers.stations.addChild(body);
      let label = old?.label;
      if (!label || old.color !== color) { if (label) label.destroy({ children: true, context: true }); label = plaque(s.name, 13, color); layers.labels.addChild(label); }
      label.position.set((s.x + 0.5) * S, (s.y + 1.45) * S);
      stationViews.set(s.id, { body, label, color });
    }
  }

  const cityLabels = game.world.cities.map(city => {
    const t = new Text({
      text: city.name,
      style: {
        fontFamily: FONT_HEAD, fontWeight: '700', fontSize: [0, 15, 19, 24][city.size], fill: 0xfdf6e3,
        stroke: { color: 0x2b2418, width: 4, join: 'round' }, letterSpacing: 0.5,
        dropShadow: { color: 0x000000, alpha: 0.35, blur: 3, distance: 2, angle: Math.PI / 3 },
      },
      resolution: 3,
    });
    t.anchor.set(0.5, 1);
    t.position.set((city.x + 0.5) * S, (city.y - 0.35) * S);
    layers.labels.addChild(t);
    return t;
  });

  // ---------- industry markers ----------
  const markers = game.world.industries.map(ind => {
    const c = new Container();
    const badge = new Graphics();
    drawBadge(badge, ind);
    const name = new Text({ text: ind.name, style: { fontFamily: FONT_BODY, fontStyle: 'italic', fontWeight: '600', fontSize: 12, fill: 0xfdf6e3, stroke: { color: 0x1c1710, width: 3 } }, resolution: 3 });
    name.anchor.set(0, 0.5); name.position.set(14, 0);
    c.addChild(badge, name);
    c.position.set((ind.x + 0.5) * S, (ind.y - 0.15) * S);
    layers.labels.addChild(c);
    return { c, badge, name, ind, level: ind.level };
  });

  // ---------- towns growing ----------
  const CITY_FONT = [0, 15, 19, 24];
  function growCity(cityId, tiles) {
    const city = game.world.cities[cityId];
    for (const c of paintGrowth(terrain, city, tiles)) {
      chunkTex.get(c).source.update();
      const s = sharp.get(c);
      if (s) { growOnto(s.canvas, terrain, c, city, tiles, 1); s.tex.source.update(); }
      if (job?.chunk === c) job = null; // start that one again, with the new blocks
    }
    cityLabels[cityId].style.fontSize = CITY_FONT[city.size];
  }

  // ---------- overlays ----------
  const overlay = new Graphics();
  layers.overlay.addChild(overlay);
  const previewG = new Graphics();
  layers.fx.addChild(previewG);
  const costTag = new Text({ text: '', style: { fontFamily: FONT_BODY, fontWeight: '600', fontSize: 15, fill: 0xfdf6e3, stroke: { color: 0x1c1710, width: 4 } }, resolution: 3 });
  costTag.anchor.set(0, 1);
  layers.fx.addChild(costTag);
  const railhead = new Graphics();
  layers.fx.addChild(railhead);

  let hoverTile = null, catchmentFor = null, preview = null, railheadTile = null, selectedStation = null;

  function redrawOverlay() {
    overlay.clear();
    const box = (x, y, r, color, alpha) => {
      overlay.roundRect((x - r) * S, (y - r) * S, (2 * r + 1) * S, (2 * r + 1) * S, 10).fill({ color, alpha }).stroke({ width: 2, color, alpha: Math.min(1, alpha * 5) });
    };
    if (selectedStation) box(selectedStation.x, selectedStation.y, selectedStation.radius, 0xf0c75e, 0.12);
    if (catchmentFor) box(catchmentFor.x, catchmentFor.y, catchmentFor.r, catchmentFor.ok ? 0xf0c75e : 0xd9534f, 0.16);
    if (hoverTile) overlay.roundRect(hoverTile.x * S + 1, hoverTile.y * S + 1, S - 2, S - 2, 5).stroke({ width: 1.5, color: 0xffffff, alpha: 0.7 });
  }

  function redrawPreview() {
    previewG.clear(); costTag.text = '';
    if (!preview) return;
    const col = preview.affordable ? 0xf0c75e : 0xd9534f;
    // runs along existing track are shown faintly; the new track to build boldly
    const { tiles } = preview.path, fresh = preview.fresh ?? tiles.map(() => true);
    let from = 0;
    for (let i = 1; i <= fresh.length; i++) {
      if (i < fresh.length && fresh[i] === fresh[from]) continue;
      const pts = routePolyline(tiles.slice(from, i + 1), S).pts;
      if (fresh[from]) {
        strokePaths(previewG, [pts], { width: 9, color: 0x1c1710, alpha: 0.45 });
        walk(pts, 9, (x, y, a) => { previewG.moveTo(x - Math.cos(a) * 2.5, y - Math.sin(a) * 2.5).lineTo(x + Math.cos(a) * 2.5, y + Math.sin(a) * 2.5); });
        previewG.stroke({ width: 5, color: col, cap: 'round' });
      } else strokePaths(previewG, [pts], { width: 4, color: col, alpha: 0.45 });
      from = i;
    }
    const [ex, ey] = preview.path.tiles.at(-1);
    costTag.text = preview.path.cost ? cash(game, preview.cost ?? preview.path.cost) : 'existing line';
    costTag.style.fill = preview.affordable ? 0xfdf6e3 : 0xffb0a8;
    costTag.position.set((ex + 0.8) * S, (ey + 0.1) * S);
  }

  // ---------- trains ----------
  const trainViews = new Map();
  const polyCache = new WeakMap();
  const polyFor = path => { let p = polyCache.get(path); if (!p) polyCache.set(path, (p = routePolyline(path, S))); return p; };

  // Each kind of vehicle is drawn once into a small texture; trains are then cheap sprites.
  const vehicleTex = new Map();
  function vehicleTexture(key, draw) {
    let t = vehicleTex.get(key);
    if (!t) {
      const g = new Graphics(); draw(g);
      const b = g.getLocalBounds();
      const tex = app.renderer.generateTexture({ target: g, resolution: 5, antialias: true });
      t = { tex, ax: -b.x / b.width, ay: -b.y / b.height };
      g.destroy();
      vehicleTex.set(key, t);
    }
    return t;
  }
  function vehicleSprite(key, draw) {
    const sp = new Sprite();
    setVehicle(sp, key, draw);
    sp.scale.set(VS);
    return sp;
  }
  function setVehicle(sp, key, draw) {
    const t = vehicleTexture(key, draw);
    sp.texture = t.tex; sp.anchor.set(t.ax, t.ay);
  }

  function trainView(train) {
    let v = trainViews.get(train.id);
    const consist = `${train.loco?.id}:${train.cars.join()}`; // a new engine may change the look
    if (v && v.consist === consist) return v;
    if (v) v.root.destroy({ children: true, context: true, texture: false });
    const root = new Container();
    const parts = [];
    const traction = train.loco?.traction ?? 'steam';
    if (traction === 'steam') {
      parts.push({ g: vehicleSprite('loco', drawLoco), len: VEHICLE.loco });
      parts.push({ g: vehicleSprite('tender', drawTender), len: VEHICLE.tender });
    } else parts.push({ g: vehicleSprite(`loco-${traction}`, g => drawModernLoco(g, traction)), len: VEHICLE.loco });
    train.cars.forEach((type, k) => parts.push({ g: vehicleSprite(`${type}-0`, g => drawCar(g, type, false)), len: VEHICLE.car, type, k, loaded: false }));
    parts.slice().reverse().forEach(p => root.addChild(p.g));
    layers.trains.addChild(root);
    v = { root, parts, consist, steam: traction === 'steam', trail: v?.trail ?? null, legPath: v?.legPath ?? null, puff: 0 };
    trainViews.set(train.id, v);
    return v;
  }



  // what's on screen, with a margin, in world pixels
  let vis = { x0: 0, y0: 0, x1: 0, y1: 0 };
  const onScreen = (x, y) => x > vis.x0 && x < vis.x1 && y > vis.y0 && y < vis.y1;

  function placeTrain(train, dtReal, speedMul, puffEvery) {
    const v = trainView(train);
    let s;
    if (train.state === 'moving' && train.path) {
      if (v.legPath !== train.path) {
        const leg = polyFor(train.path);
        const end = v.trail && v.trail.pts.at(-1);
        // a refitted train sent off from elsewhere starts afresh from its new station
        const continuous = end && Math.hypot(end[0] - leg.pts[0][0], end[1] - leg.pts[0][1]) < 1;
        v.trail = extendTrail(continuous ? v.trail : null, leg);
        v.legPath = train.path;
      }
      const total = train.lengths.reduce((a, b) => a + b, 0);
      let done = 0;
      for (let k = 0; k < train.seg; k++) done += train.lengths[k];
      done += train.segPos;
      s = v.trail.legStart + (done / total) * (v.trail.length - v.trail.legStart);
    } else if (v.trail) {
      s = v.trail.length; // standing at the platform, wagons strung out behind
    } else {
      // bought but not yet departed: still inside the station (a new train: inside its engine shop)
      const st = game.stations[train.state === 'shop' ? train.builtAt : train.stops[train.stopIdx]];
      v.root.visible = false;
      v.head = { x: (st.x + 0.5) * S, y: (st.y + 0.5) * S, a: 0 };
      return;
    }
    const poly = v.trail;
    let cursor = s;
    let head = null;
    const here = pointAt(poly, s);
    v.root.visible = onScreen(here.x, here.y);
    if (!v.root.visible) { v.head = { x: here.x, y: here.y, a: here.angle }; return; }
    for (const p of v.parts) {
      p.g.visible = cursor - p.len > poly.hiddenBefore - 4; // shown once pulled (all but) clear of the station
      const front = pointAt(poly, cursor), back = pointAt(poly, cursor - p.len);
      p.g.position.set((front.x + back.x) / 2, (front.y + back.y) / 2);
      p.g.rotation = Math.atan2(front.y - back.y, front.x - back.x);
      if (!head) head = { x: front.x, y: front.y, a: p.g.rotation };
      if (p.type) {
        const loaded = !!train.cargo[p.k];
        if (loaded !== p.loaded) { p.loaded = loaded; setVehicle(p.g, `${p.type}-${loaded ? 1 : 0}`, g => drawCar(g, p.type, loaded)); }
      }
      cursor -= p.len + VEHICLE.gap;
    }
    // smoke from the stack
    const stack = { x: head.x - Math.cos(head.a) * 4.5, y: head.y - Math.sin(head.a) * 4.5 };
    const moving = train.state === 'moving' && speedMul > 0;
    v.puff -= dtReal * (moving ? 1 : 0.15) * (speedMul > 0 ? 1 : 0);
    if (v.steam && v.puff <= 0) { v.puff = moving ? puffEvery : 0.6; emitSmoke(stack.x, stack.y, moving ? 1 : 0.6); }
    v.head = head;
  }

  // ---------- smoke ----------
  const smokeTex = softTexture(64, [[0, 'rgba(255,255,255,0.95)'], [0.5, 'rgba(240,240,236,0.5)'], [1, 'rgba(230,230,225,0)']]);
  const MAX_PUFFS = 260;
  const puffs = [], spare = [];
  const wind = { x: 9, y: -4 };
  function emitSmoke(x, y, strength = 1, life = 2.4, grey = false) {
    if (puffs.length >= MAX_PUFFS || !onScreen(x, y)) return;
    let sp = spare.pop();
    if (!sp) { sp = new Sprite(smokeTex); sp.anchor.set(0.5); layers.smoke.addChild(sp); }
    sp.visible = true;
    sp.position.set(x, y);
    sp.tint = grey ? 0x8a8580 : 0xf4f2ee;
    puffs.push({ sp, t: 0, life: life * (0.8 + Math.random() * 0.4), vx: wind.x + (Math.random() - 0.5) * 8, vy: wind.y + (Math.random() - 0.5) * 8, s0: 0.08 * strength, s1: 0.42 * strength, a0: 0.75 });
  }
  function stepSmoke(dt) {
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { p.sp.visible = false; spare.push(p.sp); puffs[i] = puffs[puffs.length - 1]; puffs.pop(); continue; }
      p.sp.x += p.vx * dt; p.sp.y += p.vy * dt;
      p.sp.scale.set(p.s0 + (p.s1 - p.s0) * Math.sqrt(k));
      p.sp.alpha = p.a0 * (1 - k) * (1 - k);
    }
  }
  const chimneys = game.world.industries.filter(i => i.type === 'steelmill')
    .flatMap(i => [-0.28, -0.08, 0.12].map(ox => ({ x: (i.x + 0.5 + ox) * S, y: (i.y + 0.3) * S, t: Math.random() })));

  // ---------- clouds ----------
  const clouds = [];
  for (let k = 0; k < 6; k++) {
    const tex = cloudTexture(1000 + k * 77);
    const scale = 1.4 + Math.random() * 1.6;
    const shadow = new Sprite(tex); shadow.tint = 0x0b1a10; shadow.alpha = 0.16; shadow.scale.set(scale);
    const cloud = new Sprite(tex); cloud.scale.set(scale);
    layers.shadows.addChild(shadow); layers.clouds.addChild(cloud);
    clouds.push({ shadow, cloud, x: Math.random() * W, y: Math.random() * H, v: 6 + Math.random() * 6 });
  }
  function stepClouds(dt, zoom) {
    const alpha = Math.max(0, Math.min(0.4, (1.0 - zoom) * 0.8));
    const shown = zoom < 0.95; // large transparent sprites are costly; only worth it from afar
    layers.clouds.visible = layers.shadows.visible = shown;
    if (!shown) return;
    for (const c of clouds) {
      c.x += c.v * dt; c.y -= c.v * 0.3 * dt;
      if (c.x > W + 200) c.x = -700; if (c.y < -600) c.y = H + 100;
      c.cloud.position.set(c.x, c.y); c.cloud.alpha = alpha;
      c.shadow.position.set(c.x + 140, c.y + 110);
      c.shadow.alpha = 0.16 * Math.min(1, (0.95 - zoom) * 4);
    }
  }

  // ---------- floating revenue ----------
  const floaters = [];
  function floatText(x, y, text) {
    const t = new Text({ text, style: { fontFamily: FONT_HEAD, fontWeight: '700', fontSize: 17, fill: 0xf6d77a, stroke: { color: 0x2b2418, width: 4 } }, resolution: 3 });
    t.anchor.set(0.5);
    t.position.set(x, y - 14);
    layers.fx.addChild(t);
    floaters.push({ t, life: 2.4, age: 0 });
  }

  // ---------- camera ----------
  const view = { z: 1 };
  const minZoom = () => Math.min(app.screen.width / W, app.screen.height / H) * 0.95;
  // the map can be scrolled until any of its edges reaches the middle of the screen, at any zoom,
  // so nothing near an edge stays hidden under the top bar or the bottom panel
  function clampCam() {
    const z = view.z, sw = app.screen.width, sh = app.screen.height;
    cam.x = Math.min(sw / 2, Math.max(sw / 2 - W * z, cam.x));
    cam.y = Math.min(sh / 2, Math.max(sh / 2 - H * z, cam.y));
  }
  function zoomAt(sx, sy, factor) {
    const z = Math.max(minZoom(), Math.min(2.2, view.z * factor));
    const wx = (sx - cam.x) / view.z, wy = (sy - cam.y) / view.z;
    view.z = z; cam.scale.set(z);
    cam.x = sx - wx * z; cam.y = sy - wy * z;
    clampCam();
  }
  function panBy(dx, dy) { cam.x += dx; cam.y += dy; clampCam(); }
  function centerOn(wx, wy, z = view.z) {
    view.z = Math.max(minZoom(), Math.min(2.2, z)); cam.scale.set(view.z);
    cam.x = app.screen.width / 2 - wx * view.z; cam.y = app.screen.height / 2 - wy * view.z;
    clampCam();
  }
  const toTile = (sx, sy) => {
    const x = Math.floor((sx - cam.x) / view.z / S), y = Math.floor((sy - cam.y) / view.z / S);
    return x >= 0 && y >= 0 && x < game.world.w && y < game.world.h ? { x, y } : null;
  };

  // ---------- input ----------
  const handlers = { click: () => {}, hover: () => {}, rightClick: () => {} };
  const canvas = app.canvas;
  canvas.style.touchAction = 'none';
  const local = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const gestures = createGestures({
    tap: (p, ev) => { const t = toTile(p.x, p.y); if (t) (ev.button === 2 ? handlers.rightClick : handlers.click)(t, ev.pointerType); },
    panStart: () => { canvas.style.cursor = 'grabbing'; handlers.panStart?.(); },
    pan: (dx, dy) => panBy(dx, dy),
    pinch: (cx, cy, f) => zoomAt(cx, cy, f),
    hover: (p, ev) => { if (ev.pointerType === 'mouse') handlers.hover(toTile(p.x, p.y)); },
  });
  const ptr = e => ({ pointerId: e.pointerId, isPrimary: e.isPrimary, button: e.button, pointerType: e.pointerType, ...local(e) });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => { try { canvas.setPointerCapture(e.pointerId); } catch {} gestures.down(ptr(e)); });
  canvas.addEventListener('pointermove', e => gestures.move(ptr(e)));
  canvas.addEventListener('pointerup', e => { gestures.up(ptr(e)); if (!gestures.active) canvas.style.cursor = ''; });
  canvas.addEventListener('pointercancel', e => gestures.cancel(ptr(e)));
  canvas.addEventListener('lostpointercapture', e => gestures.lost(ptr(e)));
  canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') handlers.hover(null); });
  // a lift that happens over another element (a dialog that just opened) still ends the pointer
  window.addEventListener('pointerup', e => gestures.lost(ptr(e)));
  window.addEventListener('blur', () => gestures.reset());
  canvas.addEventListener('wheel', e => { e.preventDefault(); const p = local(e); zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });

  // initial view: whole map
  view.z = minZoom(); cam.scale.set(view.z); clampCam();
  app.renderer.on('resize', () => { if (view.z < minZoom()) view.z = minZoom(); cam.scale.set(view.z); clampCam(); });

  let pulse = 0;
  function frame(dtReal, speedMul) {
    stepSharp(performance.now());
    const m = 80 / view.z;
    vis = { x0: -cam.x / view.z - m, y0: -cam.y / view.z - m, x1: (app.screen.width - cam.x) / view.z + m, y1: (app.screen.height - cam.y) / view.z + m };
    const busy = Math.max(1, game.trains.length / 8);
    for (const t of game.trains) placeTrain(t, dtReal, speedMul, 0.07 * busy);
    // a retired train's drawing goes with it
    if (trainViews.size > game.trains.length) for (const [id, v] of trainViews) if (!game.trains.some(t => t.id === id)) { v.root.destroy({ children: true, context: true, texture: false }); trainViews.delete(id); }
    for (const c of chimneys) { c.t -= dtReal; if (c.t <= 0) { c.t = 0.35 + Math.random() * 0.3; emitSmoke(c.x, c.y, 1.3, 4, true); } }
    stepSmoke(dtReal);
    stepClouds(dtReal, view.z);
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i]; f.age += dtReal;
      f.t.y -= 14 * dtReal; f.t.alpha = Math.min(1, 3 * (1 - f.age / f.life));
      if (f.age >= f.life) { f.t.destroy(); floaters.splice(i, 1); }
    }
    // labels stay legible when zoomed out
    const ls = Math.max(0.9, Math.min(2.6, 0.95 / view.z));
    cityLabels.forEach(l => l.scale.set(ls));
    const ms = Math.max(0.75, Math.min(2.2, 0.8 / view.z));
    for (const m of markers) {
      if (m.level !== m.ind.level) { m.level = m.ind.level; drawBadge(m.badge, m.ind); }
      m.c.scale.set(ms);
      m.name.visible = view.z > 1.1;
    }
    for (const { label } of stationViews.values()) { label.scale.set(Math.max(0.8, Math.min(2, 0.85 / view.z))); label.visible = view.z > 0.45; }
    pulse += dtReal;
    railhead.clear();
    if (railheadTile) {
      const r = S * (0.42 + 0.08 * Math.sin(pulse * 5));
      railhead.circle((railheadTile.x + 0.5) * S, (railheadTile.y + 0.5) * S, r).stroke({ width: 3, color: 0xf0c75e, alpha: 0.95 });
      railhead.circle((railheadTile.x + 0.5) * S, (railheadTile.y + 0.5) * S, r + 4).stroke({ width: 1.5, color: 0x1c1710, alpha: 0.5 });
    }
  }

  redrawTrack(); redrawStations();
  return {
    app, view, W, H,
    on(name, fn) { handlers[name] = fn; },
    redrawTrack, redrawStations, frame, centerOn, floatText, growCity,
    sharpPieces: () => [...sharp].map(([c, s]) => ({ tx: c.tx, ty: c.ty, canvas: s.canvas })), // (for tests)
    sharpFrames: () => [...sharpFrames],
    zoomBy: f => zoomAt(app.screen.width / 2, app.screen.height / 2, f),
    pan: panBy,
    trainHead: id => trainViews.get(id)?.head,
    _view: id => trainViews.get(id),
    // for tests: where each vehicle of a train is drawn
    vehicles: id => { const v = trainViews.get(id); return v ? v.parts.map(p => ({ x: p.g.x, y: p.g.y, visible: v.root.visible && p.g.visible })) : []; },
    setHover(t) { hoverTile = t; redrawOverlay(); },
    setCatchment(c) { catchmentFor = c; redrawOverlay(); },
    setSelectedStation(s) { selectedStation = s; redrawOverlay(); },
    setPreview(p) { preview = p; redrawPreview(); },
    setRailhead(t) { railheadTile = t; },
    viewport: () => ({ x: -cam.x / view.z, y: -cam.y / view.z, w: app.screen.width / view.z, h: app.screen.height / view.z }),
  };
}
