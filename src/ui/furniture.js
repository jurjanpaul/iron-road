// The furniture around the map: the toolbar's buttons, the clock's, the panel's. It stays on the page from game to game
// (template.html); what is on it, and what it is called in the language spoken.
import { $, setCurrency } from './common.js';
import { gameTitleHTML } from '../game-title.js';
import { ICONS } from './icons.js';
import { say } from '../lang/index.js';

// drawn, not typed: iOS shows the ❚❚ and ▶ characters as emoji
const icon = path => `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="${path}" fill="currentColor"/></svg>`;
const SPEED_ICONS = [icon('M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z'), icon('M4 2.2 13.5 8 4 13.8z'), icon('M1 2.5 8 8 1 13.5zM8 2.5 15 8 8 13.5z')];

const ICON = {
  inspect: '<svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="6"/><path d="M14.5 14.5 20 20"/></svg>',
  track: '<svg viewBox="0 0 24 24"><path d="M8 3 6 21M16 3l2 18M6 6h12M5.6 10h12.8M5.2 14h13.6M4.8 18h14.4"/></svg>',
  depot: '<svg viewBox="0 0 24 24"><path d="M3 10 12 4l9 6M5 9v10h14V9M3 19h18M9 19v-5h6v5M8 11h2M14 11h2"/></svg>',
  terminal: '<svg viewBox="0 0 24 24"><path d="M2 11h20M4 11v9h16v-9M12 3a4 4 0 0 1 4 4v4H8V7a4 4 0 0 1 4-4ZM12 5v2M8 20v-5M12 20v-5M16 20v-5"/></svg>',
  remove: '<svg viewBox="0 0 24 24"><path d="M5 19 14 10M12 4l8 8M14 4c3 0 6 3 6 6"/></svg>',
  train: ICONS.engine,
};
// in the order a beginner uses them: look around, build a station, lay track to the next town, buy a train; and last,
// the one for undoing. Each with its key, the same in every language (their names: src/lang, tools)
export const TOOLS = [['inspect', 'I'], ['depot', 'S'], ['track', 'T'], ['train', 'B'], ['remove', 'R']];

// The words of the furniture around the map (template.html, and the buttons setFurniture adds), in the language spoken.
export function nameFurniture() {
  $('.brand').innerHTML = gameTitleHTML('div', { engine: false }); // (the title, small: as on the title screen)
  for (const [id, hint] of [['zoom-out', 'zoomOut'], ['zoom-in', 'zoomIn'], ['game-btn', 'gameHint'], ['help-btn', 'help'], ['trains-btn', 'trainsHint'], ['finance-btn', 'financesHint'], ['news-btn', 'newsHint'], ['focus', 'details']]) $(`#${id}`).title = say(`bar.${hint}`);
  $('#help-btn').setAttribute('aria-label', say('bar.help'));
  $('#drawer-toggle').setAttribute('aria-label', say('bar.panel'));
  $('#game-btn').textContent = say('bar.game');
  for (const name of ['trains', 'finance', 'news']) $(`#${name}-btn > span`).textContent = say(`bar.${name === 'finance' ? 'finances' : name}`);
  $('.cash-box small').textContent = say('bar.cash');
  for (const [id, key] of TOOLS) {
    const button = $(`#tools [data-tool="${id}"]`), tool = say(`tools.${id}`);
    button.title = say('bar.toolHint', { tool, key });
    button.querySelector('span').textContent = tool;
  }
  for (const [i, name] of ['pause', 'play', 'fast'].entries()) {
    const button = $(`#speed [data-speed="${i}"]`);
    button.title = say(`bar.${name}`); button.setAttribute('aria-label', say(`bar.${name}`));
  }
}

// A new game: anything a game left on the furniture goes, and the icons go in once.
export function setFurniture({ currency }) {
  for (const [id, icon] of [['trains-btn', 'trains'], ['finance-btn', 'ledger'], ['news-btn', 'news']]) if (!$(`#${id} svg`)) $(`#${id}`).insertAdjacentHTML('afterbegin', ICONS[icon]);
  $('#tools').innerHTML = TOOLS.map(([id, key]) => `<button class="tool" data-tool="${id}">${ICON[id]}<span></span><kbd>${key}</kbd></button>`).join('');
  $('#speed').innerHTML = SPEED_ICONS.map((speedIcon, i) => `<button data-speed="${i}">${speedIcon}</button>`).join('');
  nameFurniture();
  $('#ticker').replaceChildren();
  $('#toast').className = '';
  $('#side .scroll').scrollTop = 0;
  $('#side').classList.remove('dragging');
  $('#focus').classList.remove('thing');
  $('#finance-btn').classList.remove('threat');
  setCurrency(currency);
}
