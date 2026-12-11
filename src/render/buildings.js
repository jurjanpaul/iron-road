// Buildings on the map: a station with its platforms, improvements and engine shed (in its railroad's colour), and
// an industry's badge.
import { CARGO, INDUSTRY, yieldsOf } from '../economy.js';
import { Container, Graphics } from 'pixi.js';
import { S } from './units.js';

// ---------- stations ----------
export function drawStation(station, world, companyColor = null) {
  const container = new Container();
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
  container.addChild(body);
  container.position.set((station.x + 0.5) * S, (station.y + 0.5) * S);
  return container;
}

// Little outbuildings for each station improvement.
function drawImprovements(gfx, station, L, by, D) {
  const slots = [[-L / 2 - 8, by + D / 2], [L / 2 + 8, by + D / 2], [-L / 2 - 8, by + D + 7], [L / 2 + 8, by + D + 7], [0, by + D + 9]];
  const hut = (x, y, w, h, roof, wall = 0xcbb999) => {
    gfx.roundRect(x - w / 2 + 2, y - h / 2 + 2, w, h, 1.5).fill({ color: 0x000000, alpha: 0.3 });
    gfx.roundRect(x - w / 2, y - h / 2, w, h, 1.5).fill(wall);
    gfx.roundRect(x - w / 2 + 1, y - h / 2 + 1, w - 2, h - 2, 1).fill(roof);
    gfx.rect(x - w / 2 + 1, y - h / 2 + 1, w - 2, (h - 2) / 2).fill({ color: 0xffffff, alpha: 0.15 });
  };
  let k = 0;
  for (const id of station.improvements) {
    if (id === 'engineshop') { engineShed(gfx, L); continue; }
    if (id === 'yard') {
      for (const off of [-S * 0.62, -S * 0.78]) {
        gfx.moveTo(-L / 2, off).lineTo(L / 2, off).stroke({ width: S * 0.12, color: 0xb3a68c, alpha: 0.9 });
        for (let x = -L / 2 + 2; x < L / 2; x += 4) gfx.moveTo(x, off - 3).lineTo(x, off + 3).stroke({ width: 1.6, color: 0x5a3f2a });
        gfx.moveTo(-L / 2, off - 2).lineTo(L / 2, off - 2).moveTo(-L / 2, off + 2).lineTo(L / 2, off + 2).stroke({ width: 1.1, color: 0x34373c });
      }
      continue;
    }
    const [x, y] = slots[k++ % slots.length];
    if (id === 'postoffice') { hut(x, y, 11, 9, 0x3f5f8a); gfx.rect(x - 2.5, y - 1.5, 5, 3.4).fill(0xf3ead2); gfx.moveTo(x - 2.5, y - 1.5).lineTo(x, y + 0.5).lineTo(x + 2.5, y - 1.5).stroke({ width: 0.6, color: 0x3f5f8a }); }
    else if (id === 'restaurant') { hut(x, y, 11, 9, 0x8a4a2a); for (let i = -4; i < 5; i += 2) gfx.rect(x + i, y + 3.5, 1, 1.6).fill(i % 4 ? 0xf3ead2 : 0x8a2a2a); }
    else if (id === 'hotel') { hut(x, y, 15, 11, 0x4a5a6a, 0xe2d6bc); for (let i = -5; i <= 5; i += 2.5) gfx.rect(x + i - 0.6, y - 3, 1.2, 1.2).fill(0xecd08a); }
    else if (id === 'pens') { gfx.rect(x - 6, y - 5, 12, 10).fill({ color: 0x8a6a3a, alpha: 0.55 }).stroke({ width: 1.2, color: 0x5a3a1a }); gfx.moveTo(x - 6, y).lineTo(x + 6, y).stroke({ width: 0.8, color: 0x5a3a1a }); }
    else if (id === 'storage') { hut(x, y, 13, 9, 0x6a6e73); gfx.moveTo(x - 5, y).lineTo(x + 5, y).stroke({ width: 0.8, color: 0x2a2a2a, alpha: 0.6 }); }
  }
}

