// Bakes the landscape, which never changes, into pieces: hill-shaded relief, painted coastlines, rivers, forests and
// industries. Towns grow, so they are drawn on top of it (towns.js); this records the colour of the ground in each
// square for them, and puts the towns on the minimap.
import { T, isWater } from '../world.js';
import { makeRng, tileRng } from '../rng.js';
import { chunkLayout } from './chunks.js';
import { paintIndustry } from './industryart.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];

const C = {
  deep: hex(0x173f57), mid: hex(0x2b6884), shallow: hex(0x5ea6b0), foam: hex(0xe3f0ea),
  sand: hex(0xd9c998), grassDry: hex(0xb3bd6c), grassLush: hex(0x7f9f4c), forestFloor: hex(0x587a37),
  hill: hex(0xa39a63), rock: hex(0x8a7c69), rockLight: hex(0xa89c88), snow: hex(0xf4f3ee),
};

function valueNoise(seed) {
  const r = makeRng(seed);
  const N = 256, grid = new Float32Array(N * N);
  for (let i = 0; i < grid.length; i++) grid[i] = r();
  const at = (x, y) => grid[((y & 255) << 8) | (x & 255)];
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
  };
  return (x, y) => 0.5 * noise(x, y) + 0.3 * noise(x * 2.1 + 17, y * 2.1 + 5) + 0.2 * noise(x * 4.3 + 3, y * 4.3 + 11);
}

// Bilinear sample of a per-tile field at fractional tile coordinates (tile centres at .5)
function sampler(world, field) {
  const { w, h } = world;
  return (tx, ty) => {
    tx -= 0.5; ty -= 0.5;
    const x0 = Math.max(0, Math.min(w - 1, Math.floor(tx))), y0 = Math.max(0, Math.min(h - 1, Math.floor(ty)));
    const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
    const fx = clamp01(tx - x0), fy = clamp01(ty - y0);
    const a = field[y0 * w + x0], b = field[y0 * w + x1], c = field[y1 * w + x0], d = field[y1 * w + x1];
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
  };
}

// Relief grid at 4 cells per tile, with fine detail that grows with altitude, then blurred.
function reliefGrid(world, noise) {
  const R = 4, gw = world.w * R, gh = world.h * R;
  const elev = sampler(world, world.elev);
  let g = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const tx = (x + 0.5) / R, ty = (y + 0.5) / R;
    const e = elev(tx, ty);
    const rough = 0.012 + 0.16 * smooth(0.36, 0.62, e);
    const ridged = 1 - Math.abs(2 * noise(tx * 0.9 + 40, ty * 0.9) - 1);
    g[y * gw + x] = e + rough * ((noise(tx * 1.7, ty * 1.7) - 0.5) * 1.4 + (ridged - 0.6) * 1.6);
  }
  for (let pass = 0; pass < 3; pass++) {
    const o = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
        s += g[yy * gw + xx]; n++;
      }
      o[y * gw + x] = s / n;
    }
    g = o;
  }
  return { g, gw, gh, R };
}

function groundFields(world, S, noise) {
  const shore = sampler(world, world.shore), wet = sampler(world, world.wet);
  const woodsField = Float32Array.from(world.terrain, t => (t === T.WOODS ? 1 : 0));
  const woods = sampler(world, woodsField);
  const { g, gw, gh, R } = reliefGrid(world, noise);
  const relief = (gx, gy) => g[Math.max(0, Math.min(gh - 1, gy)) * gw + Math.max(0, Math.min(gw - 1, gx))];
  const cell = S / R;
  const shadeGrid = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const dx = relief(x + 1, y) - relief(x - 1, y), dy = relief(x, y + 1) - relief(x, y - 1);
    shadeGrid[y * gw + x] = Math.max(-0.55, Math.min(0.55, -(dx * 1.0 + dy * 0.8) * 11));
  }
  const shadeAt = (gx, gy) => shadeGrid[Math.max(0, Math.min(gh - 1, gy)) * gw + Math.max(0, Math.min(gw - 1, gx))];
  return { shore, wet, woods, relief, shadeAt, cell, islet: isletField(world) };
}

