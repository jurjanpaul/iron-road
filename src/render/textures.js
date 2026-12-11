// Soft round textures drawn on a canvas: a smoke puff, a cloud.
import { Texture } from 'pixi.js';

export function softTexture(size, stops) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([offset, col]) => gradient.addColorStop(offset, col));
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, size, size);
  return Texture.from(canvas);
}

export function cloudTexture(seed) {
  const canvas = document.createElement('canvas');
  canvas.width = 384; canvas.height = 220;
  const ctx = canvas.getContext('2d');
  let state = seed;
  const rand = () => ((state = (state * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 14; k++) {
    const x = 70 + rand() * 240, y = 70 + rand() * 80, rad = 40 + rand() * 50;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, rad);
    gradient.addColorStop(0, 'rgba(255,255,255,0.75)'); gradient.addColorStop(0.6, 'rgba(255,255,255,0.35)'); gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 384, 220);
  }
  return Texture.from(canvas);
}
