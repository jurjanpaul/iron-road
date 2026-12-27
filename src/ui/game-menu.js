// The Game menu (company name, save, saved games, new game) and the front page when the game is over.
import { fmtDate } from '../game.js';
import { saveGame } from '../save.js';
import { STORE, savesHTML, wireSaves as wireSaveList } from '../saves-ui.js';
import { $, esc, dialogNote, rememberView, masthead } from './common.js';
import { say, sayHTML, sayDate } from '../lang/index.js';
import { languagesHTML, wireLanguages } from '../page-language.js';

export function createGameMenu({ game, scene, st: uiState, openModal, closeModal, onNewMap, onLoad, onLanguage }) {
  // The game over (taken over, or thrown out by the stockholders): an extra edition that says so plainly.
  function gameOver(overNews) {
    const sheet = openModal(`${masthead(sayHTML('game.extra'), esc(game.scenario.gazette), esc(sayDate(overNews.date)))}<p class="over-line">${sayHTML('game.over')}</p><h2 class="headline">${esc(overNews.headline)}</h2><p class="dek">${sayHTML('game.overText', { reason: overNews.body })}</p>
      <div class="fin-actions"><button class="btn" data-new>${sayHTML('game.startNew')}</button><button class="btn ghost" data-saves>${sayHTML('game.load')}</button></div>
      <button class="btn ghost" data-close>${sayHTML('common.close')}</button>`, 'paper', { help: overNews.text === 'over.thrownOut' || /thrown out/.test(overNews.headline) ? /* (the words: a game saved before news had a text's name) */ 'money/stockholders' : 'stock-market/taken-over' });
    sheet.querySelector('[data-new]').onclick = () => { closeModal(); onNewMap({ map: game.scenario.id }); };
    sheet.querySelector('[data-saves]').onclick = () => openGameMenu();
  }

  // ---------- saved games ----------
  const wireSaves = root => wireSaveList(root, { onLoad: game => { closeModal(); onLoad(game); }, warn: msg => dialogNote(msg, 'warn') });

  function openGameMenu() {
    const sheet = openModal(`${masthead(sayHTML(`maps.${game.scenario.id}.name`), sayHTML('game.title'), fmtDate(game))}
      <div class="save-now"><label>${sayHTML('game.company')} <input id="company" value="${esc(game.company)}" maxlength="60" spellcheck="false"></label>
        <button class="btn" data-save ${STORE ? '' : 'disabled'}>${sayHTML('game.save')}</button></div>
      <h3 class="saves-title">${sayHTML('game.savedGames')}</h3>
      <div class="saves-slot">${savesHTML()}</div>
      <div class="fin-actions"><button class="btn ghost" data-new>${sayHTML('game.newGame')}</button><button class="btn ghost" data-close>${sayHTML('common.close')}</button></div>`, 'paper game-menu', { pause: true, help: 'saving' });
    $('#company', sheet).addEventListener('input', event => (game.company = event.target.value.trim() || game.company));
    sheet.querySelector('[data-save]').onclick = async () => {
      rememberView(game, scene, uiState);
      const result = await saveGame(STORE, game);
      if (!result.ok) return dialogNote(result.error, 'warn');
      sheet.querySelector('.saves-slot').innerHTML = savesHTML();
      dialogNote(say('game.saved', { company: game.company, date: sayDate(result.date) }));
    };
    sheet.querySelector('[data-new]').onclick = () => { closeModal(); onNewMap({ map: game.scenario.id }); };
    wireSaves(sheet);
    // another language: said again all over the screen, this dialog too
    const head = sheet.parentElement.querySelector('.sheet-head'); // (at the top right, as on the title screen: beside the ?)
    head.querySelector('.help-x').insertAdjacentHTML('beforebegin', languagesHTML());
    wireLanguages(head, () => { onLanguage(); openGameMenu(); });
  }

  // And after it, a banner on the map that says so too: the edition again, a new game, a saved one.
  function overBanner(overNews) {
    const el = $('#over-banner');
    el.innerHTML = `<button class="over-text" data-edition title="${sayHTML('game.extraHint')}"><b>${sayHTML('game.over')}</b><span>${esc(game.over?.short ?? overNews.headline.replace(/!$/, ''))} · ${esc(sayDate(overNews.date))}</span></button>
      <button class="btn small" data-new>${sayHTML('game.startNew')}</button><button class="btn ghost small" data-saves>${sayHTML('game.load')}</button>`;
    el.hidden = false;
    el.querySelector('[data-edition]').onclick = () => gameOver(overNews);
    el.querySelector('[data-new]').onclick = () => { el.hidden = true; onNewMap({ map: game.scenario.id }); };
    el.querySelector('[data-saves]').onclick = () => openGameMenu();
  }

  return { openGameMenu, gameOver, overBanner };
}
