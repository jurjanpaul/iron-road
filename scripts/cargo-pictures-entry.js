// The help's pictures of every cargo's wagon (loaded) and every industry's square, as painted on the map; see
// cargo-pictures.mjs.
import { paintIndustries } from '../src/render/industryart.js';
import { carArt } from '../src/render/carart.js';
import { CARGO_TYPES, INDUSTRY } from '../src/economy.js';

const S = 32, Z = 3;
for (const type of Object.keys(INDUSTRY)) {
  const c = document.createElement('canvas');
  c.id = `works-${type}`; c.width = c.height = S * Z;
  const ctx = c.getContext('2d');
  ctx.scale(Z, Z);
  ctx.fillStyle = '#a3b56c'; ctx.fillRect(0, 0, S, S); // clear land
  paintIndustries(ctx, { seed: 'help', w: 1, industries: [{ id: 0, type, x: 0, y: 0 }], industryAt: [0] }, S, () => true);
  document.body.append(c);
}
for (const type of CARGO_TYPES) {
  const d = document.createElement('div');
  d.id = `wagon-${type}`; d.style.cssText = 'display:inline-block;padding:2px;background:#efe7d2';
  d.innerHTML = carArt(type, true).replace('<svg', '<svg width="132"');
  document.body.append(d);
}
