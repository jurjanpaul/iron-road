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
const thousands = amount => `${currency()}${amount / 1000}k`;

export function createMapTools({ game, scene, st: uiState, toast, select, setTool, openStation, openFocus, showOffer }) {
  let lastInspect = null; // (Survey: the last click, for a double click)
  const sameTile = (a, b) => a && b && a.x === b.x && a.y === b.y;

  function previewTrack(tile) {
    if (!uiState.railhead || !tile || sameTile(tile, uiState.railhead)) { scene.setPreview(null); uiState.preview = null; return; }
    // your own track is followed where it helps; new track forks off it smoothly; on through any squares tapped
    // on the way (uiState.via: waypoints, by touch); after a cut, the route up to there as it was (uiState.fixed), the first
    // uiState.fixed.via waypoints on it
    const fixed = uiState.fixed && sameTile(uiState.railhead, { x: uiState.fixed.route.tiles[0][0], y: uiState.fixed.route.tiles[0][1] }) ? uiState.fixed : null;
    const [fx, fy] = fixed?.route.tiles.at(-1) ?? [];
    const path = fixed
      ? routeVia(game.world, { x: fx, y: fy }, (uiState.via ?? []).slice(fixed.via).filter((waypoint, k) => k || !sameTile(waypoint, { x: fx, y: fy })), tile, YOU, { reuse: true, prefix: fixed.route })
      : routeVia(game.world, uiState.railhead, uiState.via ?? [], tile, YOU, { reuse: true });
    const world = game.world;
    uiState.preview = path ? {
      path, target: tile, via: uiState.via ?? [], cost: trackCost(game, path), affordable: trackCost(game, path) <= game.cash,
      fresh: path.dirs.map((d, i) => { const [x, y] = path.tiles[i]; return !(world.track[tileIndex(world, x, y)] & (1 << d)); }),
    } : null;
    scene.setPreview(uiState.preview);
  }

  // where a tap on the route shown cuts it: the number of waypoints before that square, or -1 if it is not on it
  function cutAt(preview, tile) {
    const { tiles } = preview.path, i = tiles.findIndex(([x, y]) => x === tile.x && y === tile.y);
    if (i < 0) return -1;
    let count = 0, from = 0;
    for (const waypoint of preview.via) {
      const j = tiles.findIndex(([x, y], k) => k >= from && x === waypoint.x && y === waypoint.y);
      if (j < 0 || j >= i) break;
      count++; from = j;
    }
    return count;
  }

  // whether you have a station yet (rivals' do not count: your first can go anywhere)
  const haveStation = () => openStations(game).some(station => station.owner === YOU);

  function stationCheck(tile) {
    const why = stationProblem(game, tile.x, tile.y);
    if (why) return why;
    const spec = STATION_TYPES[uiState.tool] ?? STATION_TYPES.depot;
    if (spec.cost > game.cash) return `Not enough cash: a ${spec.name} costs ${money(spec.cost)}, you have ${money(game.cash)}`;
    return null;
  }

  function hover(tile) {
    if (sameTile(tile, uiState.lastTile)) return;
    uiState.lastTile = tile;
    scene.setHover(tile);
    if (uiState.tool === 'track') previewTrack(tile);
    if (STATION_TYPES[uiState.tool] && tile) scene.setCatchment({ ...tile, r: STATION_TYPES[uiState.tool].radius, ok: !stationCheck(tile) });
    uiState.dirty = true;
  }

  // a click (or tap) on the map: what the tool in hand does there
  function click(tile, pointerType) {
    uiState.following = null; // a tap on the map stops following (a tap on the train itself follows it again)
    const touch = pointerType !== 'mouse';
    // by touch, the white outline follows every tap, whatever the tool (a mouse's follows the pointer)
    const outlined = uiState.cursor;
    if (touch) { uiState.cursor = tile; scene.setHover(tile); uiState.lastTile = tile; }
    // (by touch, a first tap on a square only shows what a second would do)
    const tap = { touch, outlined, confirmFirst: touch && !sameTile(uiState.pending, tile), again: () => click(tile, pointerType) };
    if (uiState.tool === 'inspect') return inspectClick(tile);
    if (uiState.tool === 'track') return trackClick(tile, tap);
    if (STATION_TYPES[uiState.tool]) return stationClick(tile, tap);
    if (uiState.tool === 'remove') return removeClick(tile, tap);
  }

  // Survey: what is there, in focus; a double click (or tap) on the same square, its view in a dialog too, as from the
  // focus tab
  function inspectClick(tile) {
    const now = performance.now(), twice = lastInspect && sameTile(lastInspect.tile, tile) && now - lastInspect.at < 500; // (500 ms: the usual double-click time)
    lastInspect = twice ? null : { tile, at: now };
    inspect(tile);
    if (twice && uiState.selected) openFocus(uiState.selected);
  }

  // Lay Track: a railhead first, then a route from it, surveyed, steered (by touch) and built
  function trackClick(tile, { touch, outlined, confirmFirst, again }) {
    if (!uiState.railhead) {
      if (hasTrack(game.world, tile.x, tile.y)) { setRailhead(tile); uiState.dirty = true; return; }
      // by touch, a first tap off your track starts from the square outlined before, if that is on your track
      if (touch && outlined && hasTrack(game.world, outlined.x, outlined.y)) { setRailhead(outlined); uiState.dirty = true; return again(); }
      return toast(haveStation() ? 'Start from one of your stations or your existing line' : 'Build your first station in a town, then lay track from it', 'warn');
    }
    if (sameTile(tile, uiState.railhead)) { uiState.via = []; uiState.fixed = null; uiState.pending = null; previewTrack(null); return; }
    // by touch, a tap on another square steers the route through the one tapped before (a waypoint); a tap on any
    // square of the route shown cuts it back to there (the waypoints after it and the last square dropped: it is the
    // last square now, to steer on from or build to); a tap on the last square again builds
    if (touch && uiState.pending && !sameTile(tile, uiState.pending)) {
      const at = uiState.preview ? cutAt(uiState.preview, tile) : -1;
      if (at >= 0) {
        const i = uiState.preview.path.tiles.findIndex(([x, y]) => x === tile.x && y === tile.y);
        uiState.fixed = { route: routeStart(game.world, uiState.preview.path, i), via: at };
        uiState.via = uiState.via.slice(0, at); uiState.pending = tile; previewTrack(tile); scene.setHover(tile); uiState.lastTile = tile;
        return toast('Cut back to this square: tap it again to build, or tap on to steer');
      }
      const via = [...(uiState.via ?? []), uiState.pending], before = uiState.via;
      uiState.via = via; previewTrack(tile);
      if (!uiState.preview) { uiState.via = before; previewTrack(uiState.pending); return toast('No buildable route that way — trains need gentle curves', 'warn'); }
    }
    previewTrack(tile);
    if (!uiState.preview) return toast('No buildable route there — remember trains need gentle curves to join a line', 'warn');
    if (!uiState.preview.affordable) return toast(`Not enough cash: this track costs ${money(uiState.preview.cost)}, you have ${money(game.cash)}`, 'warn');
    if (!uiState.preview.path.cost) { // all along existing track: just carry on from there
      setRailhead(tile); forgetRoute(); uiState.dirty = true;
      return toast('Already connected: carry on from here');
    }
    if (confirmFirst) {
      uiState.pending = tile; scene.setHover(tile);
      return toast(`Tap again to build for ${money(trackCost(game, uiState.preview.path))}, or tap more squares to steer the route`);
    }
    const cost = trackCost(game, uiState.preview.path), result = layTrack(game, uiState.preview.path);
    if (!result.ok) return toast(result.error, 'warn');
    setRailhead(result.railhead); forgetRoute(); scene.redrawTrack();
    toast(result.rateWar ? `Track laid into a competitor’s station — a rate war begins` : `Track laid — ${money(cost)}`);
    uiState.dirty = true;
  }

  // Station: a new station on the square (your own: its view, to upgrade it or add improvements)
  function stationClick(tile, { confirmFirst }) {
    const here = game.world.stationAt[tileIndexOf(game.world, tile)];
    if (here >= 0 && game.stations[here].owner === YOU) { uiState.pending = null; scene.setCatchment(null); return openStation(here); }
    scene.setCatchment({ ...tile, r: STATION_TYPES[uiState.tool].radius, ok: !stationCheck(tile) });
    const why = stationCheck(tile);
    if (why) { uiState.lastTile = tile; uiState.pending = null; uiState.dirty = true; return toast(why, 'warn'); }
    if (confirmFirst) { uiState.pending = tile; uiState.lastTile = tile; uiState.dirty = true; return toast(`Tap again to build a ${STATION_TYPES[uiState.tool].name} for ${money(STATION_TYPES[uiState.tool].cost)}`); }
    const first = !haveStation();
    const result = placeStation(game, tile.x, tile.y);
    if (!result.ok) return toast(result.error, 'warn');
    scene.redrawStations(); scene.setCatchment(null);
    toast(`${result.station.name} depot opened`);
    select({ kind: 'station', id: result.station.id });
    // the first station: on to laying track from it; any later one: back to Survey, with the station in focus
    if (first) { setTool('track'); setRailhead(tile); toast('Now lay track from your new station to the next town'); }
    else setTool('inspect');
    uiState.pending = null;
    // a town newly on your railway: its council may offer to buy new shares
    const offer = townOffer(game, result.station, window.__townOfferRoll ?? null); // (tests may decide the chance)
    if (offer) showOffer(offer);
  }

  // Remove Track: the track on the square torn up (by touch, on a second tap)
  function removeClick(tile, { confirmFirst }) {
    if (confirmFirst && hasTrack(game.world, tile.x, tile.y)) { uiState.pending = tile; scene.setHover(tile); return toast('Tap again to tear up this track'); }
    const result = tearUp(game, tile.x, tile.y);
    if (!result.ok) return toast(result.error, 'warn');
    scene.redrawTrack(); uiState.pending = null;
  }


  const trainAt = (x, y) => game.trains.find(train => { const head = scene.trainHead(train.id); return head && Math.floor(head.x / S) === x && Math.floor(head.y / S) === y; })?.id ?? null;
  function inspect(tile) {
    const pick = pickAt(game, tile.x, tile.y, trainAt);
    if (pick.kind === 'industry') { const ind = game.world.industries[pick.id]; return select({ kind: 'tile', x: ind.x, y: ind.y }); }
    select(pick);
  }

  // the cash changed: the route surveyed and a new station's site shown as affordable or not
  function cashChanged() {
    if (uiState.preview && uiState.preview.affordable !== uiState.preview.cost <= game.cash) {
      uiState.preview = { ...uiState.preview, affordable: uiState.preview.cost <= game.cash };
      scene.setPreview(uiState.preview);
    }
    const area = scene.catchment();
    if (STATION_TYPES[uiState.tool] && area && area.ok !== !stationCheck(area)) scene.setCatchment({ ...area, ok: !stationCheck(area) });
  }

  // where track goes on from (null: nowhere yet), on the map too
  function setRailhead(tile) { uiState.railhead = tile; scene.setRailhead(tile); }
  // no route being steered or shown any more
  function forgetRoute() { uiState.pending = null; uiState.via = []; uiState.fixed = null; uiState.preview = null; scene.setPreview(null); }
  // a tool taken up: no route being steered or station site shown; and, unless kept (Lay Track taken up again keeps
  // where its track went on from), no railhead either
  function reset({ keepRailhead = false } = {}) {
    uiState.pending = null; uiState.via = [];
    if (!keepRailhead) { setRailhead(null); uiState.fixed = null; uiState.preview = null; }
    scene.setPreview(null); scene.setCatchment(null);
  }
  function cancel() { reset(); uiState.dirty = true; }

  // the classic way: numpad 1–9 lays one segment from the railhead; true if the key was one of those
  function numpadKey(code) {
    if (!(code in NUMPAD) || uiState.tool !== 'track' || !uiState.railhead) return false;
    const result = layStep(game, uiState.railhead, NUMPAD[code]);
    if (!result.ok) { toast(result.error, 'warn'); return true; }
    setRailhead(result.railhead); scene.redrawTrack(); previewTrack(null);
    return true;
  }

  function toolHTML() {
    const tool = uiState.tool;
    if (tool === 'track') {
      const lines = uiState.railhead
        ? `<p>Railhead set — <b>click or tap anywhere</b> to survey a route and build it. The surveyor keeps routes short and
             straight, follows your own line where it helps and forks off it smoothly. For a loop or a line of your own
             choosing, lay it in short pieces; on a touch screen, tap squares on the way to steer the route through them,
             then tap the last one again to build it all.</p>
           ${uiState.preview ? `<p class="big">${uiState.preview.path.cost ? money(trackCost(game, uiState.preview.path)) : 'Already connected'}</p>` : ''}
           <p class="muted">Numpad 1–9 lays one segment at a time, the classic way. Esc or right-click lifts the railhead.</p>
           <button class="btn ghost" data-cancel>Lift railhead</button>`
        : '<p>Click one of your stations or any of your track to set the <b>railhead</b>.</p>';
      const prices = `Farmland ${thousands(TERRAIN_COST[T.CLEAR])} · woods ${thousands(TERRAIN_COST[T.WOODS])} · hills ${thousands(TERRAIN_COST[T.HILLS])}`
        + ` · mountains ${thousands(TERRAIN_COST[T.MOUNTAINS])} per mile; bridges ${thousands(BRIDGE_COST)}.`;
      return `${lines}<p class="muted">${prices} Trains turn at most 45° per mile, so a right angle takes two
        curves; branches must face the way trains will run.</p>`;
    }
    if (STATION_TYPES[tool]) {
      const spec = STATION_TYPES[tool];
      let info = '';
      const tile = uiState.pending ?? uiState.lastTile;
      if (tile) {
        const area = catchment(game.world, tile.x, tile.y, spec.radius);
        const err = stationCheck(tile);
        const supply = Object.fromEntries(Object.entries(area.supply).map(([kind, rate]) => [kind, fmtRate(rate)]));
        info = `${err ? `<p class="warn">${err}</p>` : ''}
          <h4>Would supply / month</h4><div class="chips">${chips(supply)}</div>
          <h4>Would accept</h4><div class="chips">${chips(Object.fromEntries([...area.demand].map(kind => [kind, null])))}</div>`;
      }
      const side = spec.radius * 2 + 1;
      return `<p>Every station opens as a <b>Depot</b> collecting from a ${side}×${side}
        area; upgrade it to a Station or Terminal later to reach further.
        ${haveStation() ? 'Must be built on your track.' : 'Your first one can go anywhere — pick a busy town.'}</p>${info}`;
    }
    if (tool === 'remove') return '<p>Click a piece of track to tear it up. There is no salvage value.</p>';
    return `<p>Click a town, industry, station or train for details. Drag to pan, scroll or pinch to zoom.</p>
      <p class="muted">Start with a station in a town, lay track to the next town, build a second station there and buy a train.</p>`;
  }

  return { hover, click, cancel, reset, numpadKey, toolHTML, cashChanged };
}
