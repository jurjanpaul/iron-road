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
  const polyFor = path => { let poly = polyCache.get(path); if (!poly) polyCache.set(path, (poly = routePolyline(path, S))); return poly; };

  // Each kind of vehicle is drawn once into a small texture; trains are then cheap sprites.
  const vehicleTex = new Map();
  function vehicleTexture(key, draw) {
    let texture = vehicleTex.get(key);
    if (!texture) {
      const gfx = new Graphics(); draw(gfx);
      const bounds = gfx.getLocalBounds();
      const tex = app.renderer.generateTexture({ target: gfx, resolution: 5, antialias: true });
      texture = { tex, ax: -bounds.x / bounds.width, ay: -bounds.y / bounds.height };
      gfx.destroy();
      vehicleTex.set(key, texture);
    }
    return texture;
  }
  function vehicleSprite(key, draw) {
    const sprite = new Sprite();
    setVehicle(sprite, key, draw);
    sprite.scale.set(VS);
    return sprite;
  }
  function setVehicle(sprite, key, draw) {
    const texture = vehicleTexture(key, draw);
    sprite.texture = texture.tex; sprite.anchor.set(texture.ax, texture.ay);
  }

  function trainView(train) {
    let view = trainViews.get(train.id);
    const consist = `${train.loco?.id}:${train.wagons.map(wagon => wagon.type).join()}`; // a new engine may change the look
    if (view && view.consist === consist) return view;
    if (view) view.root.destroy({ children: true, context: true, texture: false });
    const root = new Container();
    const parts = [];
    const traction = train.loco?.traction ?? 'steam', id = train.loco?.id;
    // the engine (and its tender), each drawn from its own look
    parts.push({ sprite: vehicleSprite(`engine-${id}`, gfx => drawEngine(gfx, train.loco)), len: engineLength(train.loco) });
    if (tenderLength(train.loco)) parts.push({ sprite: vehicleSprite(`tender-${id}`, gfx => drawEngineTender(gfx, train.loco)), len: tenderLength(train.loco) });
    train.wagons.forEach(({ type }, k) => parts.push({ sprite: vehicleSprite(`${type}-0`, gfx => drawCar(gfx, type, false)), len: VEHICLE.car, type, k, loaded: false }));
    parts.slice().reverse().forEach(part => root.addChild(part.sprite));
    layers.trains.addChild(root);
    view = { root, parts, consist, steam: traction === 'steam', trail: view?.trail ?? null, legPath: view?.legPath ?? null, puff: 0 };
    trainViews.set(train.id, view);
    return view;
  }



  // any part of the train in view: points along it, from the engine back to the last wagon, a few squares' length
  // apart at most (in view is with a margin, so nothing is missed between them)
  function inView(poly, dist, parts) {
    const length = parts.reduce((sum, part) => sum + part.len + VEHICLE.gap, 0);
    for (let offset = 0; ; offset = Math.min(length, offset + 24)) {
      const point = pointAt(poly, dist - offset);
      if (onScreen(point.x, point.y)) return true;
      if (offset >= length) return false;
    }
  }

  // where on a trail, a little behind `dist` (up to two squares), it passes `point`: the distance along it, or null
  function offAt(trail, dist, point) {
    let best = null;
    for (let at = dist; at >= Math.max(0, dist - 2 * S); at -= 1) {
      const here = pointAt(trail, at), gap = Math.hypot(here.x - point[0], here.y - point[1]);
      if (gap < S * 0.6 && (!best || gap < best.gap)) best = { at, gap };
    }
    return best?.at ?? null;
  }

  function placeTrain(train, dtReal, speedMul, puffEvery) {
    const view = trainView(train);
    let dist;
    if (train.vanished) { // (put at a station, out of sight: it sets off from there afresh, as a new train)
      const station = standsAt(game, train);
      view.root.visible = false; view.trail = null; view.legPath = null; view.lastS = null;
      if (station) view.head = { x: (station.x + 0.5) * S, y: (station.y + 0.5) * S, a: 0 };
      return;
    }
    // (a path of one square: sent to where it is, it arrives at once; till then it is drawn standing there)
    const goesNowhere = train.path?.every(([x, y]) => x === train.path[0][0] && y === train.path[0][1]);
    if (train.state === 'moving' && train.path && !goesNowhere) {
      if (view.legPath !== train.path) {
        const leg = polyFor(train.path);
        const end = view.trail && view.trail.pts.at(-1);
        // on from where the last leg ended; or, a new way taken on its way (it starts at the square behind the train),
        // on from that point of the trail; else (a refitted train sent off from elsewhere) afresh from its new station
        const continuous = end && Math.hypot(end[0] - leg.pts[0][0], end[1] - leg.pts[0][1]) < 1;
        const turnedOff = !continuous && view.trail && view.lastS != null && train.seg === 0 && offAt(view.trail, view.lastS, leg.pts[0]);
        view.trail = extendTrail(continuous ? view.trail : turnedOff != null ? cutTrail(view.trail, turnedOff) : null, leg);
        view.legPath = train.path;
      }
      const total = train.lengths.reduce((a, b) => a + b, 0);
      let done = 0;
      for (let k = 0; k < train.seg; k++) done += train.lengths[k];
      done += train.segPos;
      dist = view.trail.legStart + (done / total) * (view.trail.length - view.trail.legStart);
      view.lastS = dist;
    } else if (view.trail) {
      dist = view.trail.length; // standing at the platform, wagons strung out behind
    } else {
      // bought but not yet departed: still inside the station (a new train: inside its engine shop)
      const station = standsAt(game, train);
      view.root.visible = false;
      view.head = { x: (station.x + 0.5) * S, y: (station.y + 0.5) * S, a: 0 };
      return;
    }
    const poly = view.trail;
    let cursor = dist;
    let head = null;
    const here = pointAt(poly, dist);
    view.root.visible = inView(poly, dist, view.parts);
    if (!view.root.visible) { view.head = { x: here.x, y: here.y, a: here.angle }; return; }
    for (const part of view.parts) {
      part.sprite.visible = cursor - part.len > poly.hiddenBefore - 4; // shown once pulled (all but) clear of the station
      const front = pointAt(poly, cursor), back = pointAt(poly, cursor - part.len);
      part.sprite.position.set((front.x + back.x) / 2, (front.y + back.y) / 2);
      part.sprite.rotation = Math.atan2(front.y - back.y, front.x - back.x);
      if (!head) head = { x: front.x, y: front.y, a: part.sprite.rotation };
      if (part.type) {
        const loaded = !!train.wagons[part.k]?.load;
        if (loaded !== part.loaded) { part.loaded = loaded; setVehicle(part.sprite, `${part.type}-${loaded ? 1 : 0}`, gfx => drawCar(gfx, part.type, loaded)); }
      }
      cursor -= part.len + VEHICLE.gap;
    }
    // smoke from the stack
    const stack = { x: head.x - Math.cos(head.a) * 4.5, y: head.y - Math.sin(head.a) * 4.5 };
    const moving = train.state === 'moving' && speedMul > 0;
    view.puff -= dtReal * (moving ? 1 : 0.15) * (speedMul > 0 ? 1 : 0);
    if (view.steam && view.puff <= 0) { view.puff = moving ? puffEvery : 0.6; emitSmoke(stack.x, stack.y, moving ? 1 : 0.6); }
    view.head = head;
  }


  // a frame: every train placed; a retired train's drawing goes with it
  function step(dtReal, speedMul) {
    const busy = Math.max(1, game.trains.length / 8);
    for (const train of game.trains) placeTrain(train, dtReal, speedMul, 0.07 * busy);
    if (trainViews.size > game.trains.length) for (const [id, view] of trainViews) if (!game.trains.some(train => train.id === id)) { view.root.destroy({ children: true, context: true, texture: false }); trainViews.delete(id); }
  }

  return { step, views: trainViews };
}
