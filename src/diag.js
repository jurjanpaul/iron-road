// The crash log. The game sometimes stops on a phone (the browser kills the page and reloads it) and nothing in a
// desktop browser shows why, so a game keeps a small log in the browser's storage: every 15 seconds what is on the
// map and what memory the game holds (what it gave the graphics card, its drawing canvases, the script heap where the
// browser tells), plus errors, a lost graphics context and saves. A page closed normally marks its log clean; a page
// that was killed doesn't, so the next start knows the last game ended unexpectedly and can show its log.
const KEY = 'ironhorse:diag', LAST = 'ironhorse:diag-crash';
const EVERY = 15, KEEP = 40, KEEP_EVENTS = 30; // seconds; entries (10 minutes); events
const store = (() => { try { const s = window.localStorage; s.getItem(KEY); return s; } catch { return null; } })();

// ---------- what the game holds: counted as it is asked for ----------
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
// the drawing canvases still alive: how many, and their pixels' memory
function canvasMemory() {
  let n = 0, bytes = 0;
  for (const r of held.canvases) {
    const c = r.deref();
    if (!c) { held.canvases.delete(r); continue; }
    if (c.width && c.height) { n++; bytes += c.width * c.height * 4; }
  }
  return { n, bytes };
}

// ---------- the log of this page ----------
let log = null, timer = null, frames = { n: 0, worst: 0, sum: 0 };
const MB = b => Math.round(b / 104857.6) / 10;
const write = () => { if (!store || !log) return; try { store.setItem(KEY, JSON.stringify(log)); } catch {} };
export function logEvent(kind, detail = '') {
  if (!log) return;
  log.events.push({ t: new Date().toISOString(), kind, detail: String(detail).slice(0, 300) });
  if (log.events.length > KEEP_EVENTS) log.events.shift();
  write();
}
// (the frame loop tells how long each frame took)
export function frameTaken(ms) { frames.n++; frames.sum += ms; frames.worst = Math.max(frames.worst, ms); }

// A game began (or was loaded): log it every 15 seconds. `what()`: the game's numbers at this moment.
export function startLog(what) {
  if (!store) return;
  if (!log) {
    log = {
      started: new Date().toISOString(), clean: false, entries: [], events: [],
      device: { ua: navigator.userAgent, screen: `${screen.width}×${screen.height} @${devicePixelRatio}`, memory: navigator.deviceMemory ?? null, cores: navigator.hardwareConcurrency ?? null },
    };
    window.addEventListener('error', e => logEvent('error', `${e.message} (${e.filename?.split('/').pop()}:${e.lineno})`));
    window.addEventListener('unhandledrejection', e => logEvent('error', `unhandled: ${e.reason?.message ?? e.reason}`));
    window.addEventListener('pagehide', () => { log.clean = true; sample(); }); // a page closed or reloaded normally
    window.addEventListener('pageshow', () => { if (log.clean) { log.clean = false; write(); } }); // (back from the cache)
    document.addEventListener('visibilitychange', () => logEvent('visibility', document.visibilityState));
  }
  log.what = what;
  clearInterval(timer);
  timer = setInterval(sample, EVERY * 1000);
  sample();
}
function sample() {
  if (!log) return;
  const c = canvasMemory(), heap = performance.memory?.usedJSHeapSize;
  let game = {};
  try { game = log.what?.() ?? {}; } catch (e) { game = { error: e.message }; }
  log.entries.push({
    t: new Date().toISOString(), up: Math.round(performance.now() / 1000), ...game,
    gpuMB: { buffers: MB(held.buf), textures: MB(held.tex) }, canvases: { n: c.n, MB: MB(c.bytes) },
    heapMB: heap ? MB(heap) : null, frameMs: frames.n ? { avg: Math.round(frames.sum / frames.n), worst: Math.round(frames.worst) } : null,
  });
  frames = { n: 0, worst: 0, sum: 0 };
  if (log.entries.length > KEEP) log.entries.shift();
  write();
}

// ---------- after a crash ----------
// At start: did the last page's game end without the page being closed? Then its log is kept (until dismissed).
export function previousCrash() {
  if (!store) return null;
  try {
    const prev = JSON.parse(store.getItem(KEY) ?? 'null');
    if (prev && !prev.clean && prev.entries?.length) { store.setItem(LAST, JSON.stringify(prev)); store.removeItem(KEY); }
    else if (prev) store.removeItem(KEY);
  } catch {}
}
export function lastCrash() { try { return JSON.parse(store?.getItem(LAST) ?? 'null'); } catch { return null; } }
export function dismissCrash() { try { store?.removeItem(LAST); } catch {} }

// The log as text, to read or to send: the device, the events, then the entries, latest last.
export function crashText(l) {
  const row = e => {
    const g = Object.entries(e).filter(([k]) => !['t', 'up', 'gpuMB', 'canvases', 'heapMB', 'frameMs'].includes(k)).map(([k, v]) => `${k} ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ');
    return `${e.t.slice(11, 19)} (+${e.up}s) GPU buffers ${e.gpuMB.buffers} MB, textures ${e.gpuMB.textures} MB; canvases ${e.canvases.n} (${e.canvases.MB} MB)` +
      `${e.heapMB != null ? `; heap ${e.heapMB} MB` : ''}${e.frameMs ? `; frames ${e.frameMs.avg} ms (worst ${e.frameMs.worst})` : ''} | ${g}`;
  };
  return [`Magnate of the Iron Road crash log: a game started ${l.started}, last noted ${l.entries.at(-1)?.t ?? '?'}`,
    `Device: ${l.device.ua}; screen ${l.device.screen}; memory ${l.device.memory ?? '?'} GB; cores ${l.device.cores ?? '?'}`,
    '', 'Events:', ...(l.events.length ? l.events.map(e => `${e.t.slice(11, 19)} ${e.kind}: ${e.detail}`) : ['(none)']),
    '', 'Every 15 seconds:', ...l.entries.map(row)].join('\n');
}
