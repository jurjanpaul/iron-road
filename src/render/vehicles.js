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
  } else {
    g.roundRect(-6.8, -2.6, 13.6, 5.2, 1).fill(st.roof);
    g.rect(-6.2, -0.6, 12.4, 1.2).fill({ color: 0xffffff, alpha: 0.12 });
    g.rect(-7.5, -3.6, 15, 0.6).fill(st.trim); g.rect(-7.5, 3, 15, 0.6).fill(st.trim);
  }
}