// Small islands (no land squares: see real.js), as a signed distance in squares to the nearest one's outline
// (positive inside), looked up only near them (-Infinity elsewhere): worked out once on a fine grid (GRID points a
// square's side, near islands only) and read between its points.
const ISLET_REACH = 1.5, GRID = 8;
function isletField(world) {
  const near = new Map(); // square → the islands within reach of it
  const flag = new Uint8Array(world.w * world.h); // 1: near an island (a quick test for every pixel)
  (world.islets ?? []).forEach(ring => {
    const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
    for (let y = Math.floor(Math.min(...ys) - ISLET_REACH); y <= Math.max(...ys) + ISLET_REACH; y++)
      for (let x = Math.floor(Math.min(...xs) - ISLET_REACH); x <= Math.max(...xs) + ISLET_REACH; x++) {
        if (x < 0 || y < 0 || x >= world.w || y >= world.h) continue;
        const key = y * world.w + x;
        flag[key] = 1;
        if (!near.has(key)) near.set(key, []);
        near.get(key).push(ring);
      }
  });
  const grids = new Map(); // square → (GRID+1)² distances at its grid points, filled when first needed
  const gridOf = key => {
    let g = grids.get(key);
    if (g) return g;
    const rings = near.get(key), x0 = key % world.w, y0 = Math.floor(key / world.w);
    g = new Float32Array((GRID + 1) ** 2);
    for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) {
      let best = -Infinity;
      for (const ring of rings) best = Math.max(best, signedDistance(ring, x0 + i / GRID, y0 + j / GRID));
      g[j * (GRID + 1) + i] = best;
    }
    grids.set(key, g);
    return g;
  };
  return (tx, ty) => {
    const sx = Math.floor(tx), sy = Math.floor(ty), key = sy * world.w + sx;
    if (sx < 0 || sy < 0 || sx >= world.w || sy >= world.h || !flag[key]) return -Infinity;
    const g = gridOf(key), fx = (tx - sx) * GRID, fy = (ty - sy) * GRID;
    const i = Math.min(GRID - 1, Math.floor(fx)), j = Math.min(GRID - 1, Math.floor(fy)), u = fx - i, v = fy - j, n = GRID + 1;
    return lerp(lerp(g[j * n + i], g[j * n + i + 1], u), lerp(g[(j + 1) * n + i], g[(j + 1) * n + i + 1], u), v);
  };
}
function signedDistance(ring, x, y) {
  let d = Infinity, inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    if ((by > y) !== (ay > y) && x < ((ax - bx) * (y - by)) / (ay - by) + bx) inside = !inside;
    const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)));
    d = Math.min(d, Math.hypot(x - ax - t * vx, y - ay - t * vy));
  }
  return inside ? d : -d;
}

