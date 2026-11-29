// The gallery (see gallery.mjs): every industry as painted on the map, its badge, and every wagon, empty and full.
import { paintIndustry, PAINTED } from '../../src/render/industryart.js';
import { carArt } from '../../src/render/carart.js';
import { CARGO_TYPES } from '../../src/economy.js';
import { makeRng } from '../../src/rng.js';

const S = 32, Z = 4;
const c = document.createElement('canvas');
c.width = PAINTED.length * (S + 8) * Z; c.height = (S + 20) * Z;
document.body.append(c);
const ctx = c.getContext('2d');
ctx.scale(Z, Z);
PAINTED.forEach((type, k) => {
  const x = k * (S + 8);
  ctx.fillStyle = '#9fb36a'; ctx.fillRect(x, 0, S, S); // clear land
  paintIndustry(ctx, { type }, x + S / 2, S / 2, S, makeRng(type));
  ctx.fillStyle = '#222'; ctx.font = '4px sans-serif'; ctx.fillText(type, x, S + 6);
});
const wagons = document.createElement('div');
wagons.innerHTML = CARGO_TYPES.map(t => `<div style="display:inline-block;margin:4px;text-align:center;font:11px sans-serif">${carArt(t, false).replace('<svg', '<svg width="150"')}${carArt(t, true).replace('<svg', '<svg width="150"')}<br>${t}</div>`).join('');
document.body.append(wagons);
