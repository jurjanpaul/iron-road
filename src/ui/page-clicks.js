// Clicks on what stands in the panel, the dialogs and the news alike: a place, a railroad or a train by its name, and the
// buttons of a station's or a train's view.
import { trainById, upgradeStation, buyImprovement, mainStation } from '../game.js';
import { say } from '../lang/index.js';

export function wirePageClicks({ game, scene, st: uiState, toast, select, setTool, focusPlace, closeModal, openTrainDialog, confirmRetire, cancel, signal }) {
  document.body.addEventListener('click', event => {
    const place = event.target.closest('[data-place]');
    // from a pop-up (the Trains list): close it, then bring the place or train into focus
    const companyEl = event.target.closest('[data-company]'), main = companyEl && mainStation(game, +companyEl.dataset.company);
    if (main) { event.preventDefault(); return focusPlace(`s:${main.id}`); } // a railroad's name: its main station
    if (place) { event.preventDefault(); if (place.closest('#modal')) closeModal(); return focusPlace(place.dataset.place); }
    const trainEl = event.target.closest('[data-train]');
    if (trainEl) { if (trainEl.closest('#modal')) closeModal(); const train = trainById(game, +trainEl.dataset.train); select({ kind: 'train', id: train.id }); setTool('inspect'); return; }
    const editEl = event.target.closest('[data-edit]');
    if (editEl) return openTrainDialog(trainById(game, +editEl.dataset.edit));
    const retireEl = event.target.closest('[data-retire]');
    if (retireEl) return confirmRetire(trainById(game, +retireEl.dataset.retire));
    const upgradeEl = event.target.closest('[data-upgrade]');
    if (upgradeEl) {
      const result = upgradeStation(game, +upgradeEl.dataset.upgrade);
      if (!result.ok) return toast(result.error, 'warn');
      scene.redrawStations(); scene.setSelectedStation(result.station); uiState.dirty = true;
      return toast(say('tools.upgraded', { station: result.station.name, type: result.station.type }));
    }
    const impEl = event.target.closest('[data-imp]');
    if (impEl) {
      const result = buyImprovement(game, +impEl.dataset.st, impEl.dataset.imp);
      if (!result.ok) return toast(result.error, 'warn');
      scene.redrawStations(); uiState.dirty = true;
      return toast(say('tools.improvementBuilt', { improvement: impEl.dataset.imp, station: game.stations[+impEl.dataset.st].name }));
    }
    if (event.target.closest('[data-cancel]')) cancel();
  }, { signal });
}
