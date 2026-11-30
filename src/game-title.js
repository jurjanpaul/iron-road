// The game's title, set as on a Victorian bill (style.css .game-title): Magnate and Iron Road of the same width, "of
// the" in italic between rules, and on the right-hand rule an American 4-4-0 heading out. On the title screen, and small
// in the box at the top left of the game.
import { locoArt } from './render/locoart.js';
import { LOCOS } from './rules.js';

export const TITLE = 'Magnate of the Iron Road';

export const gameTitleHTML = (tag = 'h1', { engine = true } = {}) =>
  `<${tag} class="game-title" aria-label="${TITLE}"><span class="t-magnate">Magnate</span>`
  + `<span class="t-of"><span class="t-of-text">of the</span>${engine ? `<span class="t-engine" aria-hidden="true">${locoArt(LOCOS.find(l => l.id === 'american'), { moving: true })}</span>` : ''}</span>`
  + `<span class="t-road">Iron Road</span></${tag}>`;
