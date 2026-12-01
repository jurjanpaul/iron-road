// What the game holds of the graphics card's memory (buffers and textures, in live bytes) and its drawing canvases,
// counted as they are asked for: the redraw test watches it, so that redrawing the map never leaks memory.
export const held = { buf: 0, tex: 0, canvases: new Set() };
let installed = false;
// Counts the graphics card's buffers and textures (live bytes) and the drawing canvases; before PixiJS starts.
export function countMemory() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const live = new Map(), bound = new WeakMap();
  const state = gl => { let s = bound.get(gl); if (!s) bound.set(gl, (s = { b: new Map(), t: new Map(), unit: 0 })); return s; };
  const size = (obj, kind, bytes) => { if (!obj) return; held[kind] += bytes - (live.get(obj)?.bytes ?? 0); live.set(obj, { kind, bytes }); };
  for (const Ctx of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!Ctx) continue;
    const P = Ctx.prototype;
    const wrap = (name, f) => { const o = P[name]; if (o) P[name] = function (...a) { try { f.call(this, a); } catch {} return o.apply(this, a); }; };
    wrap('bindBuffer', function ([t, b]) { state(this).b.set(t, b); });
    wrap('activeTexture', function ([u]) { state(this).unit = u; });
    wrap('bindTexture', function ([t, x]) { state(this).t.set(`${state(this).unit}/${t}`, x); });
    wrap('bufferData', function ([t, d]) { size(state(this).b.get(t), 'buf', typeof d === 'number' ? d : d?.byteLength ?? 0); });
    wrap('texImage2D', function (a) {
      if (a[1] !== 0) return; // (only the full-size level; smaller levels add a third)
      const raw = a.length >= 9, w = raw ? a[3] : a[5]?.width ?? 0, h = raw ? a[4] : a[5]?.height ?? 0;
      size(state(this).t.get(`${state(this).unit}/${a[0]}`), 'tex', w * h * 4);
    });
    wrap('texStorage2D', function ([t, , , w, h]) { size(state(this).t.get(`${state(this).unit}/${t}`), 'tex', w * h * 4); });
    for (const [name, kind] of [['deleteBuffer', 'buf'], ['deleteTexture', 'tex']])
      wrap(name, function ([o]) { const l = live.get(o); if (l) { held[kind] -= l.bytes; live.delete(o); } });
  }
  // (each canvas once: labels and the minimap ask for their drawing context again and again)
  const getContext = HTMLCanvasElement.prototype.getContext, seen = new WeakSet();
  HTMLCanvasElement.prototype.getContext = function (...a) { if (!seen.has(this)) { seen.add(this); held.canvases.add(new WeakRef(this)); } return getContext.apply(this, a); };
}