// Paints rows ly0..ly1 of a piece's ground into its image. k: the resolution, as a fraction of S pixels a
// square; each pixel is sampled at its centre in full-size units.
function groundRows(img, S, noise, fields, r, k, ly0, ly1) {
  const { shore, wet, woods, relief, shadeAt, cell, islet } = fields;
  const W = img.width, ox = r.tx * S, oy = r.ty * S;
  const px = img.data;
  for (let ly = ly0; ly < ly1; ly++) {
    const y = (ly + 0.5) / k - 0.5 + oy;
    const ty = (y + 0.5) / S;
    for (let lx = 0; lx < W; lx++) {
      const x = (lx + 0.5) / k - 0.5 + ox;
      const tx = (x + 0.5) / S;
      const grain = noise(x * 0.35, y * 0.35);
      const coarse = noise(tx * 0.9, ty * 0.9);
      let sh = shore(tx, ty) + (noise(tx * 2.3, ty * 2.3) - 0.5) * 0.9, beach = 0.22;
      // a small island nearby: its outline, frayed finely (the mainland's coarser fraying would shred it), taken where
      // it is nearer than the shore; fading out within a square or so at sea, so the water around has no seam
      const isl = islet(tx, ty);
      if (isl > -ISLET_REACH) {
        let si = isl + (noise(tx * 7.1, ty * 7.1) - 0.5) * 0.1 + (noise(tx * 19, ty * 19) - 0.5) * 0.04;
        if (si < 0) si *= 2.5; // the sea deepens quickly off a small island: a narrow band of shallows
        if (si > sh) { sh += (si - sh) * smooth(-1.4, -0.4, si); if (si > 0) beach = 0.07; }
      }
      // relief sample + gradient (bilinear over relief cells)
      const gxf = x / cell - 0.5, gyf = y / cell - 0.5;
      const gx = Math.floor(gxf), gy = Math.floor(gyf), fx = gxf - gx, fy = gyf - gy;
      const e = lerp(lerp(relief(gx, gy), relief(gx + 1, gy), fx), lerp(relief(gx, gy + 1), relief(gx + 1, gy + 1), fx), fy);
      let col;
      if (sh < 0) {
        const depth = -sh;
        col = depth < 1.2 ? mix(C.shallow, C.mid, smooth(0, 1.2, depth)) : mix(C.mid, C.deep, smooth(1.2, 6, depth));
        col = mix(col, C.foam, (1 - smooth(0, 0.16, depth)) * 0.85);
        const ripple = noise(x * 0.08 + y * 0.02, y * 0.11) - 0.5;
        col = col.map(v => v * (1 + ripple * 0.08));
      } else {
        const wv = wet(tx, ty) + (coarse - 0.5) * 0.25;
        col = mix(C.grassDry, C.grassLush, smooth(0.35, 0.7, wv));
        col = mix(col, C.forestFloor, woods(tx, ty) * 0.85);
        col = mix(col, C.hill, smooth(0.38, 0.5, e));
        col = mix(col, C.rock, smooth(0.5, 0.62, e));
        col = mix(col, C.rockLight, smooth(0.62, 0.72, e));
        col = mix(col, C.snow, smooth(0.82, 0.9, e + (grain - 0.5) * 0.05) * 0.9);
        col = mix(col, C.sand, (1 - smooth(0, beach, sh)) * 0.8);
        // hill shading, light from the north-west
        const shade = lerp(lerp(shadeAt(gx, gy), shadeAt(gx + 1, gy), fx), lerp(shadeAt(gx, gy + 1), shadeAt(gx + 1, gy + 1), fx), fy);
        const k = 1 + shade * (0.55 + 0.5 * smooth(0.4, 0.65, e));
        col = col.map(v => v * k);
      }
      const k2 = 0.95 + grain * 0.1;
      const o = (ly * W + lx) * 4;
      px[o] = col[0] * k2; px[o + 1] = col[1] * k2; px[o + 2] = col[2] * k2; px[o + 3] = 255;
    }
  }
}

function riverPaths(world, S) {
  const { w } = world;
  const paths = [];
  for (const course of world.rivers) {
    const pts = course.map(i => { const r = tileRng(world.seed, i % w, Math.floor(i / w), 4); return [((i % w) + 0.5 + (r() - 0.5) * 0.5) * S, (Math.floor(i / w) + 0.5 + (r() - 0.5) * 0.5) * S]; });
    // run on into the adjacent water body
    const last = course.at(-1), lx = last % w, ly = Math.floor(last / w);
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const nx = lx + dx, ny = ly + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < world.h && isWater(world.terrain[ny * w + nx])) { pts.push([(nx + 0.5) * S, (ny + 0.5) * S]); break; }
    }
    for (let it = 0; it < 3; it++) {
      const out = [pts[0]];
      for (let k = 0; k < pts.length - 1; k++) {
        const [ax, ay] = pts[k], [bx, by] = pts[k + 1];
        out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
      }
      out.push(pts.at(-1));
      pts.splice(0, pts.length, ...out);
    }
    paths.push(pts);
  }
  return paths;
}

function paintRivers(ctx, paths, S) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const pts of paths) {
    const n = pts.length;
    // draw in chunks so the river widens downstream
    const chunks = 6;
    for (let c = 0; c < chunks; c++) {
      const a = Math.floor((c * (n - 1)) / chunks), b = Math.min(n - 1, Math.floor(((c + 1) * (n - 1)) / chunks) + 1);
      const sub = pts.slice(a, b + 1);
      if (sub.length < 2) continue;
      const width = S * (0.13 + 0.2 * (c / chunks));
      const draw = (wid, color) => {
        ctx.beginPath(); ctx.moveTo(sub[0][0], sub[0][1]);
        for (let k = 1; k < sub.length - 1; k++) {
          const mx = (sub[k][0] + sub[k + 1][0]) / 2, my = (sub[k][1] + sub[k + 1][1]) / 2;
          ctx.quadraticCurveTo(sub[k][0], sub[k][1], mx, my);
        }
        ctx.lineTo(sub.at(-1)[0], sub.at(-1)[1]);
        ctx.strokeStyle = color; ctx.lineWidth = wid; ctx.stroke();
      };
      draw(width + 3, 'rgba(70,84,48,0.55)');
      draw(width, '#3f7f98');
      draw(width * 0.45, 'rgba(150,200,210,0.55)');
    }
  }
}

