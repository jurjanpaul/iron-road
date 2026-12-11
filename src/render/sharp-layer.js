// On a phone the landscape is drawn coarsely, to fit in memory; this swaps in sharp pieces where the map is in view
// and zoomed in close enough to tell, painting one a little each frame, and drops the ones longest out of view
// (see sharpen.js for the choices).
import { Sprite, Texture, CanvasSource } from 'pixi.js';
import { needsSharp, inView, planSharp, SHARP_MAX } from './sharpen.js';
import { paintPiece } from './terrain.js';
import { S } from './units.js';

export function createSharpLayer({ app, cam, view, game, terrain, layers, coarseSprite }) {
  const sharp = new Map(); // piece → { sprite, tex, canvas }
  const lastSeen = new Map(); // piece → when last in view (sharp pieces only)
  let job = null; // the piece being painted: { chunk, steps }
  const SLICE_MS = 6; // painting time a frame, so the view keeps moving smoothly
  const sharpFrames = []; // over how many frames each sharp piece was painted (for tests)
  function addSharp(chunk, canvas) {
    const tex = new Texture({ source: new CanvasSource({ resource: canvas, autoGenerateMipmaps: true, scaleMode: 'linear', addressMode: 'clamp-to-edge' }) });
    const sprite = new Sprite(tex);
    sprite.position.set(chunk.tx * S, chunk.ty * S);
    const coarse = coarseSprite.get(chunk);
    layers.terrain.addChildAt(sprite, layers.terrain.getChildIndex(coarse) + 1);
    coarse.visible = false;
    sharp.set(chunk, { sprite, tex, canvas });
  }
  function dropSharp(chunk) {
    const entry = sharp.get(chunk);
    if (!entry) return;
    entry.sprite.destroy();
    entry.tex.destroy(true);
    entry.canvas.width = entry.canvas.height = 0; // let the browser have the memory back at once
    coarseSprite.get(chunk).visible = true;
    sharp.delete(chunk);
    lastSeen.delete(chunk);
  }
  function stepSharp(now) {
    if (!(terrain.k < 1)) return;
    const viewport = { x: -cam.x / view.z, y: -cam.y / view.z, w: app.screen.width / view.z, h: app.screen.height / view.z };
    const wanted = needsSharp({ z: view.z, dpr: app.renderer.resolution, k: terrain.k }) ? inView(terrain.chunks, viewport, S) : [];
    const plan = planSharp({ wanted, have: lastSeen, now });
    for (const chunk of plan.evict) dropSharp(chunk);
    if (job && !wanted.slice(0, SHARP_MAX).includes(job.chunk)) job = null; // out of view before it was done
    if (!job && plan.next) job = { chunk: plan.next, steps: paintPiece(terrain.paint, game.world, S, plan.next, 1), frames: 0 };
    if (!job) return;
    job.frames++;
    const t0 = performance.now();
    let step;
    do step = job.steps.next(); while (!step.done && performance.now() - t0 < SLICE_MS);
    if (step.done) { addSharp(job.chunk, step.value); lastSeen.set(job.chunk, now); sharpFrames.push(job.frames); job = null; }
  }


  // the landscape changed at this square (an industry opened): sharp pieces of it are painted afresh when next in view
  function forget(x, y) {
    for (const c of [...sharp.keys()]) if (x >= c.tx - 1 && x < c.tx + c.tw + 1 && y >= c.ty - 1 && y < c.ty + c.th + 1) dropSharp(c);
    if (job && x >= job.chunk.tx - 1 && x < job.chunk.tx + job.chunk.tw + 1 && y >= job.chunk.ty - 1 && y < job.chunk.ty + job.chunk.th + 1) job = null;
  }

  return {
    step: stepSharp,
    forget,
    pieces: () => [...sharp].map(([chunk, entry]) => ({ tx: chunk.tx, ty: chunk.ty, canvas: entry.canvas })), // (for tests)
    frames: () => [...sharpFrames],
  };
}
