// The trains on the map: each drawn as sprites (engine, tender, wagons empty or loaded) strung along the track it
// has run, puffing smoke when it is steam; a train is only placed in detail while it is in view.
import { Container, Graphics, Sprite } from 'pixi.js';
import { routePolyline, pointAt, extendTrail, cutTrail } from './geometry.js';
import { S } from './units.js';
import { VS, VEHICLE, drawEngine, drawEngineTender, engineLength, tenderLength, drawCar } from './vehicles.js';
import { standsAt } from '../trains.js';

export function createTrainSprites({ app, game, layers, onScreen, emitSmoke }) {
  const trainViews = new Map();
  const polyCache = new WeakMap();
  const polyFor = path => { let p = polyCache.get(path); if (!p) polyCache.set(path, (p = routePolyline(path, S))); return p; };

  // Each kind of vehicle is drawn once into a small texture; trains are then cheap sprites.
  const vehicleTex = new Map();
  function vehicleTexture(key, draw) {
    let t = vehicleTex.get(key);
    if (!t) {
      const g = new Graphics(); draw(g);
      const b = g.getLocalBounds();
      const tex = app.renderer.generateTexture({ target: g, resolution: 5, antialias: true });
      t = { tex, ax: -b.x / b.width, ay: -b.y / b.height };
      g.destroy();
      vehicleTex.set(key, t);
    }
    return t;
  }
  function vehicleSprite(key, draw) {
    const sp = new Sprite();
    setVehicle(sp, key, draw);
    sp.scale.set(VS);
    return sp;
  }
  function setVehicle(sp, key, draw) {
    const t = vehicleTexture(key, draw);
    sp.texture = t.tex; sp.anchor.set(t.ax, t.ay);
  }

  function trainView(train) {
    let v = trainViews.get(train.id);
    const consist = `${train.loco?.id}:${train.wagons.map(w => w.type).join()}`; // a new engine may change the look
    if (v && v.consist === consist) return v;
    if (v) v.root.destroy({ children: true, context: true, texture: false });
    const root = new Container();
    const parts = [];
    const traction = train.loco?.traction ?? 'steam', id = train.loco?.id;
    // the engine (and its tender), each drawn from its own look
    parts.push({ g: vehicleSprite(`engine-${id}`, g => drawEngine(g, train.loco)), len: engineLength(train.loco) });
    if (tenderLength(train.loco)) parts.push({ g: vehicleSprite(`tender-${id}`, g => drawEngineTender(g, train.loco)), len: tenderLength(train.loco) });
    train.wagons.forEach(({ type }, k) => parts.push({ g: vehicleSprite(`${type}-0`, g => drawCar(g, type, false)), len: VEHICLE.car, type, k, loaded: false }));
    parts.slice().reverse().forEach(p => root.addChild(p.g));
    layers.trains.addChild(root);
    v = { root, parts, consist, steam: traction === 'steam', trail: v?.trail ?? null, legPath: v?.legPath ?? null, puff: 0 };
    trainViews.set(train.id, v);
    return v;
  }



  // any part of the train in view: points along it, from the engine back to the last wagon, a few squares' length
  // apart at most (in view is with a margin, so nothing is missed between them)
  function inView(poly, s, parts) {
    const length = parts.reduce((n, p) => n + p.len + VEHICLE.gap, 0);
    for (let d = 0; ; d = Math.min(length, d + 24)) {
      const pt = pointAt(poly, s - d);
      if (onScreen(pt.x, pt.y)) return true;
      if (d >= length) return false;
    }
  }

  // where on a trail, a little behind `s` (up to two squares), it passes `p`: the distance along it, or null
  function offAt(trail, s, p) {
    let best = null;
    for (let at = s; at >= Math.max(0, s - 2 * S); at -= 1) {
      const q = pointAt(trail, at), d = Math.hypot(q.x - p[0], q.y - p[1]);
      if (d < S * 0.6 && (!best || d < best.d)) best = { at, d };
    }
    return best?.at ?? null;
  }

  function placeTrain(train, dtReal, speedMul, puffEvery) {
    const v = trainView(train);
    let s;
    if (train.vanished) { // (put at a station, out of sight: it sets off from there afresh, as a new train)
      const st = standsAt(game, train);
      v.root.visible = false; v.trail = null; v.legPath = null; v.lastS = null;
      if (st) v.head = { x: (st.x + 0.5) * S, y: (st.y + 0.5) * S, a: 0 };
      return;
    }
    // (a path of one square: sent to where it is, it arrives at once; till then it is drawn standing there)
    const goesNowhere = train.path?.every(([x, y]) => x === train.path[0][0] && y === train.path[0][1]);
    if (train.state === 'moving' && train.path && !goesNowhere) {
      if (v.legPath !== train.path) {
        const leg = polyFor(train.path);
        const end = v.trail && v.trail.pts.at(-1);
        // on from where the last leg ended; or, a new way taken on its way (it starts at the square behind the train),
        // on from that point of the trail; else (a refitted train sent off from elsewhere) afresh from its new station
        const continuous = end && Math.hypot(end[0] - leg.pts[0][0], end[1] - leg.pts[0][1]) < 1;
        const turnedOff = !continuous && v.trail && v.lastS != null && train.seg === 0 && offAt(v.trail, v.lastS, leg.pts[0]);
        v.trail = extendTrail(continuous ? v.trail : turnedOff != null ? cutTrail(v.trail, turnedOff) : null, leg);
        v.legPath = train.path;
      }
      const total = train.lengths.reduce((a, b) => a + b, 0);
      let done = 0;
      for (let k = 0; k < train.seg; k++) done += train.lengths[k];
      done += train.segPos;
      s = v.trail.legStart + (done / total) * (v.trail.length - v.trail.legStart);
      v.lastS = s;
    } else if (v.trail) {
      s = v.trail.length; // standing at the platform, wagons strung out behind
    } else {
      // bought but not yet departed: still inside the station (a new train: inside its engine shop)
      const st = standsAt(game, train);
      v.root.visible = false;
      v.head = { x: (st.x + 0.5) * S, y: (st.y + 0.5) * S, a: 0 };
      return;
    }
    const poly = v.trail;
    let cursor = s;
    let head = null;
    const here = pointAt(poly, s);
    v.root.visible = inView(poly, s, v.parts);
    if (!v.root.visible) { v.head = { x: here.x, y: here.y, a: here.angle }; return; }
    for (const p of v.parts) {
      p.g.visible = cursor - p.len > poly.hiddenBefore - 4; // shown once pulled (all but) clear of the station
      const front = pointAt(poly, cursor), back = pointAt(poly, cursor - p.len);
      p.g.position.set((front.x + back.x) / 2, (front.y + back.y) / 2);
      p.g.rotation = Math.atan2(front.y - back.y, front.x - back.x);
      if (!head) head = { x: front.x, y: front.y, a: p.g.rotation };
      if (p.type) {
        const loaded = !!train.wagons[p.k]?.load;
        if (loaded !== p.loaded) { p.loaded = loaded; setVehicle(p.g, `${p.type}-${loaded ? 1 : 0}`, g => drawCar(g, p.type, loaded)); }
      }
      cursor -= p.len + VEHICLE.gap;
    }
    // smoke from the stack
    const stack = { x: head.x - Math.cos(head.a) * 4.5, y: head.y - Math.sin(head.a) * 4.5 };
    const moving = train.state === 'moving' && speedMul > 0;
    v.puff -= dtReal * (moving ? 1 : 0.15) * (speedMul > 0 ? 1 : 0);
    if (v.steam && v.puff <= 0) { v.puff = moving ? puffEvery : 0.6; emitSmoke(stack.x, stack.y, moving ? 1 : 0.6); }
    v.head = head;
  }


  // a frame: every train placed; a retired train's drawing goes with it
  function step(dtReal, speedMul) {
    const busy = Math.max(1, game.trains.length / 8);
    for (const t of game.trains) placeTrain(t, dtReal, speedMul, 0.07 * busy);
    if (trainViews.size > game.trains.length) for (const [id, v] of trainViews) if (!game.trains.some(t => t.id === id)) { v.root.destroy({ children: true, context: true, texture: false }); trainViews.delete(id); }
  }

  return { step, views: trainViews };
}