function tree(ctx, x, y, r, conifer, shade) {
  ctx.fillStyle = 'rgba(25,35,15,0.28)';
  ctx.beginPath(); ctx.ellipse(x + r * 0.7, y + r * 0.55, r * 1.05, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
  if (conifer) {
    ctx.fillStyle = ['#2c4d2c', '#335a31', '#284528'][Math.floor(shade * 3)];
    ctx.beginPath(); ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x + r, y + r * 0.8); ctx.lineTo(x - r, y + r * 0.8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(160,190,120,0.25)';
    ctx.beginPath(); ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x - r, y + r * 0.8); ctx.lineTo(x - r * 0.2, y + r * 0.6); ctx.closePath(); ctx.fill();
    return;
  }
  ctx.fillStyle = ['#3d6a2c', '#4a7733', '#355f29', '#56803a'][Math.floor(shade * 4)];
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(170,200,110,0.35)';
  ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.55, 0, Math.PI * 2); ctx.fill();
}

function paintTrees(ctx, world, S, r) {
  const trees = [];
  const { w, h } = world;
  for (let ty = Math.max(0, r.ty - 1); ty < Math.min(h, r.ty + r.th + 1); ty++) for (let tx = Math.max(0, r.tx - 1); tx < Math.min(w, r.tx + r.tw + 1); tx++) {
    const i = ty * w + tx, t = world.terrain[i];
    const rng = tileRng(world.seed, tx, ty, 1);
    if (isWater(t) || world.cityAt[i] >= 0 || world.industryAt[i] >= 0) continue;
    const count = t === T.WOODS ? 11 : t === T.HILLS ? 2 : t === T.MOUNTAINS ? (world.elev[i] < 0.68 ? 2 : 0) : rng() < 0.18 ? 1 : 0;
    for (let k = 0; k < count; k++) {
      const fx = rng(), fy = rng();
      if (world.river[i] && Math.abs(fx - 0.5) < 0.3 && Math.abs(fy - 0.5) < 0.3) continue;
      if (world.shore[i] < 1.2 && (fx < 0.2 || fx > 0.8 || fy < 0.2 || fy > 0.8)) continue;
      trees.push({ x: (tx + fx) * S, y: (ty + fy) * S, r: S * (0.1 + rng() * 0.06), conifer: t === T.MOUNTAINS || (t === T.HILLS && rng() < 0.6) || rng() < 0.15, shade: rng() });
    }
  }
  trees.sort((a, b) => a.y - b.y || a.x - b.x).forEach(t => tree(ctx, t.x, t.y, t.r, t.conifer, t.shade));
}

export const ROOFS = ['#a4472f', '#8c3b2e', '#6e4a3c', '#5b6470', '#9a5a36'];

export function house(ctx, x, y, hw, hh, roof, horizontal) {
  ctx.fillStyle = 'rgba(30,25,15,0.35)';
  ctx.fillRect(x - hw / 2 + 2, y - hh / 2 + 2, hw, hh);
  ctx.fillStyle = roof;
  ctx.fillRect(x - hw / 2, y - hh / 2, hw, hh);
  ctx.fillStyle = 'rgba(255,240,220,0.22)';
  if (horizontal) ctx.fillRect(x - hw / 2, y - hh / 2, hw, hh / 2);
  else ctx.fillRect(x - hw / 2, y - hh / 2, hw / 2, hh);
  ctx.strokeStyle = 'rgba(40,20,10,0.5)'; ctx.lineWidth = 0.6;
  ctx.beginPath();
  if (horizontal) { ctx.moveTo(x - hw / 2, y); ctx.lineTo(x + hw / 2, y); } else { ctx.moveTo(x, y - hh / 2); ctx.lineTo(x, y + hh / 2); }
  ctx.stroke();
}

