// The title screen. Choosing a map, its name or the company only records the choice:
// the land is surveyed (the map generated) once the player clicks Begin.
import { SCENARIOS } from './game.js';
import { savesHTML, wireSaves, hasSaves, esc } from './saves-ui.js';
import { suggestCompany } from './names.js';
import { introArt } from './intro-art.js';

const MAP_ORDER = ['gb', 'us']; // Great Britain, the default, on the left

export function showTitle({ map = 'gb', seed = 'eastern-seaboard', company, onBegin, onLoad }) {
  const modal = document.getElementById('modal');
  const choice = { map, seed, company }; // company: only what the player typed
  const suggested = Object.fromEntries(MAP_ORDER.map(id => [id, suggestCompany(id)])); // one random name for each map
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
      <div class="intro-art">${introArt()}</div>
      <p class="kicker">A tribute to Sid Meier’s Railroad Tycoon (1990)</p>
      <h1>Iron Horse</h1><p class="year">— 1830 —</p>
      <p>The age of steam is dawning. You have <b>${sc.currency}1,000,000</b> in capital, half of it borrowed. Connect the towns, haul their mail and passengers, carry coal to the mills and livestock to the cities.</p>
      <fieldset class="maps"><legend>Map</legend>${MAP_ORDER.map(id => SCENARIOS[id]).map(s => `<label class="map-option" data-map="${s.id}">
        <input type="radio" name="map" value="${s.id}" ${s.id === choice.map ? 'checked' : ''}><span><b>${s.name}</b><small>${s.blurb}</small></span></label>`).join('')}</fieldset>
      <label class="company-field">Company <input id="company" value="${esc(choice.company ?? suggested[choice.map])}" maxlength="60" spellcheck="false"></label>
      <div class="seed ${choice.map === 'us' ? '' : 'off'}"><label>Map name <input id="seed" value="${esc(choice.seed)}" spellcheck="false" ${choice.map === 'us' ? '' : 'disabled'}></label><button class="btn ghost" id="reroll" ${choice.map === 'us' ? '' : 'disabled'}>New map</button>
        <small>For the Eastern United States: the same name makes the same map.</small></div>
      <ol><li>Choose the <b>Station</b> tool and build in a busy town.</li><li><b>Lay Track</b> from it to a neighbouring town and build a second station on your line.</li><li><b>Buy a Train</b>, choose its cars and route, and watch the revenue roll in.</li></ol>
      <button class="btn big" data-begin>Begin</button>
      ${hasSaves() ? `<h3 class="saves-title">Or continue a saved game</h3><div class="saves-slot">${savesHTML()}</div>` : ''}</div></div></div>`;
    modal.hidden = false;
    const sheet = modal.firstElementChild;
    const company = sheet.querySelector('#company'), seedInput = sheet.querySelector('#seed');
    // a typed name is kept; the suggested one follows the map
    company.addEventListener('input', () => (choice.company = company.value.trim() || undefined));
    seedInput?.addEventListener('input', () => (choice.seed = seedInput.value.trim() || 'rails'));
    // picking a map changes only what depends on it, in place: nothing else moves
    const seedRow = sheet.querySelector('.seed');
    sheet.querySelectorAll('input[name=map]').forEach(r => (r.onchange = () => {
      choice.map = r.value;
      if (!choice.company) company.value = suggested[choice.map];
      seedRow.classList.toggle('off', choice.map !== 'us');
      for (const el of seedRow.querySelectorAll('input, button')) el.disabled = choice.map !== 'us';
    }));
    sheet.querySelector('#reroll')?.addEventListener('click', () => { choice.seed = Math.random().toString(36).slice(2, 7); seedInput.value = choice.seed; });
    sheet.querySelector('[data-begin]').onclick = () => {
      close();
      onBegin({ map: choice.map, seed: choice.map === 'us' ? choice.seed : undefined, company: choice.company ?? suggested[choice.map] });
    };
    wireSaves(sheet, { onLoad: g => { close(); onLoad(g); }, warn });
  }
  render();
}
