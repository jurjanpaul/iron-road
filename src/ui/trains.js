// The Trains pop-up (every train, drawn, with its route, earnings and upkeep: a train's name or picture, or a
// station on its route, brings it into focus; each with its Change route & cars button; at the top a filter: a text
// field and a station), and retiring a train, which asks first.
import { fmtDate, trainMaintenance, retireTrain } from '../game.js';
import { trainArt } from '../render/carart.js';
import { money, esc, masthead } from './common.js';
import { say, sayHTML } from '../lang/index.js';
import { filterBarHTML, noneHTML, wireFilterBar } from './train-filter-bar.js';

export function createTrains({ game, st: uiState, openModal, closeModal, toast, places, trainStatus }) {
  const { routeHTML } = places;
  const priorityLine = ({ cargo, from, to, fee }) => sayHTML('trains.priorityLine', {
    goods: cargo, from: game.stations[from].name, to: game.stations[to].name, fee: money(Math.round(fee)), aboard: game.trains.filter(train => train.priority).map(train => train.name),
  });
  // The Trains pop-up: every train with its route, what it earns and what it costs; a train's name or a
  // station on its route brings it into focus (and closes the pop-up). The filter at the top (train-filter-bar.js)
  // shows only the trains matching it.
  function openTrainList() {
    const rows = game.trains.map(train => {
      const cost = trainMaintenance(game, train), age = game.date.year - train.built, last = train.lastYear;
      return `<tr data-row data-id="${train.id}"><td><button class="link train-name" data-train="${train.id}">${esc(train.name)}</button>
          <div class="train-pic" data-train="${train.id}">${trainArt(train.loco, train.wagons)}</div>
          ${routeHTML(train)}<small>${trainStatus(train)}</small>
          <p class="list-edit"><button class="btn small brass" data-edit="${train.id}">${sayHTML('train.change')}</button></p></td>
        <td class="num" data-label="${sayHTML('trains.thisYear')}">${money(train.revenueYear)}</td>
        <td class="num ${last && last.revenue < last.maint ? 'loss' : ''}" data-label="${sayHTML('trains.upkeep')}">${money(-cost)}</td>
        <td class="num" data-label="${sayHTML('trains.age')}">${sayHTML('train.age', { years: age })}</td></tr>`;
    }).join('');
    const sheet = openModal(`${masthead(sayHTML('trains.kicker'), sayHTML('trains.title'), fmtDate(game))}
      ${rows ? `${filterBarHTML()}
        <table class="report train-list"><thead><tr>${['trainAndRoute', 'thisYear', 'upkeep', 'age'].map(head => `<th>${sayHTML(`trains.${head}`)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
        ${noneHTML()}
        <p class="fin-note"><i>${sayHTML('trains.inRed')}</i></p>`
        : `<p class="dek">${sayHTML('trains.none')}</p>`}
      ${game.priority ? `<p class="priority-note"><b>${sayHTML('trains.priority')}</b><span>${priorityLine(game.priority)}</span></p>` : ''}
      <button class="btn ghost" data-close>${sayHTML('common.close')}</button>`, 'paper trains-sheet', { help: 'trains/list' });
    if (rows) wireFilterBar(sheet, game);
  }

  // retiring is for good: ask first
  function confirmRetire(train) {
    const sheet = openModal(`${masthead(sayHTML('trains.kicker'), sayHTML('trains.retireTitle'), fmtDate(game))}
      <p class="dek">${sayHTML('trains.retireText', { train: train.name })}</p>
      <div class="fin-actions"><button class="btn danger" data-confirm-retire>${sayHTML('trains.retire', { train: train.name })}</button><button class="btn ghost" data-close>${sayHTML('trains.keep')}</button></div>`, 'paper', { help: 'trains/retiring' });
    sheet.querySelector('[data-confirm-retire]').onclick = () => {
      retireTrain(game, train);
      if (uiState.following === train.id) uiState.following = null;
      closeModal(); uiState.selected = null; uiState.dirty = true;
      toast(say('trains.retired', { train: train.name }));
    };
  }

  return { openTrainList, confirmRetire };
}
