// The list of stations to choose from, in a list over a dialog (pick-list.js): a search field, then the stations a
// train may call at, A to Z (a rival's in a rate war says so). The train dialog's stops and the Trains pop-up's filter
// both choose from it.
import { esc, byName } from './common.js';
import { callable, openStations } from '../game.js';
import { YOU } from '../world.js';
import { plain } from '../format.js';
import { shades } from './pick-list.js';
import { sayHTML } from '../lang/index.js';

// the field and the choices: `chosen` marked; `tag(station)` after a name; `first`, a choice before them all
export function stationChoices(game, { chosen = null, tag = () => '', first = '' } = {}) {
  const choice = station => `<li><button data-station-choice="${station.id}" data-name="${esc(plain(station.name))}" class="${station.id === chosen ? 'hl' : ''}">${esc(station.name)}${station.owner !== YOU ? ` <small>${sayHTML('route.rateWar')}</small>` : ''}${tag(station)}</button></li>`;
  const all = openStations(game).filter(station => callable(game, station)).sort(byName);
  return `<input name="find-station" type="search" placeholder="${sayHTML('route.findStation')}" autocomplete="off" spellcheck="false">
    <ul class="choices">${first}${all.map(choice).join('')}</ul>`;
}

// typing in the search field narrows the list (says if it was that field)
export function findStation(event) {
  if (event.target.name !== 'find-station') return false;
  const query = plain(event.target.value.trim());
  for (const button of event.target.closest('.pick-pop').querySelectorAll('[data-station-choice]')) button.parentElement.hidden = query && !button.dataset.name.includes(query);
  shades(event.target.closest('.pick-pop'));
  return true;
}

// the open list's search field, ready to type in (with a keyboard: on a touch screen it would bring up the keys)
export function focusSearch(root) {
  if (matchMedia('(pointer: fine)').matches) root.querySelector('.pick-pop input[name="find-station"]')?.focus();
}

// Enter in the search field takes the first station left
export function firstStation(event) {
  if (event.key !== 'Enter' || event.target.name !== 'find-station') return;
  const first = [...event.target.closest('.pick-pop').querySelectorAll('[data-station-choice]:not(:disabled)')].find(button => !button.parentElement.hidden);
  first?.click();
}
