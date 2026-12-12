// The Trains pop-up (every train, drawn, with its route, earnings and upkeep: a train's name or picture, or a
// station on its route, brings it into focus; each with its Change route & cars button; at the top a filter: a text
// field and a station), and retiring a train, which asks first.
import { fmtDate, trainMaintenance, retireTrain } from '../game.js';
import { trainArt } from '../render/carart.js';
import { money, esc, masthead } from './common.js';
import { CARGO } from '../economy.js';
import { filterBarHTML, noneHTML, wireFilterBar } from './train-filter-bar.js';

export function createTrains({ game, st: uiState, openModal, closeModal, toast, places, trainStatus }) {
  const { routeHTML } = places;
  // The Trains pop-up: every train with its route, what it earns and what it costs; a train's name or a
  // station on its route brings it into focus (and closes the pop-up). The filter at the top (train-filter-bar.js)
  // shows only the trains matching it.
  function openTrainList() {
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
      ${rows ? `${filterBarHTML}
        <table class="report train-list"><thead><tr><th>Train &amp; route</th><th>This year</th><th>Upkeep a year</th><th>Age</th></tr></thead><tbody>${rows}</tbody></table>
        ${noneHTML}
        <p class="fin-note"><i>Upkeep in red: last year this train cost more to keep than it earned.</i></p>`
        : '<p class="dek">No trains yet. Connect two stations, then Buy Train.</p>'}
      ${game.priority ? `<p class="priority-note"><b>Priority shipment</b><span>${CARGO[game.priority.cargo].name} from ${esc(game.stations[game.priority.from].name)} to ${esc(game.stations[game.priority.to].name)}: ${money(Math.round(game.priority.fee))} if delivered now${game.trains.some(train => train.priority) ? ` · on board ${game.trains.filter(train => train.priority).map(train => esc(train.name)).join(', ')}` : ''}</span></p>` : ''}
      <button class="btn ghost" data-close>Close</button>`, 'paper trains-sheet', { help: 'trains/list' });
    if (rows) wireFilterBar(sheet, game);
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