// The engine shop: a long brick shed with a slate roof and smoke vents, beyond one end of the station,
// a siding running in through its arched doors.
function engineShed(gfx, L) {
  const x0 = L / 2 + 4, len = 24, w = 12, y = -S * 0.56;
  // the siding, from the platform end into the shed
  for (const dy of [-2, 2]) gfx.moveTo(L / 2 - 10, y + dy).lineTo(x0 + 3, y + dy).stroke({ width: 1.1, color: 0x34373c });
  for (let x = L / 2 - 9; x < x0 + 2; x += 3.5) gfx.moveTo(x, y - 3.2).lineTo(x, y + 3.2).stroke({ width: 1.4, color: 0x5a3f2a });
  // shadow, brick walls, slate roof with its ridge
  gfx.roundRect(x0 + 2, y - w / 2 + 2, len, w, 1.5).fill({ color: 0x000000, alpha: 0.32 });
  gfx.roundRect(x0, y - w / 2, len, w, 1.5).fill(0x8a4a32);
  gfx.roundRect(x0 + 1, y - w / 2 + 1, len - 2, w - 2, 1).fill(0x3d4248);
  gfx.rect(x0 + 1, y - w / 2 + 1, len - 2, (w - 2) / 2).fill({ color: 0xffffff, alpha: 0.12 });
  gfx.moveTo(x0 + 1, y).lineTo(x0 + len - 1, y).stroke({ width: 0.8, color: 0x1f2226 });
  // smoke vents along the ridge
  for (const vx of [x0 + 7, x0 + 15]) { gfx.rect(vx - 1.6, y - 1.6, 3.2, 3.2).fill(0x26282c); gfx.rect(vx - 0.8, y - 0.8, 1.6, 1.6).fill(0x4a4d52); }
  // the arched doors, at the end facing the station
  gfx.roundRect(x0 - 0.6, y - 4.4, 1.6, 3.6, 0.8).fill(0x1a1410);
  gfx.roundRect(x0 - 0.6, y + 0.8, 1.6, 3.6, 0.8).fill(0x1a1410);
}

