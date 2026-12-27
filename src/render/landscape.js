// The landscape on screen: its pieces (terrain.js), each uploaded to the GPU once and then not kept in memory, as
// they never change (towns are drawn on top: towns.js). If the GPU loses them (a phone may, when the browser is in
// the background), they are painted again, one piece at a time, and uploaded again. Without a graphics card PixiJS draws
// with the 2D canvas, each frame from the pictures themselves: then they are kept.
import { Sprite, Texture, CanvasSource, RendererType } from 'pixi.js';
import { S } from './units.js';

export function createLandscape({ app, terrain, layer }) {
  const textures = new Map(), hasGpu = app.renderer.type !== RendererType.CANVAS;
  const sprites = terrain.chunks.map(chunk => {
    // not garbage collected by PixiJS: it could only upload it again from the picture, which is gone
    const source = new CanvasSource({ resource: chunk.canvas, autoGenerateMipmaps: true, scaleMode: 'linear', addressMode: 'clamp-to-edge', autoGarbageCollect: false });
    const tex = new Texture({ source });
    textures.set(chunk, tex);
    const sprite = new Sprite(tex);
    sprite.position.set(chunk.tx * S, chunk.ty * S);
    sprite.scale.set(1 / (terrain.k ?? 1)); // drawn coarser on a phone (see bakeScale): stretched to full size
    layer.addChild(sprite);
    return sprite;
  });

  // upload a piece's picture now, then let its memory go
  function upload(chunk) {
    if (!hasGpu) return;
    const source = textures.get(chunk).source;
    app.renderer.texture.initSource(source);
    chunk.canvas.width = chunk.canvas.height = 0;
    chunk.canvas = null;
  }
  terrain.chunks.forEach(upload);

  // the GPU was lost and is back: every piece painted again (between frames, a piece at a time)
  let repainting = 0, repaints = 0;
  async function repaint() {
    const run = ++repainting;
    for (const chunk of terrain.chunks) {
      if (run !== repainting) return; // lost again meanwhile: the newer run does it
      chunk.canvas = terrain.repaint(chunk);
      const source = textures.get(chunk).source;
      source.resource = chunk.canvas;
      source.update();
      upload(chunk);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    repainting = 0;
    repaints++;
  }
  const onRestored = () => repaint();
  app.canvas.addEventListener('webglcontextrestored', onRestored);

  // the landscape changed at this square (an industry opened): the pieces showing it painted again, at once
  function repaintAt(x, y) {
    for (const chunk of terrain.chunks) {
      if (x < chunk.tx - 1 || x >= chunk.tx + chunk.tw + 1 || y < chunk.ty - 1 || y >= chunk.ty + chunk.th + 1) continue;
      chunk.canvas = terrain.repaint(chunk);
      const source = textures.get(chunk).source;
      source.resource = chunk.canvas;
      source.update();
      upload(chunk);
    }
  }

  return {
    sprites,
    repaintAt,
    busy: () => repainting > 0,
    repaints: () => repaints, // (for tests)
    destroy: () => app.canvas.removeEventListener('webglcontextrestored', onRestored),
  };
}
