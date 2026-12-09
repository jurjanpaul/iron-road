// The map tools in hand: laying track (railhead, surveyed route and its cost, numpad segments), building stations
// (with the area they would serve), removing track; and Survey, which brings what is tapped into focus.
import { routeVia, routeStart, hasTrack, TERRAIN_COST, BRIDGE_COST } from '../track.js';
import { catchment } from '../economy.js';
import { placeStation, layTrack, layStep, tearUp, STATION_TYPES, stationProblem, trackCost, openStations, townOffer } from '../game.js';
import { T, YOU } from '../world.js';
import { pickAt } from '../pick.js';
import { S } from '../render/scene.js';
import { money, currency, chips, fmtRate } from './common.js';
import { tileIndex, tileIndexOf } from '../grid.js';

const NUMPAD = { Numpad8: 0, Numpad9: 1, Numpad6: 2, Numpad3: 3, Numpad2: 4, Numpad1: 5, Numpad4: 6, Numpad7: 7 };
const thousands = n => `${currency()}${n / 1000}k`;

export function createMapTools({ game, scene, st, toast, select, setTool, openStation, openFocus, showOffer }) {
  let lastInspect = null; // (Survey: the last click, for a double click)
  const sameTile = (a, b) => a && b && a.x === b.x && a.y === b.y;

  function previewTrack(t) {
    if (!st.railhead || !t || sameTile(t, st.railhead)) { scene.setPreview(null); st.preview = null; return; }
    // your own track is followed where it helps; new track forks off it smoothly; on through any squares tapped
    // on the way (st.via: waypoints, by touch); after a cut, the route up to there as it was (st.fixed), the first
    // st.fixed.via waypoints on it
    const fixed = st.fixed && sameTile(st.railhead, { x: st.fixed.route.tiles[0][0], y: st.fixed.route.tiles[0][1] }) ? st.fixed : null;
    const [fx, fy] = fixed?.route.tiles.at(-1) ?? [];
    const path = fixed
      ? routeVia(game.world, { x: fx, y: fy }, (st.via ?? []).slice(fixed.via).filter((v, k) => k || !sameTile(v, { x: fx, y: fy })), t, YOU, { reuse: true, prefix: fixed.route })
      : routeVia(game.world, st.railhead, st.via ?? [], t, YOU, { reuse: true });
    const w = game.world;
    st.preview = path ? {
      path, target: t, via: st.via ?? [], cost: trackCost(game, path), affordable: trackCost(game, path) <= game.cash,
      fresh: path.dirs.map((d, i) => { const [x, y] = path.tiles[i]; return !(w.track[tileIndex(w, x, y)] & (1 << d)); }),
    } : null;
    scene.setPreview(st.preview);
  }

  // where a tap on the route shown cuts it: the number of waypoints before that square, or -1 if it is not on it
  function cutAt(preview, t) {
    const { tiles } = preview.path, i = tiles.findIndex(([x, y]) => x === t.x && y === t.y);
    if (i < 0) return -1;
    let n = 0, from = 0;
    for (const v of preview.via) {
      const j = tiles.findIndex(([x, y], k) => k >= from && x === v.x && y === v.y);
      if (j < 0 || j >= i) break;
      n++; from = j;
    }
    return n;
  }

  // whether you have a station yet (rivals' do not count: your first can go anywhere)
  const haveStation = () => openStations(game).some(s => s.owner === YOU);

  function stationCheck(t) {
    const why = stationProblem(game, t.x, t.y);
    if (why) return why;
    const spec = STATION_TYPES[st.tool] ?? STATION_TYPES.depot;
    if (spec.cost > game.cash) return `Not enough cash: a ${spec.name} costs ${money(spec.cost)}, you have ${money(game.cash)}`;
    return null;
  }

  function hover(t) {
    if (sameTile(t, st.lastTile)) return;
    st.lastTile = t;
    scene.setHover(t);
    if (st.tool === 'track') previewTrack(t);
    if (STATION_TYPES[st.tool] && t) scene.setCatchment({ ...t, r: STATION_TYPES[st.tool].radius, ok: !stationCheck(t) });
    st.dirty = true;
  }

  // a click (or tap) on the map: what the tool in hand does there
  function click(t, pointerType) {
    st.following = null; // a tap on the map stops following (a tap on the train itself follows it again)
    const touch = pointerType !== 'mouse';
    // by touch, the white outline follows every tap, whatever the tool (a mouse's follows the pointer)
    const outlined = st.cursor;
    if (touch) { st.cursor = t; scene.setHover(t); st.lastTile = t; }
    // (by touch, a first tap on a square only shows what a second would do)
    const tap = { touch, outlined, confirmFirst: touch && !sameTile(st.pending, t), again: () => click(t, pointerType) };
    if (st.tool === 'inspect') return inspectClick(t);
    if (st.tool === 'track') return trackClick(t, tap);
    if (STATION_TYPES[st.tool]) return stationClick(t, tap);
    if (st.tool === 'remove') return removeClick(t, tap);
  }

  // Survey: what is there, in focus; a double click (or tap) on the same square, its view in a dialog too, as from the
  // focus tab
  function inspectClick(t) {
    const now = performance.now(), twice = lastInspect && sameTile(lastInspect.t, t) && now - lastInspect.at < 500; // (500 ms: the usual double-click time)
    lastInspect = twice ? null : { t, at: now };
    inspect(t);
    if (twice && st.selected) openFocus(st.selected);
  }

  // Lay Track: a railhead first, then a route from it, surveyed, steered (by touch) and built
  function trackClick(t, { touch, outlined, confirmFirst, again }) {
    if (!st.railhead) {
      if (hasTrack(game.world, t.x, t.y)) { setRailhead(t); st.dirty = true; return; }
      // by touch, a first tap off your track starts from the square outlined before, if that is on your track
      if (touch && outlined && hasTrack(game.world, outlined.x, outlined.y)) { setRailhead(outlined); st.dirty = true; return again(); }
      return toast(haveStation() ? 'Start from one of your stations or your existing line' : 'Build your first station in a town, then lay track from it', 'warn');
    }
    if (sameTile(t, st.railhead)) { st.via = []; st.fixed = null; st.pending = null; previewTrack(null); return; }
    // by touch, a tap on another square steers the route through the one tapped before (a waypoint); a tap on any
    // square of the route shown cuts it back to there (the waypoints after it and the last square dropped: it is the
    // last square now, to steer on from or build to); a tap on the last square again builds
    if (touch && st.pending && !sameTile(t, st.pending)) {
      const at = st.preview ? cutAt(st.preview, t) : -1;
      if (at >= 0) {
        const i = st.preview.path.tiles.findIndex(([x, y]) => x === t.x && y === t.y);
        st.fixed = { route: routeStart(game.world, st.preview.path, i), via: at };
        st.via = st.via.slice(0, at); st.pending = t; previewTrack(t); scene.setHover(t); st.lastTile = t;
        return toast('Cut back to this square: tap it again to build, or tap on to steer');
      }
      const via = [...(st.via ?? []), st.pending], before = st.via;
      st.via = via; previewTrack(t);
      if (!st.preview) { st.via = before; previewTrack(st.pending); return toast('No buildable route that way — trains need gentle curves', 'warn'); }
    }
    previewTrack(t);
    if (!st.preview) return toast('No buildable route there — remember trains need gentle curves to join a line', 'warn');
    if (!st.preview.affordable) return toast(`Not enough cash: this track costs ${money(st.preview.cost)}, you have ${money(game.cash)}`, 'warn');
    if (!st.preview.path.cost) { // all along existing track: just carry on from there
      setRailhead(t); forgetRoute(); st.dirty = true;
      return toast('Already connected: carry on from here');
    }
    if (confirmFirst) {
      st.pending = t; scene.setHover(t);
      return toast(`Tap again to build for ${money(trackCost(game, st.preview.path))}, or tap more squares to steer the route`);
    }
    const cost = trackCost(game, st.preview.path), r = layTrack(game, st.preview.path);
    if (!r.ok) return toast(r.error, 'warn');
    setRailhead(r.railhead); forgetRoute(); scene.redrawTrack();
    toast(r.rateWar ? `Track laid into a competitor’s station — a rate war begins` : `Track laid — ${money(cost)}`);
    st.dirty = true;
  }

  // Station: a new station on the square (your own: its view, to upgrade it or add improvements)
  function stationClick(t, { confirmFirst }) {
    const here = game.world.stationAt[tileIndexOf(game.world, t)];
    if (here >= 0 && game.stations[here].owner === YOU) { st.pending = null; scene.setCatchment(null); return openStation(here); }
    scene.setCatchment({ ...t, r: STATION_TYPES[st.tool].radius, ok: !stationCheck(t) });
    const why = stationCheck(t);
    if (why) { st.lastTile = t; st.pending = null; st.dirty = true; return toast(why, 'warn'); }
    if (confirmFirst) { st.pending = t; st.lastTile = t; st.dirty = true; return toast(`Tap again to build a ${STATION_TYPES[st.tool].name} for ${money(STATION_TYPES[st.tool].cost)}`); }
    const first = !haveStation();
    const r = placeStation(game, t.x, t.y);
    if (!r.ok) return toast(r.error, 'warn');
    scene.redrawStations(); scene.setCatchment(null);
    toast(`${r.station.name} depot opened`);
    select({ kind: 'station', id: r.station.id });
    // the first station: on to laying track from it; any later one: back to Survey, with the station in focus
    if (first) { setTool('track'); setRailhead(t); toast('Now lay track from your new station to the next town'); }
    else setTool('inspect');
    st.pending = null;
    // a town newly on your railway: its council may offer to buy new shares
    const offer = townOffer(game, r.station, window.__townOfferRoll ?? null); // (tests may decide the chance)
    if (offer) showOffer(offer);
  }

  // Remove Track: the track on the square torn up (by touch, on a second tap)
  function removeClick(t, { confirmFirst }) {
    if (confirmFirst && hasTrack(game.world, t.x, t.y)) { st.pending = t; scene.setHover(t); return toast('Tap again to tear up this track'); }
    const r = tearUp(game, t.x, t.y);
    if (!r.ok) return toast(r.error, 'warn');
    scene.redrawTrack(); st.pending = null;
  }


  const trainAt = (x, y) => game.trains.find(tr => { const h = scene.trainHead(tr.id); return h && Math.floor(h.x / S) === x && Math.floor(h.y / S) === y; })?.id ?? null;
  function inspect(t) {
    const pick = pickAt(game, t.x, t.y, trainAt);
    if (pick.kind === 'industry') { const ind = game.world.industries[pick.id]; return select({ kind: 'tile', x: ind.x, y: ind.y }); }
    select(pick);
  }

  // the cash changed: the route surveyed and a new station's site shown as affordable or not
  function cashChanged() {
    if (st.preview && st.preview.affordable !== st.preview.cost <= game.cash) {
      st.preview = { ...st.preview, affordable: st.preview.cost <= game.cash };
      scene.setPreview(st.preview);
    }
    const c = scene.catchment();
    if (STATION_TYPES[st.tool] && c && c.ok !== !stationCheck(c)) scene.setCatchment({ ...c, ok: !stationCheck(c) });
  }

  // where track goes on from (null: nowhere yet), on the map too
  function setRailhead(t) { st.railhead = t; scene.setRailhead(t); }
  // no route being steered or shown any more
  function forgetRoute() { st.pending = null; st.via = []; st.fixed = null; st.preview = null; scene.setPreview(null); }
  // a tool taken up: no route being steered or station site shown; and, unless kept (Lay Track taken up again keeps
  // where its track went on from), no railhead either
  function reset({ keepRailhead = false } = {}) {
    st.pending = null; st.via = [];
    if (!keepRailhead) { setRailhead(null); st.fixed = null; st.preview = null; }
    scene.setPreview(null); scene.setCatchment(null);
  }
  function cancel() { reset(); st.dirty = true; }

  // the classic way: numpad 1–9 lays one segment from the railhead; true if the key was one of those
  function numpadKey(code) {
    if (!(code in NUMPAD) || st.tool !== 'track' || !st.railhead) return false;
    const r = layStep(game, st.railhead, NUMPAD[code]);
    if (!r.ok) { toast(r.error, 'warn'); return true; }
    setRailhead(r.railhead); scene.redrawTrack(); previewTrack(null);
    return true;
  }

  function toolHTML() {
    const t = st.tool;
    if (t === 'track') {
      const lines = st.railhead
        ? `<p>Railhead set — <b>click or tap anywhere</b> to survey a route and build it. The surveyor keeps routes short and
             straight, follows your own line where it helps and forks off it smoothly. For a loop or a line of your own
             choosing, lay it in short pieces; on a touch screen, tap squares on the way to steer the route through them,
             then tap the last one again to build it all.</p>
           ${st.preview ? `<p class="big">${st.preview.path.cost ? money(trackCost(game, st.preview.path)) : 'Already connected'}</p>` : ''}
           <p class="muted">Numpad 1–9 lays one segment at a time, the classic way. Esc or right-click lifts the railhead.</p>
           <button class="btn ghost" data-cancel>Lift railhead</button>`
        : '<p>Click one of your stations or any of your track to set the <b>railhead</b>.</p>';
      const prices = `Farmland ${thousands(TERRAIN_COST[T.CLEAR])} · woods ${thousands(TERRAIN_COST[T.WOODS])} · hills ${thousands(TERRAIN_COST[T.HILLS])}`
        + ` · mountains ${thousands(TERRAIN_COST[T.MOUNTAINS])} per mile; bridges ${thousands(BRIDGE_COST)}.`;
      return `${lines}<p class="muted">${prices} Trains turn at most 45° per mile, so a right angle takes two
        curves; branches must face the way trains will run.</p>`;
    }
    if (STATION_TYPES[t]) {
      const spec = STATION_TYPES[t];
      let info = '';
      const tile = st.pending ?? st.lastTile;
      if (tile) {
        const c = catchment(game.world, tile.x, tile.y, spec.radius);
        const err = stationCheck(tile);
        const sup = Object.fromEntries(Object.entries(c.supply).map(([k, v]) => [k, fmtRate(v)]));
        info = `${err ? `<p class="warn">${err}</p>` : ''}
          <h4>Would supply / month</h4><div class="chips">${chips(sup)}</div>
          <h4>Would accept</h4><div class="chips">${chips(Object.fromEntries([...c.demand].map(k => [k, null])))}</div>`;
      }
      const side = spec.radius * 2 + 1;
      return `<p>Every station opens as a <b>Depot</b> collecting from a ${side}×${side}
        area; upgrade it to a Station or Terminal later to reach further.
        ${haveStation() ? 'Must be built on your track.' : 'Your first one can go anywhere — pick a busy town.'}</p>${info}`;
    }
    if (t === 'remove') return '<p>Click a piece of track to tear it up. There is no salvage value.</p>';
    return `<p>Click a town, industry, station or train for details. Drag to pan, scroll or pinch to zoom.</p>
      <p class="muted">Start with a station in a town, lay track to the next town, build a second station there and buy a train.</p>`;
  }

  return { hover, click, cancel, reset, numpadKey, toolHTML, cashChanged };
}