// Medallion marking an industry, with level pips: a sign of what it is, on the colour of what it produces.
const INDUSTRY_BADGE = { coalmine: 0x2b2b2b, cattlefarm: 0x5f7f34, steelmill: 0x5d7286 };
const badgeColor = type => INDUSTRY_BADGE[type] ?? CARGO[INDUSTRY[type].makes ?? Object.keys(yieldsOf(type))[0]].color;
const INK_LIGHT = 0xf3ead2;
const GLYPH = {
  coalmine(gfx) {
    gfx.moveTo(-5, 5).lineTo(0, -5).lineTo(5, 5).stroke({ width: 1.6, color: 0xd8c79f });
    gfx.circle(0, -5, 1.6).fill(0xd8c79f);
    for (const [x, y] of [[-3, 4], [0, 5.5], [3, 4.2], [-1.5, 2.8], [1.6, 3]]) gfx.circle(x, y, 1.3).fill(0x8a8a8a);
  },
  cattlefarm(gfx) {
    gfx.rect(-5.5, -1, 11, 6).fill(0x9b2f25);
    gfx.poly([-6.5, -1, 0, -6.5, 6.5, -1]).fill(0xb8442f);
    gfx.rect(-1.5, 1.5, 3, 3.5).fill(INK_LIGHT);
  },
  forest(gfx) { gfx.poly([0, -7, 5.5, 3, -5.5, 3]).fill(0x2a5a30); gfx.poly([0, -3, 6, 5.5, -6, 5.5]).fill(0x2a5a30); gfx.rect(-1, 5.5, 2, 2).fill(0x5a3a1e); },
  port(gfx) {
    gfx.circle(0, -5, 1.8).stroke({ width: 1.2, color: INK_LIGHT });
    gfx.moveTo(0, -3.2).lineTo(0, 5.5).stroke({ width: 1.4, color: INK_LIGHT });
    gfx.moveTo(-5, 1).quadraticCurveTo(0, 9, 5, 1).stroke({ width: 1.4, color: INK_LIGHT });
    gfx.moveTo(-3, -1.5).lineTo(3, -1.5).stroke({ width: 1.2, color: INK_LIGHT });
  },
  sheepfarm(gfx) { for (const [x, y] of [[-2.5, 0], [0.5, -1.6], [2.5, 0.6], [0, 1.8], [-1.2, -1.8]]) gfx.circle(x, y, 2.6).fill(0xf4f0e4); gfx.circle(4.6, -1.2, 1.7).fill(0x2a2620); gfx.rect(-2.5, 3.5, 1, 2.5).fill(0x2a2620).rect(1.5, 3.5, 1, 2.5).fill(0x2a2620); },
  hopgarden(gfx) { gfx.ellipse(0, 0.5, 3.6, 5.5).fill(0x9cc45a); for (const y of [-2.5, 0.5, 3.5]) gfx.moveTo(-3.2, y).lineTo(3.2, y).stroke({ width: 0.7, color: 0x5a7a2a }); gfx.moveTo(0, -5).lineTo(0, -7.5).stroke({ width: 1, color: 0x5a7a2a }); },
  saltworks(gfx) { gfx.poly([-6, 5, 0, -5, 6, 5]).fill(0xf2f2ee); gfx.moveTo(-6, 5).lineTo(6, 5).stroke({ width: 1, color: 0x9aa3a8 }); },
  grainfarm(gfx) {
    gfx.moveTo(0, 7).lineTo(0, -6).stroke({ width: 1.2, color: 0xf0d98a });
    for (const y of [-5, -2, 1]) { gfx.ellipse(-2, y, 1.6, 1).fill(0xf0d98a); gfx.ellipse(2, y, 1.6, 1).fill(0xf0d98a); }
  },
  dairy(gfx) { gfx.roundRect(-3.5, -2.5, 7, 9, 1.5).fill(0xe8e6e0); gfx.rect(-2, -5.5, 4, 3).fill(0xe8e6e0); gfx.rect(-3, -6.5, 6, 1.4).fill(0xb8b6b0); gfx.rect(-3.5, 1, 7, 1).fill(0x9a9890); },
  peatbog(gfx) { for (const [x, y] of [[-4, 2], [0, 2], [4, 2], [-2, -1.5], [2, -1.5], [0, -5]]) gfx.rect(x - 1.8, y - 1.4, 3.6, 2.8).fill(0x2e2216).stroke({ width: 0.5, color: 0xa08a6a }); },
  vineyard(gfx) { for (const [x, y] of [[-2.6, -2], [0, -2], [2.6, -2], [-1.3, 0.6], [1.3, 0.6], [0, 3.2]]) gfx.circle(x, y, 1.6).fill(0xb06aa0); gfx.moveTo(0, -4).lineTo(1.5, -6.5).stroke({ width: 1, color: 0x6a8a3a }); },
  oilwell(gfx) { gfx.moveTo(-4.5, 6).lineTo(0, -7).lineTo(4.5, 6).stroke({ width: 1.3, color: INK_LIGHT }); for (const y of [-2, 2]) gfx.moveTo(-(6 - y) * 0.45, y + 1.5).lineTo((6 - y) * 0.45, y + 1.5).stroke({ width: 0.9, color: INK_LIGHT }); },
};
// mills: a works with its chimney (and smoke), on the colour of what it makes
function works(gfx) {
  gfx.rect(-6, -1, 12, 6).fill(0xd8d4cc);
  gfx.rect(-5, -7, 2.5, 6).fill(0xd8d4cc);
  gfx.rect(0, -5, 2.5, 4).fill(0xd8d4cc);
  gfx.circle(-3.8, -9, 1.6).fill({ color: 0xffffff, alpha: 0.6 });
}
export function drawBadge(gfx, ind) {
  gfx.clear();
  gfx.circle(1.5, 1.5, 11).fill({ color: 0x000000, alpha: 0.35 });
  gfx.poly([-4, 8, 4, 8, 0, 15]).fill(0xc9a24a);
  gfx.circle(0, 0, 11).fill(0xc9a24a);
  gfx.circle(0, 0, 9.3).fill(badgeColor(ind.type));
  (GLYPH[ind.type] ?? works)(gfx);
  for (let k = 0; k < 4; k++) gfx.circle(-6 + k * 4, 19, 1.5).fill(k < ind.level ? 0xecd08a : 0x000000).stroke({ width: 0.6, color: 0xc9a24a, alpha: k < ind.level ? 1 : 0.6 });
}