// (exported for the help's pictures: scripts/cargo-pictures.mjs)
export function paintIndustries(ctx, world, S, near) {
  for (const ind of world.industries) {
    if (!near(ind.x, ind.y) || world.industryAt[ind.y * world.w + ind.x] !== ind.id) continue; // (not yet open: see openIndustries)
    const rng = tileRng(world.seed, ind.x, ind.y, 3);
    const cx = (ind.x + 0.5) * S, cy = (ind.y + 0.5) * S;
    if (ind.type === 'cattlefarm') {
      const crops = ['#d9c56c', '#a9b85e', '#b9985e', '#c9b46a', '#8fa957'];
      for (let k = 0; k < 4; k++) {
        const ox = (k % 2 ? 0.25 : -0.25) * S, oy = (k < 2 ? -0.25 : 0.25) * S;
        ctx.save(); ctx.translate(cx + ox, cy + oy); ctx.rotate((rng() - 0.5) * 0.2);
        ctx.fillStyle = crops[Math.floor(rng() * crops.length)];
        ctx.fillRect(-S * 0.22, -S * 0.22, S * 0.44, S * 0.44);
        ctx.strokeStyle = 'rgba(90,70,40,0.25)'; ctx.lineWidth = 0.7;
        for (let r = -0.18; r <= 0.18; r += 0.06) { ctx.beginPath(); ctx.moveTo(-S * 0.2, r * S); ctx.lineTo(S * 0.2, r * S); ctx.stroke(); }
        ctx.restore();
      }
      house(ctx, cx - S * 0.06, cy + S * 0.02, S * 0.24, S * 0.16, '#9b2f25', true);
      ctx.fillStyle = '#c9c6bf'; ctx.beginPath(); ctx.arc(cx + S * 0.13, cy - S * 0.04, S * 0.06, 0, Math.PI * 2); ctx.fill();
    } else if (ind.type === 'coalmine') {
      const grd = ctx.createRadialGradient(cx + 2, cy + 2, 1, cx + 2, cy + 2, S * 0.42);
      grd.addColorStop(0, '#2a2622'); grd.addColorStop(1, 'rgba(40,36,32,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(cx + 2, cy + 2, S * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1e1b18'; ctx.beginPath(); ctx.ellipse(cx + S * 0.12, cy + S * 0.12, S * 0.2, S * 0.14, 0.4, 0, Math.PI * 2); ctx.fill();
      house(ctx, cx - S * 0.18, cy + S * 0.05, S * 0.2, S * 0.14, '#5a4a3c', true);
      ctx.strokeStyle = '#7a5532'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx - S * 0.12, cy - S * 0.05); ctx.lineTo(cx, cy - S * 0.3); ctx.lineTo(cx + S * 0.12, cy - S * 0.05); ctx.stroke();
      ctx.fillStyle = '#3a3a3a'; ctx.beginPath(); ctx.arc(cx, cy - S * 0.3, 2.4, 0, Math.PI * 2); ctx.fill();
    } else if (ind.type === 'steelmill') {
      ctx.fillStyle = 'rgba(60,55,50,0.45)'; ctx.fillRect(cx - S * 0.45, cy - S * 0.4, S * 0.9, S * 0.8);
      house(ctx, cx - S * 0.08, cy + S * 0.05, S * 0.62, S * 0.3, '#7d3b2b', true);
      house(ctx, cx + S * 0.2, cy - S * 0.22, S * 0.3, S * 0.16, '#5c5f63', true);
      for (const ox of [-0.28, -0.08, 0.12]) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(cx + ox * S + 2, cy - S * 0.2 + 2, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#4a3a32'; ctx.beginPath(); ctx.arc(cx + ox * S, cy - S * 0.2, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1b1715'; ctx.beginPath(); ctx.arc(cx + ox * S, cy - S * 0.2, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    } else paintIndustry(ctx, ind, cx, cy, S, rng);
  }
}

const nextTick = () => new Promise(res => setTimeout(res, 0));
const nearRect = r => (x, y) => x >= r.tx - 1 && x < r.tx + r.tw + 1 && y >= r.ty - 1 && y < r.ty + r.th + 1;

// Paints one piece of the landscape at `k` times full resolution onto a new canvas, in steps: it yields after
// each strip of rows of ground (the slow part), so the work can be spread over frames (see sharpen.js),
// and returns the canvas. Everything is painted in full-size units, onto a canvas k times as fine.
const STRIP = 64;
export function* paintPiece(paint, world, S, r, k = 1, ground = null) {
  const { noise, fields, rivers } = paint;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(r.tw * S * k); canvas.height = Math.round(r.th * S * k);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(canvas.width, canvas.height);
  for (let ly = 0; ly < canvas.height; ly += STRIP) {
    groundRows(img, S, noise, fields, r, k, ly, Math.min(canvas.height, ly + STRIP));
    yield;
  }
  if (ground) recordGround(ground, img, world, S, r, k);
  ctx.putImageData(img, 0, 0);
  ctx.save();
  ctx.scale(k, k);
  ctx.translate(-r.tx * S, -r.ty * S);
  paintRivers(ctx, rivers, S);
  paintIndustries(ctx, world, S, nearRect(r));
  paintTrees(ctx, world, S, r);
  ctx.restore();
  return canvas;
}
const finish = steps => { let s; do s = steps.next(); while (!s.done); return s.value; };

// the colour of the bare ground in the middle of each square of piece r (before rivers and trees), for towns
function recordGround(ground, img, world, S, r, k) {
  for (let ty = r.ty; ty < r.ty + r.th; ty++) for (let tx = r.tx; tx < r.tx + r.tw; tx++) {
    const px = Math.min(img.width - 1, Math.floor((tx - r.tx + 0.5) * S * k)), py = Math.min(img.height - 1, Math.floor((ty - r.ty + 0.5) * S * k));
    const o = (py * img.width + px) * 4, i = (ty * world.w + tx) * 3;
    ground[i] = img.data[o]; ground[i + 1] = img.data[o + 1]; ground[i + 2] = img.data[o + 2];
  }
}

// Bakes the landscape into pieces (see chunks.js), reporting progress as it goes; at `k` times full resolution (see
// bakeScale). The painting tools are kept: for sharp pieces (see sharpen.js), and to paint a piece again (`repaint`)
// once its picture, uploaded to the GPU and not kept in memory, is lost with the GPU.
export async function bakeTerrain(world, S, onProgress = () => {}, { k = 1 } = {}) {
  const noise = valueNoise(`${world.seed}-paint`);
  const paint = { noise, fields: groundFields(world, S, noise), rivers: riverPaths(world, S) };
  const ground = new Uint8Array(world.w * world.h * 3);
  const chunks = [];
  const rects = chunkLayout(world.w, world.h);
  for (const [n, r] of rects.entries()) {
    const canvas = finish(paintPiece(paint, world, S, r, k, ground));
    chunks.push({ ...r, canvas, pw: canvas.width, ph: canvas.height });
    onProgress((n + 1) / rects.length);
    await nextTick();
  }
  const terrain = { world, S, k, chunks, paint, ground, mini: document.createElement('canvas') };
  terrain.repaint = (c, kk = k) => finish(paintPiece(paint, world, S, c, kk));
  terrain.groundAt = (x, y) => { const i = (y * world.w + x) * 3; return (ground[i] << 16) | (ground[i + 1] << 8) | ground[i + 2]; };
  terrain.mini.width = 320;
  terrain.mini.height = Math.round((320 * world.h) / world.w);
  chunks.forEach(c => drawMini(terrain, c));
  for (const city of world.cities) miniTown(terrain, city.tiles);
  return terrain;
}

function drawMini(terrain, c) {
  const k = terrain.mini.width / (terrain.world.w * terrain.S);
  const ctx = terrain.mini.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c.canvas, c.tx * terrain.S * k, c.ty * terrain.S * k, c.tw * terrain.S * k, c.th * terrain.S * k);
}

// Town squares on the minimap: a dot of roofs and streets each.
export function miniTown(terrain, tiles) {
  const ctx = terrain.mini.getContext('2d');
  const k = terrain.mini.width / terrain.world.w;
  ctx.fillStyle = '#9c5a44';
  for (const [x, y] of tiles) ctx.fillRect(x * k, y * k, Math.max(1, k), Math.max(1, k));
}
