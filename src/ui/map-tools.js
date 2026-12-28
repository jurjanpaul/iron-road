// The tool in hand on the map: Lay Track (track-tool.js), Station (station-tool.js), Remove Track; and Survey, which brings what
// is tapped into focus.
import { hasTrack } from '../track.js';
import { tearUp, STATION_TYPES } from '../game.js';
import { pickAt } from '../pick.js';
import { S } from '../render/scene.js';
import { createTrackTool } from './track-tool.js';
import { createStationTool } from './station-tool.js';
import { say, sayHTML } from '../lang/index.js';
import { sameTile } from '../grid.js';

export function createMapTools({ game, scene, st: uiState, toast, select, setTool, openStation, openFocus, showOffer }) {
  const track = createTrackTool({ game, scene, st: uiState, toast });
  const { setRailhead, numpadKey } = track;
  const site = createStationTool({ game, scene, st: uiState, toast, select, setTool, setRailhead, openStation, showOffer });
  const building = () => !!STATION_TYPES[uiState.tool]; // (the Station tool in hand)
  let lastInspect = null; // (Survey: the last click, for a double click)

  function hover(tile) {
    if (sameTile(tile, uiState.lastTile)) return;
    uiState.lastTile = tile;
    scene.setHover(tile);
    if (uiState.tool === 'track') track.hover(tile);
    if (building()) site.hover(tile);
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
    if (uiState.tool === 'track') return track.click(tile, tap);
    if (building()) return site.click(tile, tap);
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

  const trainAt = (x, y) => game.trains.find(train => { const head = scene.trainHead(train.id); return head && Math.floor(head.x / S) === x && Math.floor(head.y / S) === y; })?.id ?? null;
  function inspect(tile) {
    const pick = pickAt(game, tile.x, tile.y, trainAt);
    if (pick.kind === 'industry') { const ind = game.world.industries[pick.id]; return select({ kind: 'tile', x: ind.x, y: ind.y }); }
    select(pick);
  }

  // Remove Track: the track on the square torn up (by touch, on a second tap)
  function removeClick(tile, { confirmFirst }) {
    if (confirmFirst && hasTrack(game.world, tile.x, tile.y)) { uiState.pending = tile; scene.setHover(tile); return toast(say('tools.tapToRemove')); }
    const result = tearUp(game, tile.x, tile.y);
    if (!result.ok) return toast(result.error, 'warn');
    scene.redrawTrack(); uiState.pending = null;
  }

  // the cash changed: what is shown on the map as affordable or not
  function cashChanged() { track.cashChanged(); if (building()) site.cashChanged(); }

  // a tool taken up: no route being steered or station site shown; and, unless kept (Lay Track taken up again keeps
  // where its track went on from), no railhead either
  function reset({ keepRailhead = false } = {}) {
    uiState.pending = null; uiState.via = [];
    if (!keepRailhead) { setRailhead(null); uiState.fixed = null; uiState.preview = null; }
    scene.setPreview(null); scene.setCatchment(null);
  }
  function cancel() { reset(); uiState.dirty = true; }

  // what the panel says of the tool in hand
  function toolHTML() {
    if (uiState.tool === 'track') return track.html();
    if (building()) return site.html();
    if (uiState.tool === 'remove') return `<p>${sayHTML('tools.removeHelp')}</p>`;
    return `<p>${sayHTML('tools.surveyHelp')}</p>
      <p class="muted">${sayHTML('tools.firstSteps')}</p>`;
  }

  return { hover, click, cancel, reset, numpadKey, toolHTML, cashChanged };
}
