// Station: a new station on a square (with the area it would serve), or the view of one of yours already there.
import { catchment } from '../economy.js';
import { placeStation, STATION_TYPES, stationProblem, openStations, townOffer } from '../game.js';
import { YOU } from '../world.js';
import { money, chips, rates, esc } from './common.js';
import { say, sayHTML } from '../lang/index.js';
import { tileIndexOf } from '../grid.js';

// whether you have a station yet (rivals' do not count: your first can go anywhere)
export const haveStation = game => openStations(game).some(station => station.owner === YOU);

// setRailhead: where track goes on from (the first station: track-tool.js)
export function createStationTool({ game, scene, st: uiState, toast, select, setTool, setRailhead, openStation, showOffer }) {
  // why there can be no station here (null: there can)
  function stationCheck(tile) {
    const why = stationProblem(game, tile.x, tile.y);
    if (why) return why;
    const spec = STATION_TYPES[uiState.tool] ?? STATION_TYPES.depot;
    if (spec.cost > game.cash) return say('tools.stationTooDear', { cost: money(spec.cost), cash: money(game.cash) });
    return null;
  }

  // the area a station there would serve, on the map
  const showArea = tile => scene.setCatchment({ ...tile, r: STATION_TYPES[uiState.tool].radius, ok: !stationCheck(tile) });

  // a new station on the square (your own: its view, to upgrade it or add improvements)
  function click(tile, { confirmFirst }) {
    const here = game.world.stationAt[tileIndexOf(game.world, tile)];
    if (here >= 0 && game.stations[here].owner === YOU) { uiState.pending = null; scene.setCatchment(null); return openStation(here); }
    showArea(tile);
    const why = stationCheck(tile);
    if (why) { uiState.lastTile = tile; uiState.pending = null; uiState.dirty = true; return toast(why, 'warn'); }
    if (confirmFirst) { uiState.pending = tile; uiState.lastTile = tile; uiState.dirty = true; return toast(say('tools.tapToBuild', { cost: money(STATION_TYPES[uiState.tool].cost) })); }
    const first = !haveStation(game);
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

  // the cash changed: the site shown as affordable or not
  function cashChanged() {
    const area = scene.catchment();
    if (area && area.ok !== !stationCheck(area)) scene.setCatchment({ ...area, ok: !stationCheck(area) });
  }

  function html() {
    const spec = STATION_TYPES[uiState.tool];
    let info = '';
    const tile = uiState.pending ?? uiState.lastTile;
    if (tile) {
      const area = catchment(game.world, tile.x, tile.y, spec.radius);
      const err = stationCheck(tile);
      info = `${err ? `<p class="warn">${esc(err)}</p>` : ''}
        <h4>${sayHTML('tools.wouldSupply')}</h4><div class="chips">${chips(rates(area.supply))}</div>
        <h4>${sayHTML('tools.wouldAccept')}</h4><div class="chips">${chips(Object.fromEntries([...area.demand].map(kind => [kind, null])))}</div>`;
    }
    return `<p>${sayHTML(haveStation(game) ? 'tools.stationHelp' : 'tools.firstStationHelp', { side: spec.radius * 2 + 1 })}</p>${info}`;
  }

  return { hover: tile => tile && showArea(tile), click, cashChanged, html };
}
