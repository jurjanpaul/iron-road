// The landscape on screen: its pieces (terrain.js), each uploaded to the GPU once and then not kept in memory, as
// they never change (towns are drawn on top: towns.js). If the GPU loses them (a phone may, when the browser is in
// the background), they are painted again, one piece at a time, and uploaded again.
import { Sprite, Texture, CanvasSource } from 'pixi.js';
import { S } from './units.js';

export function createLandscape({ app, terrain, layer }) {
  const textures = new Map();
  const sprites = terrain.chunks.map(c => {
    // not garbage collected by PixiJS: it could only upload it again from the picture, which is gone
    const source = new CanvasSource({ resource: c.canvas, autoGenerateMipmaps: true, scaleMode: 'linear', addressMode: 'clamp-to-edge', autoGarbageCollect: false });
    const tex = new Texture({ source });
    textures.set(c, tex);
    const sp = new Sprite(tex);
    sp.position.set(c.tx * S, c.ty * S);
    sp.scale.set(1 / (terrain.k ?? 1)); // drawn coarser on a phone (see bakeScale): stretched to full size
    layer.addChild(sp);
    return sp;
  });

  // upload a piece's picture now, then let its memory go
  function upload(c) {
    const source = textures.get(c).source;
    app.renderer.texture.initSource(source);
    c.canvas.width = c.canvas.height = 0;
    c.canvas = null;
  }
  terrain.chunks.forEach(upload);

  // the GPU was lost and is back: every piece painted again (between frames, a piece at a time)
  let repainting = 0, repaints = 0;
  async function repaint() {
    const run = ++repainting;
    for (const c of terrain.chunks) {
      if (run !== repainting) return; // lost again meanwhile: the newer run does it
      c.canvas = terrain.repaint(c);
      const source = textures.get(c).source;
      source.resource = c.canvas;
      source.update();
      upload(c);
      await new Promise(res => setTimeout(res, 0));
    }
    repainting = 0;
    repaints++;
  }
  const onRestored = () => repaint();
  app.canvas.addEventListener('webglcontextrestored', onRestored);

  // the landscape changed at this square (an industry opened): the pieces showing it painted again, at once
  function repaintAt(x, y) {
    for (const c of terrain.chunks) {
      if (x < c.tx - 1 || x >= c.tx + c.tw + 1 || y < c.ty - 1 || y >= c.ty + c.th + 1) continue;
      c.canvas = terrain.repaint(c);
      const source = textures.get(c).source;
      source.resource = c.canvas;
      source.update();
      upload(c);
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
