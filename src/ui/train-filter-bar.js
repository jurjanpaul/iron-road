// The Trains pop-up's filter, across its top: a text field on the left (with its ×), a station box on the right (the
// train dialog's own list of stations, station-list.js; a × beside it). Only the trains matching both are shown
// (trainMatches); nothing matching, the pop-up says so. Each time the pop-up opens it starts empty. It is as long as
// the trains it shows, its top staying where it opened: filtered, it grows shorter at its foot, and the field (and
// all above it) stays put, rather than the pop-up moving to the middle of the window again.
import { trainById } from '../game.js';
import { esc } from './common.js';
import { sayHTML } from '../lang/index.js';
import { trainMatches } from '../train-filter.js';
import { pickList, placeList, keepPlaced } from './pick-list.js';
import { stationChoices, findStation, firstStation, focusSearch } from './station-list.js';

// its markup: the bar, then where its list of stations opens
export const filterBarHTML = () => `<div class="train-filter">
    <label class="train-find"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6"/></svg><input name="find-train" type="search" placeholder="${sayHTML('trains.find')}" aria-label="${sayHTML('trains.findHint')}" autocomplete="off" spellcheck="false" enterkeyhint="search"><button class="clear-filter" data-clear-find aria-label="${sayHTML('trains.clearText')}" title="${sayHTML('trains.clear')}" hidden>×</button></label>
    <div class="filter-station-wrap"><button class="filter-station" data-pick-filter-station aria-label="${sayHTML('trains.stationHint')}"></button><button class="clear-filter" data-clear-station aria-label="${sayHTML('trains.clearStation')}" title="${sayHTML('trains.clear')}" hidden>×</button></div></div>
  <div class="filter-pop"></div>`;
// (said when no train matches)
export const noneHTML = () => `<p class="dek train-filter-none" hidden>${sayHTML('trains.noMatch')}</p>`;

// The bar at work in the pop-up `sheet`: its rows (tr[data-row], data-id: the train) shown or hidden as it changes.
export function wireFilterBar(sheet, game) {
  const filter = { text: '', station: null, open: false };
  const field = sheet.querySelector('input[name="find-train"]'), box = sheet.querySelector('[data-pick-filter-station]');
  // the rows that match shown, the rest hidden; the station box says which station (or any); the list open or not
  function apply() {
    let any = false;
    for (const row of sheet.querySelectorAll('tr[data-row]')) { const match = trainMatches(game, trainById(game, +row.dataset.id), filter); row.hidden = !match; any ||= match; }
    sheet.querySelector('.train-filter-none').hidden = any;
    box.innerHTML = `${filter.station == null ? sayHTML('trains.anyStation') : esc(game.stations[filter.station].name)}<span class="caret">▾</span>`;
    box.classList.toggle('set', filter.station != null);
    sheet.querySelector('[data-clear-find]').hidden = !filter.text;
    sheet.querySelector('[data-clear-station]').hidden = filter.station == null;
    sheet.querySelector('.filter-pop').innerHTML = filter.open
      ? pickList({ cls: 'stations-pop', opener: '[data-pick-filter-station]', title: sayHTML('trains.callingAt'), body: stationChoices(game, { chosen: filter.station, first: `<li><button class="no-station" data-any-station>${sayHTML('trains.anyChoice')}</button></li>` }) })
      : '';
    placeList(sheet);
    if (filter.open) focusSearch(sheet);
  }
  const close = () => { filter.open = false; apply(); };
  field.addEventListener('input', () => { filter.text = field.value; apply(); });
  sheet.addEventListener('input', event => findStation(event));
  sheet.addEventListener('keydown', event => {
    if (event.key === 'Escape' && filter.open) { event.stopPropagation(); close(); return; }
    firstStation(event);
  });
  // (with the list open, a tap anywhere else only closes it: it goes no further, to the page's own buttons)
  sheet.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button?.closest('[data-pick-filter-station]')) { filter.open = !filter.open; apply(); return; }
    // (a filter's ×: cleared)
    if (button && 'clearFind' in button.dataset) { event.preventDefault(); field.value = filter.text = ''; filter.open = false; apply(); field.focus(); return; }
    if (button && 'clearStation' in button.dataset) { filter.station = null; filter.open = false; apply(); return; }
    if (!filter.open) return;
    event.stopPropagation();
    if (button?.dataset.stationChoice != null) { filter.station = +button.dataset.stationChoice; close(); }
    else if (button && 'anyStation' in button.dataset) { filter.station = null; close(); }
    else if (!event.target.closest('.pick-pop') || 'pickClose' in (button?.dataset ?? {})) close();
  });
  keepPlaced(sheet, () => filter.open);
  apply();
  // (centred, a dialog's margins are auto: the top one, fixed as it is now, keeps the pop-up's top where it is)
  const paper = sheet.closest('.sheet');
  paper.style.marginTop = getComputedStyle(paper).marginTop;
}
