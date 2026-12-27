// The title screen. Choosing a map, its name or the company only records the choice:
// the land is surveyed (the map generated) once the player clicks Begin.
import { SCENARIOS } from './game.js';
import { savesHTML, wireSaves, hasSaves } from './saves-ui.js';
import { esc } from './format.js';
import { sayHTML, spoken } from './lang/index.js';
import { suggestCompany } from './names.js';
import { languagesHTML, wireLanguages } from './page-language.js';
import { introArt } from './intro-art.js';
import { openHelp } from './ui/help.js';
import { gameTitleHTML } from './game-title.js';
import { OUTLINES } from './maps/outlines.js';

// the map's own outline, softly behind the right of its option (part of it: it is larger than the option)
const outline = id => { const shape = OUTLINES[id]; return shape ? `<span class="map-art" aria-hidden="true"><svg class="map-outline" viewBox="0 0 ${shape.w} ${shape.h}" aria-hidden="true"><filter id="soft-${id}"><feGaussianBlur stdDeviation="0.55"/></filter><path d="${shape.d}" filter="url(#soft-${id})"/></svg></span>` : ''; };

const MAP_ORDER = ['gb', 'us', 'eu', 'nl']; // Great Britain, the default, on the left
const capitalOf = id => spoken().money(1000000, SCENARIOS[id].currency); // the starting capital, in the map's currency

export function showTitle({ map = 'gb', company, onBegin, onLoad }) {
  const modal = document.getElementById('modal');
  const choice = { map, company }; // company: only what the player typed
  const suggested = Object.fromEntries(MAP_ORDER.map(id => [id, suggestCompany(id)])); // one random name for each map
  const close = () => { modal.hidden = true; modal.innerHTML = ''; };
  const warn = msg => {
    const el = document.getElementById('toast');
    el.textContent = msg; el.className = 'show warn';
    setTimeout(() => (el.className = ''), 2600);
  };

  function render() {
    // (no × here: there is no game yet to go back to; it scrolls, as every dialog does)
    modal.innerHTML = `<div class="sheet paper intro-sheet"><div class="sheet-body"><div class="intro">
      ${languagesHTML()}
      <div class="intro-art">${introArt()}</div>
      <p class="kicker">${sayHTML('title.tribute')}</p>
      ${gameTitleHTML()}
      <p>${sayHTML('title.lead', { capital: capitalOf(choice.map) })} <button class="help-x title-help" data-help-here aria-label="${sayHTML('title.help')}" title="${sayHTML('title.help')}">?</button></p>
      <fieldset class="maps"><legend>${sayHTML('title.maps')}</legend>${MAP_ORDER.map(id => SCENARIOS[id]).map(option => `<label class="map-option" data-map="${option.id}">
        <input type="radio" name="map" value="${option.id}" ${option.id === choice.map ? 'checked' : ''}><span><b>${sayHTML(`maps.${option.id}.name`)}, ${option.startYear}</b><small>${sayHTML(`maps.${option.id}.blurb`)}</small></span>${outline(option.id)}</label>`).join('')}</fieldset>
      <label class="company-field">${sayHTML('title.company')} <input id="company" value="${esc(choice.company ?? suggested[choice.map])}" maxlength="60" spellcheck="false"></label>
      <ol>
        <li>${sayHTML('title.stepStation')}</li>
        <li>${sayHTML('title.stepTrack')}</li>
        <li>${sayHTML('title.stepTrain')}</li>
      </ol>
      <button class="btn big" data-begin>${sayHTML('title.begin')}</button>
      ${hasSaves() ? `<h3 class="saves-title">${sayHTML('title.orContinue')}</h3><div class="saves-slot">${savesHTML()}</div>` : ''}</div></div></div>`;
    modal.hidden = false;
    const sheet = modal.firstElementChild;
    const [company, capital] = [sheet.querySelector('#company'), sheet.querySelector('[data-capital]')];
    // a typed name is kept; the suggested one follows the map
    company.addEventListener('input', () => (choice.company = company.value.trim() || undefined));
    // picking a map changes only what depends on it, in place: nothing else moves (the capital in its currency, the
    // suggested name)
    sheet.querySelectorAll('input[name=map]').forEach(radio => (radio.onchange = () => {
      choice.map = radio.value;
      capital.textContent = capitalOf(choice.map);
      if (!choice.company) company.value = suggested[choice.map];
    }));
    // another language: the same screen again, the choices kept (but for a suggested name that follows the language)
    wireLanguages(sheet, () => { suggested.eu = suggestCompany('eu'); render(); modal.querySelector('.languages [aria-current]').focus(); });
    sheet.querySelector('[data-help-here]').onclick = () => openHelp('introduction');
    sheet.querySelector('[data-begin]').onclick = () => {
      close();
      // each new game varies its map a little: town sizes and industry (see maps/real.js)
      onBegin({ map: choice.map, vary: window.__vary ?? Math.random().toString(36).slice(2, 8), company: choice.company ?? suggested[choice.map] }); // (__vary: a test's fixed map)
    };
    wireSaves(sheet, { onLoad: game => { close(); onLoad(game); }, warn });
  }
  render();
}
