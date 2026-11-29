// The rolling stock as seen on the map, from above: steam engine and tender, electric or diesel engine, and each
// kind of wagon, empty or loaded.


// ---------- rolling stock, drawn facing +x ----------
export const VS = 1.2; // rolling stock scale
export const VEHICLE = { loco: 22 * VS, tender: 11 * VS, car: 15 * VS, gap: 2.5 * VS };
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

export function drawLoco(g) {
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
export function drawModernLoco(g, traction) {
  const body = traction === 'electric' ? 0x2f5a7a : 0x8a2a24;
  g.roundRect(-9.5, -3.6, 21, 9, 2).fill({ color: 0x000000, alpha: 0.28 }); // shadow
  g.roundRect(-11, -3.6, 23, 7.2, 2.4).fill(body);
  g.rect(-8.5, -2.4, 17, 4.8).fill({ color: 0xffffff, alpha: 0.1 }); // roof
  g.rect(9.2, -2.6, 1.6, 5.2).fill(0xcfe0e8).rect(-10.2, -2.6, 1.6, 5.2).fill(0xcfe0e8); // cab windows
  if (traction === 'electric') for (const x of [-4, 4]) g.rect(x - 1.5, -2.2, 3, 4.4).stroke({ width: 0.7, color: 0x1a1a1a });
  g.circle(11.6, 0, 0.9).fill(0xffe9a8);
}

export function drawTender(g) {
  g.roundRect(-5, -3.2, 11.5, 8, 1.5).fill({ color: 0x000000, alpha: 0.28 });
  g.roundRect(-5.5, -3.4, 11, 6.8, 1).fill(0x1d1d1d);
  g.rect(-4.5, -2.4, 9, 4.8).fill(0x0c0c0c);
  for (let k = 0; k < 7; k++) g.circle(-3.6 + (k % 4) * 2.4, -1.2 + Math.floor(k / 4) * 2.2, 0.7).fill(0x3a3a3a);
}

export function drawCar(g, type, loaded) {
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
  } else if (st.kind === 'open') {
    g.rect(-6.5, -2.6, 13, 5.2).fill({ color: 0x000000, alpha: 0.3 });
    if (loaded) { g.roundRect(-6.2, -2.3, 12.4, 4.6, 2).fill(st.load); for (let k = 0; k < 5; k++) g.circle(-4.5 + k * 2.2, (k % 2) - 0.5, 0.5).fill({ color: 0x000000, alpha: 0.25 }); }
  } else if (st.kind === 'flat') {
    g.rect(-7, -3, 14, 6).fill(st.body);
    if (loaded) for (const x of [-5.6, -1.4, 2.8]) g.roundRect(x, -2.4, 3.6, 4.8, 0.8).fill(st.load).stroke({ width: 0.4, color: 0x000000, alpha: 0.4 });
  } else if (st.kind === 'tubs') {
    g.rect(-7, -3, 14, 6).fill(st.body);
    for (const x of [-3.4, 3.4]) { g.circle(x, 0, 2.9).fill(st.load); if (loaded) g.circle(x, 0, 2).fill(0x0c0a08); }
  } else if (st.kind === 'tank') {
    g.roundRect(-7, -2.8, 14, 5.6, 2.8).fill(st.body);
    g.rect(-7, -0.5, 14, 1).fill(st.load);
    g.circle(0, 0, 1.4).fill(loaded ? 0x1a1816 : 0x6a6a66);
  } else {
    g.roundRect(-6.8, -2.6, 13.6, 5.2, 1).fill(st.roof);
    g.rect(-6.2, -0.6, 12.4, 1.2).fill({ color: 0xffffff, alpha: 0.12 });
    g.rect(-7.5, -3.6, 15, 0.6).fill(st.trim); g.rect(-7.5, 3, 15, 0.6).fill(st.trim);
  }
}
