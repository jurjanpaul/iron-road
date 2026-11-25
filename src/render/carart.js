// Side views of the wagons, drawn at the scale of the engine pictures (locoart.js: rail at 70, 80 high), empty or
// with their load showing: lit windows with travellers, mail sacks in the van's door, cattle between the slats,
// a heap of coal, a stack of steel.
import { CARGO } from '../economy.js';
import { locoArt, locoLeft } from './locoart.js';

const RAIL = 70;
const f = n => (Math.round(n * 10) / 10).toString();
const INK = '#141210';

function wheels(w) {
  const r = 5.5, cy = RAIL - r;
  return [10, w - 10].map(cx => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${r}" fill="#2a2622" stroke="${INK}" stroke-width="1.4"/><circle cx="${f(cx)}" cy="${f(cy)}" r="1.4" fill="#c9a24a"/>`).join('');
}

// the frame under the body, with buffers at each end
function frame(w, y) {
  return `<rect x="2" y="${f(y)}" width="${f(w - 4)}" height="3.2" fill="#1a1816"/>`
    + `<rect x="0" y="${f(y - 0.6)}" width="3" height="4" rx="1" fill="#3a3430"/><rect x="${f(w - 3)}" y="${f(y - 0.6)}" width="3" height="4" rx="1" fill="#3a3430"/>`;
}

const roof = (w, top, color) => `<path d="M3 ${f(top + 3)} Q${f(w / 2)} ${f(top - 5)} ${f(w - 3)} ${f(top + 3)} Z" fill="${color}" stroke="${INK}" stroke-width="1"/>`;

const DRAW = {
  passengers: { w: 92, art(w, loaded) {
    const top = 32, bottom = 56;
    let s = roof(w, top, '#8d3a2e');
    s += `<rect x="3" y="${top}" width="${w - 6}" height="${bottom - top}" rx="2" fill="#6d2323" stroke="${INK}" stroke-width="1.2"/>`;
    s += `<rect x="3" y="${bottom - 5}" width="${w - 6}" height="1.2" fill="#c9a24a"/>`;
    const n = 6, gap = (w - 12) / n;
    let load = '';
    for (let k = 0; k < n; k++) {
      const x = 7.5 + k * gap, y = top + 5;
      s += `<rect x="${f(x)}" y="${y}" width="${f(gap - 4)}" height="9" rx="1.5" fill="${loaded ? '#f2d48a' : '#2b2a30'}" stroke="#3a1616" stroke-width="0.8"/>`;
      if (loaded) load += `<circle cx="${f(x + (gap - 4) / 2)}" cy="${y + 5}" r="2.3" fill="#3a2a22"/><rect x="${f(x + (gap - 4) / 2 - 3)}" y="${y + 6.8}" width="6" height="2.2" rx="1" fill="#3a2a22"/>`;
      else s += `<line x1="${f(x + 1.5)}" y1="${y + 7}" x2="${f(x + 5)}" y2="${y + 2}" stroke="#ffffff" stroke-width="0.8" opacity="0.25"/>`;
    }
    return s + (loaded ? `<g class="load">${load}</g>` : '');
  } },
  mail: { w: 76, art(w, loaded) {
    const top = 32, bottom = 56, dx = w / 2 - 9;
    let s = roof(w, top, '#3a6a5c');
    s += `<rect x="3" y="${top}" width="${w - 6}" height="${bottom - top}" rx="2" fill="#23493f" stroke="${INK}" stroke-width="1.2"/>`;
    for (const x of [8, w - 16]) s += `<rect x="${x}" y="${top + 5}" width="8" height="6" rx="1" fill="#2b2a30" stroke="#122a24" stroke-width="0.7"/>`;
    s += `<rect x="3" y="${bottom - 5}" width="${w - 6}" height="1.2" fill="#c9a24a"/>`;
    s += `<rect x="${f(dx)}" y="${top + 3}" width="18" height="${bottom - top - 5}" fill="#151412"/>`; // the open sliding door
    if (loaded) {
      let sacks = '';
      for (const [x, y, r] of [[dx + 4.5, bottom - 6, 4], [dx + 13, bottom - 6, 4.2], [dx + 8.5, bottom - 12.5, 3.8], [dx + 14, bottom - 15, 3]]) sacks += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${r}" ry="${f(r * 0.85)}" fill="#d8c9a3" stroke="#7a6a48" stroke-width="0.7"/>`;
      s += `<g class="load">${sacks}</g>`;
    }
    return s + `<rect x="${f(dx + 18)}" y="${top + 2}" width="6" height="${bottom - top - 3}" fill="#2f5d50" stroke="${INK}" stroke-width="0.7"/>`;
  } },
  livestock: { w: 72, art(w, loaded) {
    const top = 34, bottom = 56;
    let s = roof(w, top - 1, '#936640');
    s += `<rect x="3" y="${top}" width="${w - 6}" height="${bottom - top}" fill="#2a1e14"/>`;
    if (loaded) {
      let cows = '';
      for (const [x, c] of [[13, '#d9a066'], [30, '#f4efe4'], [47, '#c8874a'], [61, '#efe6d2']]) cows += `<ellipse cx="${x}" cy="${top + 13}" rx="8" ry="6.5" fill="${c}"/><circle cx="${x + 5.5}" cy="${top + 6.5}" r="3.6" fill="${c}"/><circle cx="${x + 6.5}" cy="${top + 5.8}" r="0.8" fill="#2a1e14"/>`;
      s += `<g class="load">${cows}</g>`;
    }
    for (let x = 3; x <= w - 5; x += 11) s += `<rect x="${f(x)}" y="${top}" width="2.6" height="${bottom - top}" fill="#7a5230" stroke="#4a3018" stroke-width="0.6"/>`;
    return s + `<rect x="3" y="${top}" width="${w - 6}" height="${bottom - top}" rx="1.5" fill="none" stroke="${INK}" stroke-width="1.2"/>`
      + `<rect x="3" y="${top + 9}" width="${w - 6}" height="2.4" fill="#7a5230" stroke="#4a3018" stroke-width="0.6"/>`;
  } },
  coal: { w: 62, art(w, loaded) {
    const top = 40, bottom = 56;
    let s = '';
    if (loaded) {
      let heap = `<path d="M5 ${top + 1} Q12 ${top - 9} 20 ${top - 5} Q30 ${top - 12} 40 ${top - 6} Q50 ${top - 10} ${w - 5} ${top + 1} Z" fill="#101010"/>`;
      for (const [x, y] of [[14, top - 3], [24, top - 6], [33, top - 4], [44, top - 5], [50, top - 2]]) heap += `<circle cx="${x}" cy="${y}" r="1.1" fill="#6a6a6e"/>`;
      s += `<g class="load">${heap}</g>`;
    }
    s += `<rect x="3" y="${top}" width="${w - 6}" height="${bottom - top}" rx="1.5" fill="#2c2c2e" stroke="${INK}" stroke-width="1.2"/>`;
    for (const x of [w / 3, (2 * w) / 3]) s += `<rect x="${f(x - 1)}" y="${top}" width="2" height="${bottom - top}" fill="#55565a"/>`;
    return s + `<rect x="2" y="${top - 1.5}" width="${w - 4}" height="2.2" fill="#1a1816"/>`;
  } },
  steel: { w: 80, art(w, loaded) {
    const deck = 52;
    let s = `<rect x="3" y="${deck}" width="${w - 6}" height="5" fill="#3e4247" stroke="${INK}" stroke-width="1"/>`;
    for (const x of [6, w - 9]) s += `<rect x="${x}" y="${deck - 9}" width="3" height="9" fill="#2a2d31"/>`; // stakes
    if (loaded) {
      let stack = '';
      for (const [k, inset] of [[0, 9], [1, 11], [2, 14]]) stack += `<rect x="${inset}" y="${deck - 4.4 * (k + 1)}" width="${w - 2 * inset}" height="4" fill="#9aa8b6" stroke="#4a5866" stroke-width="0.7"/><line x1="${inset}" y1="${f(deck - 4.4 * (k + 1) + 2)}" x2="${w - inset}" y2="${f(deck - 4.4 * (k + 1) + 2)}" stroke="#5d7286" stroke-width="0.6"/>`;
      s += `<g class="load">${stack}</g>`;
    }
    return s;
  } },
};

export function carArt(type, loaded) {
  const d = DRAW[type], w = d.w;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 80" role="img" aria-label="${CARGO[type].name}, ${loaded ? 'loaded' : 'empty'}">`
    + `<rect x="0" y="${RAIL}" width="${w}" height="2.4" fill="#8b8f93"/><rect x="0" y="${RAIL + 2.4}" width="${w}" height="2" fill="#3a3430" opacity="0.6"/>`
    + wheels(w) + frame(w, RAIL - 13) + d.art(w, loaded) + '</svg>';
}

// The whole train in one picture, heading right: the last wagon on the left, the first one coupled on behind
// the engine (its picture cropped to start at the back of its tender). Each part keeps its own label.
const GAP = 2;
const place = (svg, x, w, viewBox) => svg.replace(/^<svg xmlns="[^"]+" viewBox="[^"]+"/, `<svg x="${f(x)}" y="0" width="${f(w)}" height="80" viewBox="${viewBox}"`);

export function trainArt(loco, cars, cargo) {
  let x = 0, s = '';
  for (let k = cars.length - 1; k >= 0; k--) {
    const w = DRAW[cars[k]].w;
    s += place(carArt(cars[k], !!cargo[k]), x, w, `0 0 ${w} 80`);
    x += w + GAP;
    s += `<rect x="${f(x - GAP - 1)}" y="${RAIL - 12.4}" width="${GAP + 2}" height="1.6" fill="#1a1816"/>`; // the coupling
  }
  const left = locoLeft(loco), lw = 200 - left;
  s += place(locoArt(loco), x, lw, `${f(left)} 0 ${f(lw)} 80`);
  x += lw;
  const names = cars.map(c => CARGO[c].name);
  const label = names.length ? `${loco.name} with ${names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0]}` : loco.name;
  const rail = `<rect x="0" y="${RAIL}" width="${f(x)}" height="2.4" fill="#8b8f93"/><rect x="0" y="${RAIL + 2.4}" width="${f(x)}" height="2" fill="#3a3430" opacity="0.6"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="train-art" viewBox="0 0 ${f(x)} 80" style="width:${f(x * 0.42)}px" role="img" aria-label="${label}">${rail}${s}</svg>`;
}
