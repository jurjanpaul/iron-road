// The title screen. Choosing a map, its name or the company only records the choice:
// the land is surveyed (the map generated) once the player clicks Begin.
import { SCENARIOS, DEFAULT_COMPANY } from './game.js';
import { savesHTML, wireSaves, hasSaves, esc } from './saves-ui.js';

const MAP_ORDER = ['gb', 'us']; // Great Britain, the default, on the left

export function showTitle({ map = 'gb', seed = 'eastern-seaboard', company, onBegin, onLoad }) {
  const modal = document.getElementById('modal');
  const choice = { map, seed, company }; // company: only what the player typed
  const close = () => { modal.hidden = true; modal.innerHTML = ''; };
  const warn = msg => {
    const el = document.getElementById('toast');
    el.textContent = msg; el.className = 'show warn';
    setTimeout(() => (el.className = ''), 2600);
  };

  function render() {
    const sc = SCENARIOS[choice.map];
    // (no × here: there is no game yet to go back to; it scrolls, as every dialog does)
    modal.innerHTML = `<div class="sheet paper intro-sheet"><div class="sheet-body"><div class="intro">
      <p class="kicker">A tribute to Sid Meier’s Railroad Tycoon (1990)</p>
      <h1>Iron Horse</h1><p class="year">— 1830 —</p>
      <p>The age of steam is dawning. You have <b>${sc.currency}1,000,000</b> in capital, half of it borrowed. Connect the towns, haul their mail and passengers, carry coal to the mills and livestock to the cities.</p>
      <div class="maps">${MAP_ORDER.map(id => SCENARIOS[id]).map(s => `<button class="map-card ${s.id === choice.map ? 'on' : ''}" data-map="${s.id}"><b>${s.name}</b><small>${s.blurb}</small></button>`).join('')}</div>
      <label class="company-field">Company <input id="company" value="${esc(choice.company ?? DEFAULT_COMPANY[choice.map])}" maxlength="60" spellcheck="false"></label>
      ${choice.map === 'us' ? `<div class="seed"><label>Map <input id="seed" value="${esc(choice.seed)}" spellcheck="false"></label><button class="btn ghost" id="reroll">New map</button></div>` : '<div class="seed"></div>'}
      <ol><li>Choose the <b>Station</b> tool and build in a busy town.</li><li><b>Lay Track</b> from it to a neighbouring town and build a second station on your line.</li><li><b>Buy a Train</b>, choose its cars and route, and watch the revenue roll in.</li></ol>
      <button class="btn big" data-begin>Begin</button>
      ${hasSaves() ? `<h3 class="saves-title">Or continue a saved game</h3><div class="saves-slot">${savesHTML()}</div>` : ''}</div></div></div>`;
    modal.hidden = false;
    const sheet = modal.firstElementChild;
    const company = sheet.querySelector('#company'), seedInput = sheet.querySelector('#seed');
    // a typed name is kept; the suggested one follows the map
    company.addEventListener('input', () => (choice.company = company.value.trim() || undefined));
    seedInput?.addEventListener('input', () => (choice.seed = seedInput.value.trim() || 'rails'));
    sheet.querySelectorAll('[data-map]').forEach(b => (b.onclick = () => { choice.map = b.dataset.map; render(); }));
    sheet.querySelector('#reroll')?.addEventListener('click', () => { choice.seed = Math.random().toString(36).slice(2, 7); seedInput.value = choice.seed; });
    sheet.querySelector('[data-begin]').onclick = () => {
      close();
      onBegin({ map: choice.map, seed: choice.map === 'us' ? choice.seed : undefined, company: choice.company });
    };
    wireSaves(sheet, { onLoad: g => { close(); onLoad(g); }, warn });
  }
  render();
}
