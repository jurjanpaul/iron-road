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
export const bakeBytes = (w, h, S, scale) => w * h * (S * scale) ** 2 * 4;
// A phone or tablet (and any device that says it has little memory) gets this much for the landscape, counting the
// smaller copies the graphics card keeps for zooming out (a third more). Europe at full resolution (~310 MB) is
// known not to work on an iPhone, and games on crowded maps were lost on phones, so the US and the Netherlands
// (~175 and ~158 MB with those copies) are drawn at 0.75 there too, sharpened when zoomed in (sharp-layer.js).
export const LIMITED_BUDGET = 150e6, MIPMAPS = 4 / 3;
const SCALES = [1, 0.75, 0.5, 0.25];
// How sharp to draw the landscape: the finest scale that fits, never coarser than a quarter.
export function bakeScale({ w, h, S, limited }) {
  if (!limited) return 1;
  return SCALES.find(scale => bakeBytes(w, h, S, scale) * MIPMAPS <= LIMITED_BUDGET) ?? SCALES.at(-1);
}
// Phones and tablets: a coarse pointer, or the browser reporting 4 GB of memory or less.
export const limitedDevice = () =>
  (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || (navigator.deviceMemory ?? 8) <= 4;
