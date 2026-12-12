// The Trains pop-up (every train, drawn, with its route, earnings and upkeep: a train's name or picture, or a
// station on its route, brings it into focus; each with its Change route & cars button; at the top a filter: a text
// field and a station), and retiring a train, which asks first.
import { fmtDate, trainMaintenance, retireTrain, trainById } from '../game.js';
import { trainArt } from '../render/carart.js';
import { money, esc, masthead } from './common.js';
import { CARGO } from '../economy.js';
import { trainMatches } from '../train-filter.js';
import { pickList, placeList, keepPlaced } from './pick-list.js';
import { stationChoices, findStation, firstStation } from './station-list.js';

export function createTrains({ game, st: uiState, openModal, closeModal, toast, places, trainStatus }) {
  const { routeHTML } = places;
  // The Trains pop-up: every train with its route, what it earns and what it costs; a train's name or a
  // station on its route brings it into focus (and closes the pop-up). The filter at the top shows only the trains
  // matching it (trainMatches); each time the pop-up opens, it starts empty.
  function openTrainList() {
    const filter = { text: '', station: null, open: false };
    const rows = game.trains.map(train => {
      const cost = trainMaintenance(game, train), age = game.date.year - train.built, last = train.lastYear;
      return `<tr data-row data-id="${train.id}"><td><button class="link train-name" data-train="${train.id}">${esc(train.name)}</button>
          <div class="train-pic" data-train="${train.id}">${trainArt(train.loco, train.wagons)}</div>
          ${routeHTML(train)}<small>${trainStatus(train)}</small>
          <p class="list-edit"><button class="btn small brass" data-edit="${train.id}">Change route &amp; cars</button></p></td>
        <td class="num" data-label="This year">${money(train.revenueYear)}</td>
        <td class="num ${last && last.revenue < last.maint ? 'loss' : ''}" data-label="Upkeep a year">${money(-cost)}</td>
        <td class="num" data-label="Age">${age} yr${age === 1 ? '' : 's'}</td></tr>`;
    }).join('');
    const sheet = openModal(`${masthead('Rolling stock', 'Trains', fmtDate(game))}
      ${rows ? `<div class="train-filter">
          <label class="train-find"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6"/></svg><input name="find-train" type="search" placeholder="Train or station" aria-label="Find trains by name, or by a station on their route" autocomplete="off" spellcheck="false" enterkeyhint="search"><button class="clear-filter" data-clear-find aria-label="Clear the text" title="Clear" hidden>×</button></label>
          <div class="filter-station-wrap"><button class="filter-station" data-pick-filter-station aria-label="Only trains calling at a station"></button><button class="clear-filter" data-clear-station aria-label="Any station again" title="Clear" hidden>×</button></div></div>
        <div class="filter-pop"></div>
        <table class="report train-list"><thead><tr><th>Train &amp; route</th><th>This year</th><th>Upkeep a year</th><th>Age</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="dek train-filter-none" hidden>No train matches this.</p>
        <p class="fin-note"><i>Upkeep in red: last year this train cost more to keep than it earned.</i></p>`
        : '<p class="dek">No trains yet. Connect two stations, then Buy Train.</p>'}
      ${game.priority ? `<p class="priority-note"><b>Priority shipment</b><span>${CARGO[game.priority.cargo].name} from ${esc(game.stations[game.priority.from].name)} to ${esc(game.stations[game.priority.to].name)}: ${money(Math.round(game.priority.fee))} if delivered now${game.trains.some(train => train.priority) ? ` · on board ${game.trains.filter(train => train.priority).map(train => esc(train.name)).join(', ')}` : ''}</span></p>` : ''}
      <button class="btn ghost" data-close>Close</button>`, 'paper trains-sheet', { help: 'trains/list' });
    if (!rows) return;
    const field = sheet.querySelector('input[name="find-train"]'), box = sheet.querySelector('[data-pick-filter-station]');
    // the rows that match shown, the rest hidden; the station box says which station (or any); the list open or not
    function apply() {
      let any = false;
      for (const row of sheet.querySelectorAll('tr[data-row]')) { const match = trainMatches(game, trainById(game, +row.dataset.id), filter); row.hidden = !match; any ||= match; }
      sheet.querySelector('.train-filter-none').hidden = any;
      box.innerHTML = `${filter.station == null ? 'Any station' : esc(game.stations[filter.station].name)}<span class="caret">▾</span>`;
      box.classList.toggle('set', filter.station != null);
      sheet.querySelector('[data-clear-find]').hidden = !filter.text;
      sheet.querySelector('[data-clear-station]').hidden = filter.station == null;
      sheet.querySelector('.filter-pop').innerHTML = filter.open
        ? pickList({ cls: 'stations-pop', opener: '[data-pick-filter-station]', title: 'Trains calling at', body: stationChoices(game, { chosen: filter.station, first: `<li><button class="no-station" data-any-station>— any station —</button></li>` }) })
        : '';
      placeList(sheet);
      if (filter.open && matchMedia('(pointer: fine)').matches) sheet.querySelector('.pick-pop input[name="find-station"]')?.focus();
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
    // (the dialog keeps the height it opened with: filtering doesn't shrink it, so the field stays put as you type)
    const paper = sheet.closest('.sheet');
    paper.style.minHeight = `${paper.offsetHeight}px`;
  }

  // retiring is for good: ask first
  function confirmRetire(train) {
    const sheet = openModal(`${masthead('Rolling stock', 'Retire?', fmtDate(game))}
      <p class="dek">${esc(train.name)} leaves service for good, with whatever it carries. Nothing is paid back for it, and it costs nothing more.</p>
      <div class="fin-actions"><button class="btn danger" data-confirm-retire>Retire ${esc(train.name)}</button><button class="btn ghost" data-close>Keep it</button></div>`, 'paper', { help: 'trains/retiring' });
    sheet.querySelector('[data-confirm-retire]').onclick = () => {
      retireTrain(game, train);
      if (uiState.following === train.id) uiState.following = null;
      closeModal(); uiState.selected = null; uiState.dirty = true;
      toast(`${train.name} retired`);
    };
  }

  return { openTrainList, confirmRetire };
}
