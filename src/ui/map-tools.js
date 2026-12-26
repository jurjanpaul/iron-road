// The map tools in hand: laying track (railhead, surveyed route and its cost, numpad segments), building stations
// (with the area they would serve), removing track; and Survey, which brings what is tapped into focus.
import { routeVia, routeStart, hasTrack, TERRAIN_COST, BRIDGE_COST } from '../track.js';
import { catchment } from '../economy.js';
import { placeStation, layTrack, layStep, tearUp, STATION_TYPES, stationProblem, trackCost, openStations, townOffer } from '../game.js';
import { T, YOU } from '../world.js';
import { pickAt } from '../pick.js';
import { S } from '../render/scene.js';
import { money, currency, chips, rates, esc } from './common.js';
import { say, sayHTML } from '../lang/index.js';
import { tileIndex, tileIndexOf } from '../grid.js';

const NUMPAD = { Numpad8: 0, Numpad9: 1, Numpad6: 2, Numpad3: 3, Numpad2: 4, Numpad1: 5, Numpad4: 6, Numpad7: 7 };
const thousands = amount => say('tools.thousands', { amount, currency: currency() });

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
    if (spec.cost > game.cash) return say('tools.stationTooDear', { cost: money(spec.cost), cash: money(game.cash) });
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
      return toast(say(haveStation() ? 'tools.startFrom' : 'tools.firstBuild'), 'warn');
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
        return toast(say('tools.cutBack'));
      }
      const via = [...(uiState.via ?? []), uiState.pending], before = uiState.via;
      uiState.via = via; previewTrack(tile);
      if (!uiState.preview) { uiState.via = before; previewTrack(uiState.pending); return toast(say('tools.noWayThat'), 'warn'); }
    }
    previewTrack(tile);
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

  // Station: a new station on the square (your own: its view, to upgrade it or add improvements)
  function stationClick(tile, { confirmFirst }) {
    const here = game.world.stationAt[tileIndexOf(game.world, tile)];
    if (here >= 0 && game.stations[here].owner === YOU) { uiState.pending = null; scene.setCatchment(null); return openStation(here); }
    scene.setCatchment({ ...tile, r: STATION_TYPES[uiState.tool].radius, ok: !stationCheck(tile) });
    const why = stationCheck(tile);
    if (why) { uiState.lastTile = tile; uiState.pending = null; uiState.dirty = true; return toast(why, 'warn'); }
    if (confirmFirst) { uiState.pending = tile; uiState.lastTile = tile; uiState.dirty = true; return toast(say('tools.tapToBuild', { cost: money(STATION_TYPES[uiState.tool].cost) })); }
    const first = !haveStation();
    const result = placeStation(game, tile.x, tile.y);
    if (!result.ok) return toast(result.error, 'warn');
    scene.redrawStations(); scene.setCatchment(null);
    toast(say('tools.stationOpened', { station: result.station.name }));
    select({ kind: 'station', id: result.station.id });
    // the first station: on to laying track from it; any later one: back to Survey, with the station in focus
    if (first) { setTool('track'); setRailhead(tile); toast(say('tools.nowLayTrack')); }
    else setTool('inspect');
    uiState.pending = null;
    // a town newly on your railway: its council may offer to buy new shares
    const offer = townOffer(game, result.station, window.__townOfferRoll ?? null); // (tests may decide the chance)
    if (offer) showOffer(offer);
  }

  // Remove Track: the track on the square torn up (by touch, on a second tap)
  function removeClick(tile, { confirmFirst }) {
    if (confirmFirst && hasTrack(game.world, tile.x, tile.y)) { uiState.pending = tile; scene.setHover(tile); return toast(say('tools.tapToRemove')); }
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
        ? `<p>${sayHTML('tools.railheadSet')}</p>
           ${uiState.preview ? `<p class="big">${uiState.preview.path.cost ? money(trackCost(game, uiState.preview.path)) : sayHTML('tools.alreadyConnected')}</p>` : ''}
           <p class="muted">${sayHTML('tools.numpad')}</p>
           <button class="btn ghost" data-cancel>${sayHTML('tools.liftRailhead')}</button>`
        : `<p>${sayHTML('tools.noRailhead')}</p>`;
      const prices = { farmland: TERRAIN_COST[T.CLEAR], woods: TERRAIN_COST[T.WOODS], hills: TERRAIN_COST[T.HILLS], mountains: TERRAIN_COST[T.MOUNTAINS], bridges: BRIDGE_COST };
      return `${lines}<p class="muted">${sayHTML('tools.prices', Object.fromEntries(Object.entries(prices).map(([land, price]) => [land, thousands(price)])))}</p>`;
    }
    if (STATION_TYPES[tool]) {
      const spec = STATION_TYPES[tool];
      let info = '';
      const tile = uiState.pending ?? uiState.lastTile;
      if (tile) {
        const area = catchment(game.world, tile.x, tile.y, spec.radius);
        const err = stationCheck(tile);
        info = `${err ? `<p class="warn">${esc(err)}</p>` : ''}
          <h4>${sayHTML('tools.wouldSupply')}</h4><div class="chips">${chips(rates(area.supply))}</div>
          <h4>${sayHTML('tools.wouldAccept')}</h4><div class="chips">${chips(Object.fromEntries([...area.demand].map(kind => [kind, null])))}</div>`;
      }
      return `<p>${sayHTML(haveStation() ? 'tools.stationHelp' : 'tools.firstStationHelp', { side: spec.radius * 2 + 1 })}</p>${info}`;
    }
    if (tool === 'remove') return `<p>${sayHTML('tools.removeHelp')}</p>`;
    return `<p>${sayHTML('tools.surveyHelp')}</p>
      <p class="muted">${sayHTML('tools.firstSteps')}</p>`;
  }

  return { hover, click, cancel, reset, numpadKey, toolHTML, cashChanged };
}
