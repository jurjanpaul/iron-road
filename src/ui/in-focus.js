// What is in focus (uiState.selected: a station, a train or a square of the map): brought into focus, followed if it is a train,
// and its view in a dialog. (Its view in the panel: panel.js; its name: focus.js.)
import { $, esc, fillSheet, patchSheet } from './common.js';
import { focusOf } from '../focus.js';
import { trainById } from '../game.js';
import { S } from '../render/scene.js';
import { sayHTML } from '../lang/index.js';

// sheet: the panel on a phone (bottom-sheet.js); focusHTML: a thing's view (panel.js)
export function createInFocus({ game, scene, st: uiState, sheet, setTool, openModal, closeModal, focusHTML }) {
  function select(sel) {
    uiState.selected = sel;
    // a train in focus is always followed (until the map is dragged or clicked); anything else, not
    const train = sel?.kind === 'train' && trainById(game, sel.id);
    if (train) follow(train); else uiState.following = null;
    scene.setSelectedStation(sel?.kind === 'station' ? game.stations[sel.id] : null);
    scene.setFocus(sel);
    uiState.dirty = true;
    if (uiState.tool === 'inspect') sheet.open();
    $('#side .scroll').scrollTop = 0; // the focused item's details begin at the top of the panel
  }

  // make a place the focus, and bring the map to it
  function focusPlace(code) {
    const [kind, id] = code.split(':');
    if (uiState.modalOpen) closeModal();
    uiState.following = null;
    setTool('inspect');
    const at = kind === 's' ? game.stations[+id] : game.world.cities[+id];
    if (!at) return;
    select(kind === 's' ? { kind: 'station', id: at.id } : { kind: 'tile', x: at.x, y: at.y });
    scene.centerOn((at.x + 0.5) * S, (at.y + 0.5) * S, Math.max(scene.view.z, 1.2));
  }

  // something on the map in focus (not the tool in hand): its tab is a button, opening its view in a dialog
  function focusIsThing() { return uiState.tool === 'inspect' && !!focusHTML(uiState.selected); }

  // The panel's view of something on the map, in a dialog (its buttons work as in the panel), kept up to date: from the
  // focus tab's name, or a station of yours clicked with the Station tool. Closed if the thing goes (a train retired).
  const HELP_OF = { station: 'stations', train: 'trains' };
  function openFocus(sel) {
    const body = openModal('', 'buy focus-sheet', { help: HELP_OF[sel.kind] ?? 'introduction' });
    const html = () => {
      const view = focusHTML(sel);
      return view && `<header><h1>${esc(focusOf(game, sel, 'inspect').name)}</h1></header><div class="focus-view">${view}</div><div class="fin-actions"><button class="btn ghost" data-close>${sayHTML('common.close')}</button></div>`;
    };
    fillSheet(body, html());
    body.live = () => { const rendered = html(); if (rendered) patchSheet(body, rendered); else closeModal(); };
  }
  function openStation(id) { openFocus({ kind: 'station', id }); }

  // Following a train: its engine kept in the middle of the part of the map in sight (below the top bar and, on a
  // phone, above the panel across the bottom).
  function centreInSight(x, y, z) {
    const rect = scene.app.canvas.getBoundingClientRect(), side = $('#side').getBoundingClientRect(), bar = $('.clock').getBoundingClientRect();
    const top = Math.max(rect.top, bar.bottom), bottom = side.left <= rect.left + 1 && side.top > top + 40 ? Math.min(rect.bottom, side.top) : rect.bottom;
    const dy = (rect.top + rect.bottom) / 2 - (top + bottom) / 2; // screen pixels the middle of what is in sight lies above the canvas's
    scene.centerOn(x, y + dy / (z ?? scene.view.z), z);
  }
  function follow(train) {
    uiState.following = train.id;
    const head = scene.trainHead(train.id);
    if (head) centreInSight(head.x, head.y, Math.max(scene.view.z, 1.6));
  }
  // each frame: a train followed is kept in sight
  function keepInSight() { const head = uiState.following != null && scene.trainHead(uiState.following); if (head) centreInSight(head.x, head.y); }
  scene.on('panStart', () => (uiState.following = null)); // dragging the map stops following; zooming does not

  return { select, follow, keepInSight, focusPlace, focusIsThing, openFocus, openStation };
}
