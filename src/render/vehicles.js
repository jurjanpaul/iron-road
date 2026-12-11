// The rolling stock as seen on the map, from above: steam engine and tender, electric or diesel engine, and each
// kind of wagon, empty or loaded.


import { LOCO_LOOKS } from './locoart.js';

// ---------- rolling stock, drawn facing +x ----------
export const VS = 1.2; // rolling stock scale
export const VEHICLE = { car: 15 * VS, gap: 2.5 * VS }; // (engines and tenders: engineLength, tenderLength)
const CAR_STYLE = {
  passengers: { body: 0x6d2323, roof: 0x8d3a2e, trim: 0xc9a24a },
  mail: { body: 0x23493f, roof: 0x3a6a5c, trim: 0xc9a24a },
  livestock: { body: 0x7a5230, roof: 0x936640, trim: 0x4a3018 },
  coal: { body: 0x2c2c2e, roof: 0x3d3d40, trim: 0x55565a },
  steel: { body: 0x3e4247, roof: 0x5d7286, trim: 0x8a96a3 },
  // the regions' wagons (see carart.js): vans, open wagons with their heap, flats with their load, tanks
  goods: { body: 0x4a3d6e, roof: 0x5f5288, trim: 0xc9a24a },
  food: { body: 0xd8d2c4, roof: 0xe8e4da, trim: 0x8a8478 },
  textiles: { body: 0x6e2a4c, roof: 0x8a3c62, trim: 0xc9a24a },
  paper: { body: 0x55606c, roof: 0x6c7884, trim: 0xd8d4cc },
  beer: { body: 0x7a4a2a, roof: 0x94603a, trim: 0x3a2412 },
  jenever: { body: 0x3f4c58, roof: 0x56646f, trim: 0xa89070 },
  hops: { kind: 'open', body: 0x556b2f, load: 0xe2dcc8 },
  salt: { kind: 'open', body: 0x5d6670, load: 0xf2f2ee },
  nitrate: { kind: 'open', body: 0x6a5a44, load: 0xd8cfb4 },
  fertiliser: { body: 0x6a5a2e, roof: 0x84723c, trim: 0xe2d8b8 },
  grain: { kind: 'open', body: 0x7a5a2a, load: 0xd9b24a },
  peat: { kind: 'open', body: 0x4a3a28, load: 0x2e2216 },
  grapes: { kind: 'open', body: 0x6a4a2a, load: 0x5c2a4d },
  wood: { kind: 'flat', body: 0x4a3a2c, load: 0xb08454 },
  cotton: { kind: 'flat', body: 0x4a3a2c, load: 0xf2eee2 },
  wool: { kind: 'flat', body: 0x3a3a3e, load: 0xc8bca2 },
  oil: { kind: 'tubs', body: 0x3a2c20, load: 0x8a6236 },
  wine: { kind: 'tubs', body: 0x3a2420, load: 0x8a3a2a },
  petroleum: { kind: 'tank', body: 0x9a9a96, load: 0xa0782a },
  chemicals: { kind: 'tank', body: 0x4d6a62, load: 0xd8d4cc },
};

// ---------- engines, each from its own look (locoart.js LOCO_LOOKS: the same as its picture in the dialogs) ----------
const hexN = s => parseInt(s.slice(1), 16);
const lookOf = loco => LOCO_LOOKS[loco?.id] ?? LOCO_LOOKS.american;
const modernLook = look => look.special === 'modern';
// lengths, unscaled: a steam engine grows with its wheels (a leading bogie, a trailing axle); an electric or diesel
// with its shape; a tender with its own size
function engineUnits(loco) {
  const look = lookOf(loco);
  if (look.special === 'grasshopper') return 15;
  if (modernLook(look)) return { railcar: 34, tgv: 27, streamliner: 26, crocodile: 25 }[look.shape] ?? 23;
  return 17 + (look.bogie ? 3 : look.leadR ? 1.5 : 0) + (look.trailR ? 2 : 0);
}
export const engineLength = loco => engineUnits(loco) * VS;
const tenderUnits = loco => ((loco?.traction ?? 'steam') === 'steam' ? 11 * (lookOf(loco).tender?.w ?? 40) / 42 : 0);
export const tenderLength = loco => tenderUnits(loco) * VS;

