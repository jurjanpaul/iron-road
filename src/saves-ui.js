// The list of saved games, as shown on the title screen and in the Game menu.
import { listSaves, loadSave, deleteSave, saveCompatibility, exportSave, importSave } from './save.js';

// localStorage can be missing or refuse access (private modes, sandboxes)
export const STORE = (() => { try { const s = window.localStorage; s.getItem('ironhorse:probe'); return s; } catch { return null; } })();
import { esc } from './format.js';
const when = ms => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const hasSaves = () => !!STORE && listSaves(STORE).length > 0;

export function savesHTML() {
  if (!STORE) return '<p class="save-empty">Saving isn’t available in this browser.</p>';
  const list = listSaves(STORE);
  // (the automatic save first: where the last game left off)
  // (a game that can't be continued here can only be deleted: a file of it would be of no use)
  const auto = list.filter(save => save.auto), rest = list.filter(save => !save.auto);
  const rows = list.length
    ? `<div class="saves">${[...auto, ...rest].map(save => { const compat = saveCompatibility(save); return `<div class="save-row${save.auto ? ' auto' : ''}${compat.ok ? '' : ' blocked'}">
      <div class="save-id">${save.auto ? '<i class="save-auto">Continue where you left off</i>' : ''}<b>${esc(save.company)}</b><span>${esc(save.map)} · ${esc(save.date)}</span><small>${save.auto ? 'Saved automatically' : 'Saved'} ${esc(when(save.savedAt))} · v${esc(save.version ?? '?')}</small>${compat.ok ? '' : `<em>${esc(compat.reason)}</em>`}</div>
      <button class="btn small brass" data-load="${save.id}" ${compat.ok ? '' : 'disabled'}>Continue</button>
      ${compat.ok ? `<button class="btn ghost small" data-export="${save.id}" title="Save this game to a file">Export</button>` : ''}
      <button class="btn ghost small" data-del="${save.id}">Delete</button></div>`; }).join('')}</div>`
    : '<p class="save-empty">No saved games yet.</p>';
  // Import brings a .sav file in as a new game; available whether or not there are saves yet.
  return `${rows}<div class="saves-io"><button class="btn ghost small" data-import>Import a saved game…</button><input type="file" accept=".sav" hidden></div>`;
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
      catch (err) { warn(`Could not export that game: ${err.message}`); }
      return;
    }
    if (event.target.closest('[data-import]')) { root.querySelector('.saves-io input[type=file]')?.click(); return; }
    const load = event.target.closest('[data-load]');
    if (load) {
      try { onLoad(await loadSave(STORE, load.dataset.load)); }
      catch (err) { warn(`Could not load that game: ${err.message}`); }
      return;
    }
    const del = event.target.closest('[data-del]');
    if (!del) return;
    if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Really delete?'; del.classList.add('danger'); return; }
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
    } catch (err) { warn(`Could not import that file: ${err.message}`); }
  });
}
