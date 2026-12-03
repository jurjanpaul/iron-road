// The Trains pop-up (every train, drawn, with its route, earnings and upkeep: a train's name or picture, or a
// station on its route, brings it into focus; each with its Change route & cars button), and retiring a train, which asks first.
import { MONTHS, trainMaintenance, retireTrain } from '../game.js';
import { trainArt } from '../render/carart.js';
import { money, esc } from './common.js';
import { CARGO } from '../economy.js';

export function createTrains({ game, st, openModal, closeModal, toast, places, trainStatus }) {
  const { routeLine } = places;
  // The Trains pop-up: every train with its route, what it earns and what it costs; a train's name or a
  // station on its route brings it into focus (and closes the pop-up).
  function openTrainList() {
    const rows = game.trains.map(t => {
      const cost = trainMaintenance(game, t), age = game.date.year - t.built, last = t.lastYear;
      return `<tr data-row><td><button class="link train-name" data-train="${t.id}">${esc(t.name)}</button>
          <div class="train-pic" data-train="${t.id}">${trainArt(t.loco, t.cars, t.cargo)}</div>
          ${t.stops.length ? `<p class="route-line">${routeLine(t)}</p>` : ''}<small>${trainStatus(t)}</small>
          <p class="list-edit"><button class="btn small brass" data-edit="${t.id}">Change route &amp; cars</button></p></td>
        <td class="num" data-label="This year">${money(t.revenueYear)}</td>
        <td class="num ${last && last.revenue < last.maint ? 'loss' : ''}" data-label="Upkeep a year">${money(-cost)}</td>
        <td class="num" data-label="Age">${age} yr${age === 1 ? '' : 's'}</td></tr>`;
    }).join('');
    openModal(`<div class="masthead"><span>Rolling stock</span><h1>Trains</h1><span>${MONTHS[game.date.month]} ${game.date.year}</span></div><div class="rule"></div>
      ${rows ? `<table class="report train-list"><thead><tr><th>Train &amp; route</th><th>This year</th><th>Upkeep a year</th><th>Age</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="fin-note"><i>Upkeep in red: last year this train cost more to keep than it earned.</i></p>`
        : '<p class="dek">No trains yet. Connect two stations, then Buy Train.</p>'}
      ${game.priority ? `<p class="priority-note"><b>Priority shipment</b><span>${CARGO[game.priority.cargo].name} from ${esc(game.stations[game.priority.from].name)} to ${esc(game.stations[game.priority.to].name)}: ${money(Math.round(game.priority.fee))} if delivered now${game.trains.some(t => t.priority) ? ` · on board ${game.trains.filter(t => t.priority).map(t => esc(t.name)).join(', ')}` : ''}</span></p>` : ''}
      <button class="btn ghost" data-close>Close</button>`, 'paper trains-sheet', { help: 'trains/list' });
  }

  // retiring is for good: ask first
  function confirmRetire(t) {
    const sheet = openModal(`<div class="masthead"><span>Rolling stock</span><h1>Retire?</h1><span>${MONTHS[game.date.month]} ${game.date.year}</span></div><div class="rule"></div>
      <p class="dek">${esc(t.name)} leaves service for good, with whatever it carries. Nothing is paid back for it, and it costs nothing more.</p>
      <div class="fin-actions"><button class="btn danger" data-confirm-retire>Retire ${esc(t.name)}</button><button class="btn ghost" data-close>Keep it</button></div>`, 'paper', { help: 'trains/retiring' });
    sheet.querySelector('[data-confirm-retire]').onclick = () => {
      retireTrain(game, t);
      if (st.following === t.id) st.following = null;
      closeModal(); st.selected = null; st.dirty = true;
      toast(`${t.name} retired`);
    };
  }

  return { openTrainList, confirmRetire };
}