const shadow = (gfx, x0, x1, w) => gfx.roundRect(x0 + 1.2, -w / 2 + 0.6, x1 - x0, w, 2).fill({ color: 0x000000, alpha: 0.28 });

export function drawEngine(gfx, loco) {
  const look = lookOf(loco);
  if (look.special === 'grasshopper') return drawGrasshopper(gfx, look);
  if (modernLook(look)) return drawBodied(gfx, look, engineUnits(loco));
  const L = engineUnits(loco), x0 = -L / 2, x1 = L / 2, c = look.colors;
  const cabLen = look.cab === 'none' ? 4.5 : 6.5, front = x1 - (look.pilot ? 3 : 1.2);
  shadow(gfx, x0, x1, 8.2);
  gfx.rect(x0, -3.4, front - x0, 6.8).fill(hexN(c.frame)); // frame and footplate
  if (look.board) gfx.rect(x0 + cabLen, -3.4, front - x0 - cabLen, 0.8).fill(0x8a6a44).rect(x0 + cabLen, 2.6, front - x0 - cabLen, 0.8).fill(0x8a6a44);
  if (look.splasher) for (const s of [-1, 1]) gfx.roundRect(x0 + cabLen + 1.5, s > 0 ? 2.3 : -3.8, 4.5, 1.5, 0.75).fill(hexN(look.splasher === 'slotted' ? c.wheel : c.boiler));
  if (look.cyl) for (const s of [-1, 1]) gfx.rect(front - 4.5, s > 0 ? 2.6 : -3.9, 3.2, 1.3).fill(hexN(c.frame)).rect(front - 4.5, s > 0 ? 2.6 : -3.9, 3.2, 0.4).fill({ color: 0xffffff, alpha: 0.15 });
  // the boiler, with its bands
  const b0 = x0 + cabLen - 0.5, b1 = front - 0.6, bl = b1 - b0;
  gfx.roundRect(b0, -2.7, bl, 5.4, 2.6).fill(hexN(c.boiler));
  gfx.rect(b0 + 0.5, -1.7, bl - 1, 1).fill({ color: 0xffffff, alpha: 0.16 });
  for (const p of [0.08, 0.45, 0.82]) gfx.rect(b0 + p * bl, -2.75, 0.7, 5.5).fill(hexN(c.band));
  // the firebox, at the cab end: a copper haystack, a pointed Gothic one, or flush with the boiler
  if (look.firebox === 'haystack') gfx.circle(b0 + 1.6, 0, 2.9).fill(hexN(c.band)).circle(b0 + 1.6, 0, 1.4).fill({ color: 0xffffff, alpha: 0.2 });
  else if (look.firebox === 'gothic') gfx.poly([b0, -2.6, b0 + 2.4, -2.6, b0 + 3.6, 0, b0 + 2.4, 2.6, b0, 2.6]).fill(hexN(c.band)).poly([b0 + 0.6, -1.4, b0 + 2.2, -1.4, b0 + 2.9, 0, b0 + 2.2, 1.4, b0 + 0.6, 1.4]).fill({ color: 0x000000, alpha: 0.18 });
  for (const p of look.domes ?? []) gfx.circle(b0 + p * bl, 0, 1.5).fill(hexN(c.band)).circle(b0 + p * bl - 0.4, -0.4, 0.5).fill({ color: 0xffffff, alpha: 0.35 });
  if (look.valves) gfx.circle(b0 + 2.4, 0, 0.9).fill(hexN(c.band));
  if (look.beams) for (const p of [0.3, 0.72]) gfx.circle(b0 + p * bl, 0, 1.5).fill(0x3a3a3a).rect(b0 + p * bl - 0.5, -3.2, 1, 6.4).fill(0x2a2622); // the cylinders on top, crossheads across
  if (look.bell) gfx.circle(b0 + look.bell * bl, 1.6, 0.8).fill(0xd4ad52);
  // the chimney, by its shape
  const sx = b1 - 2.6;
  const stack = { balloon: [2.3, 0x1a1a1a], diamond: [2, 0x1a1a1a], tall: [1.5, 0x111111], straight: [1.6, 0x151515], copper: [1.6, 0x151515] }[look.stack] ?? [1.6, 0x151515];
  gfx.circle(sx, 0, stack[0]).fill(stack[1]).circle(sx, 0, stack[0] * 0.55).fill(0x050505);
  if (look.stack === 'copper') gfx.circle(sx, 0, stack[0]).stroke({ width: 0.7, color: 0xc87533 });
  if (look.stack === 'balloon') gfx.circle(sx, 0, stack[0]).stroke({ width: 0.5, color: 0x3a3a3a });
  // the cab: a roof over the footplate, or none (the crew in the open, with a handrail)
  if (look.cab === 'none') gfx.rect(x0 + 0.4, -3, cabLen - 1, 6).stroke({ width: 0.5, color: 0x9a8a6a });
  else gfx.roundRect(x0, -3.9, cabLen, 7.8, look.cab === 'wood' ? 0.8 : 1.6).fill(hexN(c.cab ?? c.boiler)).rect(x0 + 0.5, -3.4, cabLen - 1, 1.2).fill({ color: 0xffffff, alpha: 0.14 });
  // the front: a cowcatcher and lamp, or a buffer beam
  if (look.pilot) gfx.poly([front, -3.4, x1, 0, front, 3.4]).fill(0x9a2b1f);
  else gfx.rect(front - 0.2, -3.6, 1.2, 7.2).fill(0x8a2a1e).circle(front + 1.2, -2.5, 0.7).fill(0x2a2a2a).circle(front + 1.2, 2.5, 0.7).fill(0x2a2a2a);
  if (look.lamp) gfx.rect(front - 0.4, -1, 1.2, 2).fill(0x2a2a2a).circle(front + 0.3, 0, 0.8).fill(0xffe9a8); // (on the smokebox front)
}

