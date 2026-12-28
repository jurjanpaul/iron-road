// The side panel: the view of what is in focus (a station: station-view.js; a train: train-view.js; a town, an industry or
// a piece of land: square-view.js); with no focus, or another tool in hand, the tool's own help (map-tools.js).
import { trainById } from '../game.js';
import { $ } from './common.js';
import { stationHTML } from './station-view.js';
import { trainHTML, trainStatus } from './train-view.js';
import { squareHTML } from './square-view.js';

export function createPanel({ game, st: uiState, places, toolHTML }) {
  // the view of a thing on the map (a station, a train, a square: town, industry or land); null for none
  function focusHTML(sel) {
    if (sel?.kind === 'station' && game.stations[sel.id] && !game.stations[sel.id].gone) return stationHTML(game, places, game.stations[sel.id]);
    if (sel?.kind === 'train' && trainById(game, sel.id)) return trainHTML(game, places, trainById(game, sel.id));
    if (sel?.kind === 'tile') return squareHTML(game, sel);
    return null;
  }

  function renderContext() {
    const html = (uiState.tool === 'inspect' && focusHTML(uiState.selected)) || toolHTML();
    const el = $('#context');
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
  }

  return { renderContext, focusHTML, trainStatus: train => trainStatus(game, places, train) };
}
