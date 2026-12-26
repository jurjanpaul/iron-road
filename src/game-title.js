// The game's title, set as on a Victorian bill (style.css .game-title): Magnate and "the Iron Road" of the same width,
// "of" in bold italic between rules, and on the right-hand rule an American 4-4-0 heading out, its front where the d of
// Road ends. On the title screen, and small in the box at the top left of the game.
import { locoArt } from './render/locoart.js';
import { LOCOS } from './rules.js';
import { sayHTML } from './lang/index.js';

export const gameTitleHTML = (tag = 'h1', { engine = true } = {}) =>
  `<${tag} class="game-title" aria-label="${sayHTML('name.full')}"><span class="t-magnate">${sayHTML('name.first')}</span>`
  + `<span class="t-of"><span class="t-of-text">${sayHTML('name.of')}</span>${engine ? `<span class="t-track" aria-hidden="true"><span class="t-track-measure">${sayHTML('name.last')}</span><span class="t-engine">${locoArt(LOCOS.find(loco => loco.id === 'american'), { moving: true, rail: false })}</span></span>` : ''}</span>`
  + `<span class="t-road">${sayHTML('name.last')}</span></${tag}>`;
