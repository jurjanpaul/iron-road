// The list of saved games, as shown on the title screen and in the Game menu.
import { listSaves, loadSave, deleteSave, saveCompatibility, exportSave, importSave } from './save.js';

// localStorage can be missing or refuse access (private modes, sandboxes)
export const STORE = (() => { try { const s = window.localStorage; s.getItem('ironhorse:probe'); return s; } catch { return null; } })();
import { esc } from './format.js';
import { SCENARIOS } from './rules.js';
import { say, sayHTML, sayDate, spoken } from './lang/index.js';
// (in English, dates as the player's browser writes them)
const when = ms => new Date(ms).toLocaleString(spoken().tag === 'en' ? undefined : spoken().locale, { dateStyle: 'medium', timeStyle: 'short' });

// (the map's id; or, in the list of an older version, its name)
const mapName = map => (SCENARIOS[map] ? say(`maps.${map}.name`) : map);

export const hasSaves = () => !!STORE && listSaves(STORE).length > 0;

export function savesHTML() {
  if (!STORE) return `<p class="save-empty">${sayHTML('saves.unavailable')}</p>`;
  const list = listSaves(STORE);
  // (the automatic save first: where the last game left off)
  // (a game that can't be continued here can only be deleted: a file of it would be of no use)
  const auto = list.filter(save => save.auto), rest = list.filter(save => !save.auto);
  const rows = list.length
    ? `<div class="saves">${[...auto, ...rest].map(save => { const compat = saveCompatibility(save); return `<div class="save-row${save.auto ? ' auto' : ''}${compat.ok ? '' : ' blocked'}">
      <div class="save-id">${save.auto ? `<i class="save-auto">${sayHTML('saves.latest')}</i>` : ''}<b>${esc(save.company)}</b><span>${esc(mapName(save.map))} · ${esc(typeof save.date === 'object' ? sayDate(save.date) : save.date)}</span><small>${sayHTML(save.auto ? 'saves.savedByItself' : 'saves.saved', { when: when(save.savedAt) })} · v${esc(save.version ?? '?')}</small>${compat.ok ? '' : `<em>${esc(compat.reason)}</em>`}</div>
      <button class="btn small brass" data-load="${save.id}" ${compat.ok ? '' : 'disabled'}>${sayHTML('saves.continue')}</button>
      ${compat.ok ? `<button class="btn ghost small" data-export="${save.id}" title="${sayHTML('saves.exportHint')}">${sayHTML('saves.export')}</button>` : ''}
      <button class="btn ghost small" data-del="${save.id}">${sayHTML('saves.delete')}</button></div>`; }).join('')}</div>`
    : `<p class="save-empty">${sayHTML('saves.none')}</p>`;
  // Import brings a .sav file in as a new game; available whether or not there are saves yet.
  return `${rows}<div class="saves-io"><button class="btn ghost small" data-import>${sayHTML('saves.import')}</button><input type="file" accept=".sav" hidden></div>`;
}

// Offers the browser a file to save.
function downloadFile(name, bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Continue, Export, Delete (which asks once more) and Import, in a list rendered by savesHTML() into root's .saves-slot.
export function wireSaves(root, { onLoad, warn }) {
  root.addEventListener('click', async event => {
    const exp = event.target.closest('[data-export]');
    if (exp) {
      try { const { bytes, name } = exportSave(STORE, exp.dataset.export); downloadFile(name, bytes); }
      catch (err) { warn(say('saves.cannotExport', { reason: err.message })); }
      return;
    }
    if (event.target.closest('[data-import]')) { root.querySelector('.saves-io input[type=file]')?.click(); return; }
    const load = event.target.closest('[data-load]');
    if (load) {
      try { onLoad(await loadSave(STORE, load.dataset.load)); }
      catch (err) { warn(say('saves.cannotLoad', { reason: err.message })); }
      return;
    }
    const del = event.target.closest('[data-del]');
    if (!del) return;
    if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = say('saves.reallyDelete'); del.classList.add('danger'); return; }
    deleteSave(STORE, del.dataset.del);
    root.querySelector('.saves-slot').innerHTML = savesHTML();
  });
  root.addEventListener('change', async event => {
    const input = event.target.closest('.saves-io input[type=file]');
    if (!input?.files?.length) return;
    const file = input.files[0];
    input.value = ''; // let the same file be chosen again later
    try {
      await importSave(STORE, new Uint8Array(await file.arrayBuffer()));
      root.querySelector('.saves-slot').innerHTML = savesHTML();
    } catch (err) { warn(say('saves.cannotImport', { reason: err.message })); }
  });
}
