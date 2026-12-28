// Lay Track: a railhead first, then a route from it, surveyed as you point, steered by taps, and built; or one segment at
// a time with the numpad. (uiState.railhead, pending: the square a second tap builds to, via and fixed: see survey.)
import { routeVia, routeStart, hasTrack, TERRAIN_COST, BRIDGE_COST } from '../track.js';
import { layTrack, layStep, trackCost } from '../game.js';
import { T, YOU } from '../world.js';
import { money, currency } from './common.js';
import { haveStation } from './station-tool.js';
import { say, sayHTML } from '../lang/index.js';
import { tileIndex, sameTile } from '../grid.js';

const NUMPAD = { Numpad8: 0, Numpad9: 1, Numpad6: 2, Numpad3: 3, Numpad2: 4, Numpad1: 5, Numpad4: 6, Numpad7: 7 };
const thousands = amount => say('tools.thousands', { amount, currency: currency() });

export function createTrackTool({ game, scene, st: uiState, toast }) {
  // where track goes on from (null: nowhere yet), on the map too
  function setRailhead(tile) { uiState.railhead = tile; scene.setRailhead(tile); }
  // no route being steered or shown any more
  function forgetRoute() { uiState.pending = null; uiState.via = []; uiState.fixed = null; uiState.preview = null; scene.setPreview(null); }

  // the route from the railhead to a square, shown with its price
  function survey(tile) {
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

  function click(tile, { touch, outlined, confirmFirst, again }) {
    if (!uiState.railhead) {
      if (hasTrack(game.world, tile.x, tile.y)) { setRailhead(tile); uiState.dirty = true; return; }
      // by touch, a first tap off your track starts from the square outlined before, if that is on your track
      if (touch && outlined && hasTrack(game.world, outlined.x, outlined.y)) { setRailhead(outlined); uiState.dirty = true; return again(); }
      return toast(say(haveStation(game) ? 'tools.startFrom' : 'tools.firstBuild'), 'warn');
    }
    if (sameTile(tile, uiState.railhead)) { uiState.via = []; uiState.fixed = null; uiState.pending = null; survey(null); return; }
    // by touch, a tap on another square steers the route through the one tapped before (a waypoint); a tap on any
    // square of the route shown cuts it back to there (the waypoints after it and the last square dropped: it is the
    // last square now, to steer on from or build to); a tap on the last square again builds
    if (touch && uiState.pending && !sameTile(tile, uiState.pending)) {
      const at = uiState.preview ? cutAt(uiState.preview, tile) : -1;
      if (at >= 0) {
        const i = uiState.preview.path.tiles.findIndex(([x, y]) => x === tile.x && y === tile.y);
        uiState.fixed = { route: routeStart(game.world, uiState.preview.path, i), via: at };
        uiState.via = uiState.via.slice(0, at); uiState.pending = tile; survey(tile); scene.setHover(tile); uiState.lastTile = tile;
        return toast(say('tools.cutBack'));
      }
      const via = [...(uiState.via ?? []), uiState.pending], before = uiState.via;
      uiState.via = via; survey(tile);
      if (!uiState.preview) { uiState.via = before; survey(uiState.pending); return toast(say('tools.noWayThat'), 'warn'); }
    }
    survey(tile);
    if (!uiState.preview) return toast(say('tools.noWayThere'), 'warn');
    if (!uiState.preview.affordable) return toast(say('tools.trackTooDear', { cost: money(uiState.preview.cost), cash: money(game.cash) }), 'warn');
    if (!uiState.preview.path.cost) { // all along existing track: just carry on from there
      setRailhead(tile); forgetRoute(); uiState.dirty = true;
      return toast(say('tools.connected'));
    }
    if (confirmFirst) {
      uiState.pending = tile; scene.setHover(tile);
      return toast(say('tools.tapToLay', { cost: money(trackCost(game, uiState.preview.path)) }));
    }
    const cost = trackCost(game, uiState.preview.path), result = layTrack(game, uiState.preview.path);
    if (!result.ok) return toast(result.error, 'warn');
    setRailhead(result.railhead); forgetRoute(); scene.redrawTrack();
    toast(result.rateWar ? say('tools.laidIntoRival') : say('tools.laid', { cost: money(cost) }));
    uiState.dirty = true;
  }

  // the cash changed: the route surveyed shown as affordable or not
  function cashChanged() {
    if (uiState.preview && uiState.preview.affordable !== uiState.preview.cost <= game.cash) {
      uiState.preview = { ...uiState.preview, affordable: uiState.preview.cost <= game.cash };
      scene.setPreview(uiState.preview);
    }
  }
  // the classic way: numpad 1–9 lays one segment from the railhead; true if the key was one of those
  function numpadKey(code) {
    if (!(code in NUMPAD) || uiState.tool !== 'track' || !uiState.railhead) return false;
    const result = layStep(game, uiState.railhead, NUMPAD[code]);
    if (!result.ok) { toast(result.error, 'warn'); return true; }
    setRailhead(result.railhead); scene.redrawTrack(); survey(null);
    return true;
  }

  function html() {
    const lines = uiState.railhead
      ? `<p>${sayHTML('tools.railheadSet')}</p>
         ${uiState.preview ? `<p class="big">${uiState.preview.path.cost ? money(trackCost(game, uiState.preview.path)) : sayHTML('tools.alreadyConnected')}</p>` : ''}
         <p class="muted">${sayHTML('tools.numpad')}</p>
         <button class="btn ghost" data-cancel>${sayHTML('tools.liftRailhead')}</button>`
      : `<p>${sayHTML('tools.noRailhead')}</p>`;
    const prices = { farmland: TERRAIN_COST[T.CLEAR], woods: TERRAIN_COST[T.WOODS], hills: TERRAIN_COST[T.HILLS], mountains: TERRAIN_COST[T.MOUNTAINS], bridges: BRIDGE_COST };
    return `${lines}<p class="muted">${sayHTML('tools.prices', Object.fromEntries(Object.entries(prices).map(([land, price]) => [land, thousands(price)])))}</p>`;
  }

  return { hover: survey, click, cashChanged, numpadKey, setRailhead, html };
}
