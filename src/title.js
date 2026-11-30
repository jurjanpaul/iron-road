// The title screen. Choosing a map, its name or the company only records the choice:
// the land is surveyed (the map generated) once the player clicks Begin.
import { SCENARIOS } from './game.js';
import { savesHTML, wireSaves, hasSaves } from './saves-ui.js';
import { esc } from './format.js';
import { suggestCompany } from './names.js';
import { introArt } from './intro-art.js';
import { openHelp } from './ui/help.js';
import { crashText, dismissCrash } from './diag.js';

const MAP_ORDER = ['gb', 'us', 'eu', 'nl']; // Great Britain, the default, on the left

export function showTitle({ map = 'gb', company, crash, onBegin, onLoad }) {
  const modal = document.getElementById('modal');
  const choice = { map, company, crash }; // company: only what the player typed; crash: the last game's crash log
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
      <h1 class="game-title" aria-label="Magnate of the Iron Road"><span class="t-magnate">Magnate</span><span class="t-of">of the</span><span class="t-road">Iron Road</span></h1>
      <p>The age of steam is dawning. You have <b>${sc.currency}1,000,000</b> in capital, half of it borrowed. Connect the towns, haul their mail and passengers, carry coal to the mills and livestock to the cities. <button class="help-x title-help" data-help-here aria-label="Help" title="Help">?</button></p>
      <fieldset class="maps"><legend>Map</legend>${MAP_ORDER.map(id => SCENARIOS[id]).map(s => `<label class="map-option" data-map="${s.id}">
        <input type="radio" name="map" value="${s.id}" ${s.id === choice.map ? 'checked' : ''}><span><b>${s.name}</b><small>${s.blurb}</small></span></label>`).join('')}</fieldset>
      <label class="company-field">Company <input id="company" value="${esc(choice.company ?? suggested[choice.map])}" maxlength="60" spellcheck="false"></label>
      <ol>
        <li>Choose the <b>Station</b> tool and build in a busy town.</li>
        <li><b>Lay Track</b> from it to a neighbouring town and build a second station on your line.</li>
        <li><b>Buy a Train</b>, choose its cars and route, and watch the revenue roll in.</li>
      </ol>
      <button class="btn big" data-begin>Begin</button>
      ${choice.crash ? crashNote(choice.crash) : ''}
      ${hasSaves() ? `<h3 class="saves-title">Or continue a saved game</h3><div class="saves-slot">${savesHTML()}</div>` : ''}</div></div></div>`;
    modal.hidden = false;
    const sheet = modal.firstElementChild;
    const company = sheet.querySelector('#company');
    // a typed name is kept; the suggested one follows the map
    company.addEventListener('input', () => (choice.company = company.value.trim() || undefined));
    // picking a map changes only what depends on it, in place: nothing else moves
    sheet.querySelectorAll('input[name=map]').forEach(r => (r.onchange = () => {
      choice.map = r.value;
      if (!choice.company) company.value = suggested[choice.map];
    }));
    sheet.querySelector('[data-help-here]').onclick = () => openHelp('introduction');
    sheet.querySelector('[data-begin]').onclick = () => {
      close();
      // each new game varies its map a little: town sizes and industry (see maps/real.js)
      onBegin({ map: choice.map, vary: Math.random().toString(36).slice(2, 8), company: choice.company ?? suggested[choice.map] });
    };
    wireSaves(sheet, { onLoad: g => { close(); onLoad(g); }, warn });
    const note = sheet.querySelector('.crash-note');
    if (note) {
      note.querySelector('[data-crash-show]').onclick = () => { note.classList.add('open'); note.querySelector('textarea').select(); };
      note.querySelector('[data-crash-copy]').onclick = async () => {
        const ta = note.querySelector('textarea');
        try { await navigator.clipboard.writeText(ta.value); note.querySelector('[data-crash-copy]').textContent = 'Copied'; } catch { ta.select(); }
      };
      note.querySelector('[data-crash-dismiss]').onclick = () => { dismissCrash(); choice.crash = null; note.remove(); };
    }
  }
  render();
}

// The last game's page was killed (a phone's browser does that when memory runs out): say so, and offer its crash log
// (see diag.js), to read and to send.
function crashNote(l) {
  const last = l.entries.at(-1) ?? {};
  const when = new Date(last.t ?? l.started).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return `<div class="crash-note"><p><b>The last game ended unexpectedly</b> (${esc(when)}${last.map ? `, ${esc(last.map)} ${esc(last.date ?? '')}` : ''}).
      Its crash log may show why; sending it helps to fix this.</p>
    <div class="crash-actions"><button class="btn small" data-crash-show>Show the crash log</button><button class="btn ghost small" data-crash-copy>Copy</button><button class="btn ghost small" data-crash-dismiss>Dismiss</button></div>
    <textarea readonly rows="10" spellcheck="false">${esc(crashText(l))}</textarea></div>`;
}
