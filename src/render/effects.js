// Effects over the map: smoke from engines and steel mills, clouds and their shadows when zoomed out, and the
// revenue that floats up from a train when it delivers.
import { Sprite, Text } from 'pixi.js';
import { S } from './units.js';
import { FONT_HEAD } from './text.js';
import { softTexture, cloudTexture } from './textures.js';
import { CHIMNEYS } from './industryart.js';
import { tileIndexOf } from '../grid.js';

export function createEffects({ game, layers, W, H, onScreen }) {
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
  // the chimneys of the works that are open (more open later: see openIndustries), and where on their square
  const smoking = () => game.world.industries.filter(i => CHIMNEYS[i.type] && game.world.industryAt[tileIndexOf(game.world, i)] === i.id);
  let open = smoking();
  let chimneys = open.flatMap(i => CHIMNEYS[i.type].map(([ox, oy]) => ({ x: (i.x + 0.5 + ox) * S, y: (i.y + 0.5 + oy) * S, t: Math.random() })));
  const reopen = () => { open = smoking(); chimneys = open.flatMap(i => CHIMNEYS[i.type].map(([ox, oy]) => ({ x: (i.x + 0.5 + ox) * S, y: (i.y + 0.5 + oy) * S, t: Math.random() }))); };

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


  // a frame: mills puff, smoke drifts and fades, clouds sail, revenue rises and fades
  function step(dtReal, zoom) {
    for (const c of chimneys) { c.t -= dtReal; if (c.t <= 0) { c.t = 0.35 + Math.random() * 0.3; emitSmoke(c.x, c.y, 1.3, 4, true); } }
    stepSmoke(dtReal);
    stepClouds(dtReal, zoom);
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i]; f.age += dtReal;
      f.t.y -= 14 * dtReal; f.t.alpha = Math.min(1, 3 * (1 - f.age / f.life));
      if (f.age >= f.life) { f.t.destroy(); floaters.splice(i, 1); }
    }
  }

  return { emitSmoke, floatText, step, reopen };
}
