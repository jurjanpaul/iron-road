// The gallery (see gallery.mjs): every industry as painted on the map, its badge, and every wagon, empty and full.
import { paintIndustry, PAINTED } from '../../src/render/industryart.js';
import { carArt } from '../../src/render/carart.js';
import { CARGO_TYPES } from '../../src/economy.js';
import { makeRng } from '../../src/rng.js';

const TILE = 32, ZOOM = 4;
const canvas = document.createElement('canvas');
canvas.width = PAINTED.length * (TILE + 8) * ZOOM; canvas.height = (TILE + 20) * ZOOM;
document.body.append(canvas);
const ctx = canvas.getContext('2d');
ctx.scale(ZOOM, ZOOM);
PAINTED.forEach((type, k) => {
  const x = k * (TILE + 8);
  ctx.fillStyle = '#9fb36a'; ctx.fillRect(x, 0, TILE, TILE); // clear land
  paintIndustry(ctx, { type }, x + TILE / 2, TILE / 2, TILE, makeRng(type));
  ctx.fillStyle = '#222'; ctx.font = '4px sans-serif'; ctx.fillText(type, x, TILE + 6);
});
const wagons = document.createElement('div');
wagons.innerHTML = CARGO_TYPES.map(cargo => `<div style="display:inline-block;margin:4px;text-align:center;font:11px sans-serif">${carArt(cargo, false).replace('<svg', '<svg width="150"')}${carArt(cargo, true).replace('<svg', '<svg width="150"')}<br>${cargo}</div>`).join('');
document.body.append(wagons);
