// The list of saved games, as shown on the title screen and in the Game menu.
import { listSaves, loadSave, deleteSave, saveCompatibility } from './save.js';

// localStorage can be missing or refuse access (private modes, sandboxes)
export const STORE = (() => { try { const s = window.localStorage; s.getItem('ironhorse:probe'); return s; } catch { return null; } })();
import { esc } from './format.js';
const when = ms => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const hasSaves = () => !!STORE && listSaves(STORE).length > 0;

export function savesHTML() {
  if (!STORE) return '<p class="save-empty">Saving isn’t available in this browser.</p>';
  const list = listSaves(STORE);
  if (!list.length) return '<p class="save-empty">No saved games yet.</p>';
  // (the automatic save first: where the last game left off)
  const auto = list.filter(s => s.auto), rest = list.filter(s => !s.auto);
  return `<div class="saves">${[...auto, ...rest].map(s => { const c = saveCompatibility(s); return `<div class="save-row${s.auto ? ' auto' : ''}${c.ok ? '' : ' blocked'}">
      <div class="save-id">${s.auto ? '<i class="save-auto">Continue where you left off</i>' : ''}<b>${esc(s.company)}</b><span>${esc(s.map)} · ${esc(s.date)}</span><small>${s.auto ? 'Saved automatically' : 'Saved'} ${esc(when(s.savedAt))} · v${esc(s.version ?? '?')}</small>${c.ok ? '' : `<em>${esc(c.reason)}</em>`}</div>
      <button class="btn small brass" data-load="${s.id}" ${c.ok ? '' : 'disabled'}>Continue</button>
      <button class="btn ghost small" data-del="${s.id}">Delete</button></div>`; }).join('')}</div>`;
}

// Continue and Delete (which asks once more) in a list rendered by savesHTML() into root's .saves-slot.
export function wireSaves(root, { onLoad, warn }) {
  root.addEventListener('click', async e => {
    const load = e.target.closest('[data-load]');
    if (load) {
      try { onLoad(await loadSave(STORE, load.dataset.load)); }
      catch (err) { warn(`Could not load that game: ${err.message}`); }
      return;
    }
    const del = e.target.closest('[data-del]');
    if (!del) return;
    if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Really delete?'; del.classList.add('danger'); return; }
    deleteSave(STORE, del.dataset.del);
    root.querySelector('.saves-slot').innerHTML = savesHTML();
  });
}
