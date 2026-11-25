// The landscape is baked into square pieces of CHUNK_TILES tiles: iOS refuses
// canvases over ~16.7 million pixels, and GPUs over 4096 pixels a side.
export const CHUNK_TILES = 32;

export function chunkLayout(w, h) {
  const rects = [];
  for (let ty = 0; ty < h; ty += CHUNK_TILES)
    for (let tx = 0; tx < w; tx += CHUNK_TILES)
      rects.push({ tx, ty, tw: Math.min(CHUNK_TILES, w - tx), th: Math.min(CHUNK_TILES, h - ty) });
  return rects;
}

// Memory for the drawn landscape: four bytes a pixel, at `k` times full resolution.
export const bakeBytes = (w, h, S, k) => w * h * (S * k) ** 2 * 4;
// A phone or tablet (and any device that says it has little memory) gets this much for the landscape;
// the eastern United States at full resolution (~130 MB) is known to work on an iPhone, Europe (~310 MB) not.
export const LIMITED_BUDGET = 150e6;
const SCALES = [1, 0.75, 0.5, 0.25];
// How sharp to draw the landscape: the finest scale that fits, never coarser than a quarter.
export function bakeScale({ w, h, S, limited }) {
  if (!limited) return 1;
  return SCALES.find(k => bakeBytes(w, h, S, k) <= LIMITED_BUDGET) ?? SCALES.at(-1);
}
// Phones and tablets: a coarse pointer, or the browser reporting 4 GB of memory or less.
export const limitedDevice = () =>
  (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || (navigator.deviceMemory ?? 8) <= 4;
