// The Game menu (company name, save, saved games, new game) and the front page when the game is over.
import { MONTHS } from '../game.js';
import { saveGame } from '../save.js';
import { STORE, savesHTML, wireSaves as wireSaveList } from '../saves-ui.js';
import { $, esc, dialogNote } from './common.js';

export function createGameMenu({ game, scene, st, openModal, closeModal, onNewMap, onLoad }) {
  function gameOver(n) {
    const sheet = openModal(`<div class="masthead"><span>Extra edition</span><h1>${esc(game.scenario.gazette)}</h1><span>${esc(n.date)}</span></div>
      <div class="rule"></div><h2 class="headline">${esc(n.headline)}</h2><p class="dek">${esc(n.body)}</p>
      <div class="fin-actions"><button class="btn" data-new>New game</button><button class="btn ghost" data-saves>Load a saved game</button></div>
      <button class="btn ghost" data-close>Close</button>`, 'paper', { help: /thrown out/.test(n.headline) ? 'money/stockholders' : 'stock-market/taken-over' });
    sheet.querySelector('[data-new]').onclick = () => { closeModal(); onNewMap({ map: game.scenario.id }); };
    sheet.querySelector('[data-saves]').onclick = () => openGameMenu();
  }

  // ---------- saved games ----------
  const wireSaves = root => wireSaveList(root, { onLoad: g => { closeModal(); onLoad(g); }, warn: msg => dialogNote(msg, 'warn') });

  function openGameMenu() {
    const sheet = openModal(`<div class="masthead"><span>${esc(game.scenario.name)}</span><h1>Game</h1><span>${MONTHS[game.date.month]} ${game.date.year}</span></div><div class="rule"></div>
      <div class="save-now"><label>Company <input id="company" value="${esc(game.company)}" maxlength="60" spellcheck="false"></label>
        <button class="btn" data-save ${STORE ? '' : 'disabled'}>Save game</button></div>
      <h3 class="saves-title">Saved games</h3>
      <div class="saves-slot">${savesHTML()}</div>
      <div class="fin-actions"><button class="btn ghost" data-new>New game…</button><button class="btn ghost" data-close>Close</button></div>`, 'paper game-menu', { pause: true, help: 'saving' });
    $('#company', sheet).addEventListener('input', e => (game.company = e.target.value.trim() || game.company));
    sheet.querySelector('[data-save]').onclick = async () => {
      const v = scene.viewport();
      game.view = { cx: v.x + v.w / 2, cy: v.y + v.h / 2, z: scene.view.z, speed: st.speedIdx };
      const r = await saveGame(STORE, game);
      if (!r.ok) return dialogNote(r.error, 'warn');
      sheet.querySelector('.saves-slot').innerHTML = savesHTML();
      dialogNote(`Saved: ${game.company}, ${r.date}`);
    };
    sheet.querySelector('[data-new]').onclick = () => { closeModal(); onNewMap({ map: game.scenario.id }); };
    wireSaves(sheet);
  }

  return { openGameMenu, gameOver };
}