// the Grasshopper: an upright boiler on a little frame
function drawGrasshopper(gfx, look) {
  const c = look.colors;
  shadow(gfx, -7.5, 7.5, 8);
  gfx.rect(-7.5, -3.2, 15, 6.4).fill(hexN(c.frame));
  for (const s of [-1, 1]) gfx.rect(-6.5, s > 0 ? 2.4 : -3.6, 13, 1.2).fill(hexN(c.wheel));
  gfx.circle(0.5, 0, 3.5).fill(hexN(c.boiler)).circle(0.5, 0, 3.5).stroke({ width: 0.7, color: hexN(c.band) });
  gfx.circle(0.5, 0, 1.4).fill(0x111111).circle(0.5, 0, 0.8).fill(0x050505);
  gfx.rect(-7.2, -2.6, 3, 5.2).stroke({ width: 0.5, color: 0x9a8a6a }); // the open footplate
}

// electrics, diesels and the streamliner: a body by its shape, its stripe along the sides, the roof, pantographs
function drawBodied(gfx, look, L) {
  const x0 = -L / 2, x1 = L / 2, body = hexN(look.body), stripe = hexN(look.stripe), roof = hexN(look.roof);
  shadow(gfx, x0, x1, 8);
  const cabWindows = (a, b) => gfx.rect(a, -2.6, 1.4, 5.2).fill(0xbfd6e0).rect(b - 1.4, -2.6, 1.4, 5.2).fill(0xbfd6e0);
  const sides = (a, b, w) => gfx.rect(a, -w / 2, b - a, 0.7).fill(stripe).rect(a, w / 2 - 0.7, b - a, 0.7).fill(stripe);
  switch (look.shape) {
    case 'crocodile': { // a cab in the middle, long low hoods at both ends
      gfx.roundRect(x0, -2.6, L, 5.2, 1.4).fill(body).rect(x0 + 1, -1.6, L - 2, 3.2).fill({ color: 0x000000, alpha: 0.12 });
      gfx.roundRect(-5.5, -3.6, 11, 7.2, 1).fill(body).rect(-4.4, -2, 8.8, 4).fill(roof);
      sides(-5.5, 5.5, 7.2); cabWindows(-5.3, 5.3);
      break;
    }
    case 'railcar': { // two cars, joined over a shared bogie, rounded at both ends
      const mid = 0;
      for (const [a, b] of [[x0, mid - 0.6], [mid + 0.6, x1]]) {
        gfx.roundRect(a, -3.5, b - a, 7, 3).fill(body).roundRect(a + 1.8, -1.8, b - a - 3.6, 3.6, 1.4).fill(roof);
        sides(a + 2, b - 2, 7);
      }
      gfx.rect(mid - 0.7, -2.4, 1.4, 4.8).fill(0x2a2a2a);
      cabWindows(x0 + 0.6, x1 - 0.6);
      break;
    }
    case 'tgv': { // a long pointed nose
      gfx.poly([x0, -3.5, x1 - 7, -3.5, x1, -0.8, x1, 0.8, x1 - 7, 3.5, x0, 3.5]).fill(body);
      gfx.rect(x0 + 1.4, -1.8, L - 9.4, 3.6).fill(roof);
      sides(x0, x1 - 7, 7);
      gfx.poly([x1 - 6.5, -2.4, x1 - 3.2, -1.4, x1 - 3.2, 1.4, x1 - 6.5, 2.4]).fill(0x1d2a33); // the windscreen
      break;
    }
    case 'streamliner': { // a steam engine under a full casing, rounded nose, the cab at the back
      gfx.roundRect(x0, -3.6, L, 7.2, 3.4).fill(body).roundRect(x0 + 1.4, -1.6, L - 5, 3.2, 1.6).fill(roof);
      sides(x0 + 2, x1 - 3, 7.2);
      gfx.circle(x1 - 6, 0, 1.4).fill(0x151515); // the chimney through the casing
      gfx.rect(x0 + 0.5, -2.6, 1.4, 5.2).fill(0xbfd6e0);
      break;
    }
    default: { // box, round: a body with a cab at each end
      const r = look.shape === 'round' ? 3.2 : 1;
      gfx.roundRect(x0, -3.6, L, 7.2, r).fill(body).rect(x0 + 2.6, -1.8, L - 5.2, 3.6).fill(roof);
      sides(x0 + 1.5, x1 - 1.5, 7.2); cabWindows(x0 + 0.7, x1 - 0.7);
    }
  }
  if (look.pantograph) {
    const at = look.shape === 'tgv' ? [x0 + 4] : look.shape === 'crocodile' ? [-2.5, 2.5] : [-L / 4, L / 4];
    for (const x of at) gfx.poly([x - 1.6, 0, x, -1.6, x + 1.6, 0, x, 1.6]).stroke({ width: 0.6, color: 0x1a1a1a });
  }
  gfx.circle(x1 - 0.6, 0, 0.8).fill(0xffe9a8);
}

