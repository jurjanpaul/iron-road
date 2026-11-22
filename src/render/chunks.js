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
