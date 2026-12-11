// The automatic save: every few minutes of play, and when the page goes out of sight. One slot, replaced each time:
// where to continue after a crash; saves made by hand are kept apart.
import { saveGame } from '../save.js';
import { STORE } from '../saves-ui.js';
import { rememberView } from './common.js';

export function createAutosave({ game, scene, st: uiState, signal }) {
  const every = () => window.__ironHorseAutosaveSeconds ?? 180;
  let dueIn = every(), saving = false, saved = null;
  async function autosave() {
    if (!STORE || game.over || saving) return;
    const signature = `${game.day}/${game.cash}/${game.trackVersion}/${game.trains.length}/${game.stations.length}/${game.company}`;
    if (signature === saved) return; // nothing new since
    saving = true;
    rememberView(game, scene, uiState);
    const result = await saveGame(STORE, game, Date.now(), { auto: true });
    saving = false;
    if (result.ok) saved = signature;
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') autosave(); }, { signal });
  window.addEventListener('pagehide', () => autosave(), { signal });
  // each frame: dtReal seconds of real time gone by
  function step(dtReal) {
    dueIn -= dtReal;
    if (dueIn <= 0) { dueIn = every(); autosave(); }
  }
  return { step };
}