// a steam engine's tender, by its look: its colour and size, coal or wood
export function drawEngineTender(gfx, loco) {
  const look = lookOf(loco), T = tenderUnits(loco);
  if (!T) return;
  const colour = hexN(modernLook(look) ? look.body : look.colors.tender), x0 = -T / 2;
  shadow(gfx, x0, T / 2, 8);
  gfx.roundRect(x0, -3.4, T, 6.8, 1).fill(colour);
  gfx.rect(x0 + 0.5, -3.4, T - 1, 0.7).fill({ color: 0xffffff, alpha: 0.12 });
  if (modernLook(look)) return void gfx.roundRect(x0 + 1.4, -1.6, T - 2.8, 3.2, 1.4).fill(hexN(look.roof)); // (cased)
  if (look.tender?.load === 'barrel') { // a water barrel on a low wagon
    gfx.rect(x0 + 0.9, -2.5, T - 1.8, 5).fill(0x5a3a22);
    gfx.roundRect(x0 + 1.2, -2.2, T * 0.62, 4.4, 2.2).fill(0x8a6038);
    for (const t of [0.25, 0.5, 0.75]) gfx.rect(x0 + 1.2 + T * 0.62 * t - 0.3, -2.2, 0.6, 4.4).fill(0x2a2622);
  } else if ((look.tender?.load ?? 'coal') === 'wood') {
    gfx.rect(x0 + 0.9, -2.5, T - 1.8, 5).fill(0x5a3a22);
    for (let y = -2.1; y < 2.5; y += 1.1) gfx.rect(x0 + 1.1, y, T - 2.2, 0.75).fill(0xa8784a);
  } else {
    gfx.rect(x0 + 0.9, -2.5, T - 1.8, 5).fill(0x0c0c0c);
    for (let k = 0; k < Math.floor(T / 1.5); k++) gfx.circle(x0 + 1.8 + (k % Math.floor(T / 2.4)) * 2.4, -1.2 + Math.floor(k / Math.floor(T / 2.4)) * 2.2, 0.7).fill(0x3a3a3a);
  }
}

export function drawCar(gfx, type, loaded) {
  const style = CAR_STYLE[type];
  gfx.roundRect(-6.5, -3.2, 14.5, 8, 1.5).fill({ color: 0x000000, alpha: 0.28 });
  gfx.roundRect(-7.5, -3.6, 15, 7.2, 1.2).fill(style.body);
  if (type === 'coal') {
    gfx.rect(-6.5, -2.6, 13, 5.2).fill(0x48484b);
    if (loaded) { gfx.roundRect(-6.2, -2.3, 12.4, 4.6, 2).fill(0x101010); for (let k = 0; k < 6; k++) gfx.circle(-4.5 + k * 1.8, (k % 2) - 0.5, 0.6).fill(0x5a5a5a); }
  } else if (type === 'steel') {
    gfx.rect(-7, -3, 14, 6).fill(0x2a2d31);
    if (loaded) for (const y of [-1.9, 0, 1.9]) gfx.rect(-6, y - 0.7, 12, 1.4).fill(0x9aa8b6);
  } else if (type === 'livestock') {
    gfx.rect(-6.8, -2.9, 13.6, 5.8).fill(style.roof);
    for (let x = -6; x <= 6; x += 2) gfx.rect(x, -2.9, 0.7, 5.8).fill(style.trim);
  } else if (style.kind === 'open') {
    gfx.rect(-6.5, -2.6, 13, 5.2).fill({ color: 0x000000, alpha: 0.3 });
    if (loaded) { gfx.roundRect(-6.2, -2.3, 12.4, 4.6, 2).fill(style.load); for (let k = 0; k < 5; k++) gfx.circle(-4.5 + k * 2.2, (k % 2) - 0.5, 0.5).fill({ color: 0x000000, alpha: 0.25 }); }
  } else if (style.kind === 'flat') {
    gfx.rect(-7, -3, 14, 6).fill(style.body);
    if (loaded) for (const x of [-5.6, -1.4, 2.8]) gfx.roundRect(x, -2.4, 3.6, 4.8, 0.8).fill(style.load).stroke({ width: 0.4, color: 0x000000, alpha: 0.4 });
  } else if (style.kind === 'tubs') {
    gfx.rect(-7, -3, 14, 6).fill(style.body);
    for (const x of [-3.4, 3.4]) { gfx.circle(x, 0, 2.9).fill(style.load); if (loaded) gfx.circle(x, 0, 2).fill(0x0c0a08); }
  } else if (style.kind === 'tank') {
    gfx.roundRect(-7, -2.8, 14, 5.6, 2.8).fill(style.body);
    gfx.rect(-7, -0.5, 14, 1).fill(style.load);
    gfx.circle(0, 0, 1.4).fill(loaded ? 0x1a1816 : 0x6a6a66);
  } else {
    gfx.roundRect(-6.8, -2.6, 13.6, 5.2, 1).fill(style.roof);
    gfx.rect(-6.2, -0.6, 12.4, 1.2).fill({ color: 0xffffff, alpha: 0.12 });
    gfx.rect(-7.5, -3.6, 15, 0.6).fill(style.trim); gfx.rect(-7.5, 3, 15, 0.6).fill(style.trim);
  }
}
