// Side views of the wagons, drawn at the scale of the engine pictures (locoart.js: rail at 70, 80 high), empty or
// with their load showing: lit windows with travellers, mail sacks in the van's door, cattle between the slats,
// a heap of coal, a stack of steel.
import { CARGO } from '../economy.js';
import { locoArt, locoLeft } from './locoart.js';

const RAIL = 70;
const fmt = n => (Math.round(n * 10) / 10).toString();
const INK = '#141210';

function wheels(w) {
  const r = 5.5, cy = RAIL - r;
  return [10, w - 10].map(cx => `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${r}" fill="#2a2622" stroke="${INK}" stroke-width="1.4"/><circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="1.4" fill="#c9a24a"/>`).join('');
}

// the frame under the body, with buffers at each end
function frame(w, y) {
  return `<rect x="2" y="${fmt(y)}" width="${fmt(w - 4)}" height="3.2" fill="#1a1816"/>`
    + `<rect x="0" y="${fmt(y - 0.6)}" width="3" height="4" rx="1" fill="#3a3430"/><rect x="${fmt(w - 3)}" y="${fmt(y - 0.6)}" width="3" height="4" rx="1" fill="#3a3430"/>`;
}

const roof = (w, top, color) => `<path d="M3 ${fmt(top + 3)} Q${fmt(w / 2)} ${fmt(top - 5)} ${fmt(w - 3)} ${fmt(top + 3)} Z" fill="${color}" stroke="${INK}" stroke-width="1"/>`;

const DRAW = {
  passengers: { w: 92, art(w, loaded) {
    const top = 32, bottom = 56;
    let svg = roof(w, top, '#8d3a2e');
    svg += `<rect x="3" y="${top}" width="${w - 6}" height="${bottom - top}" rx="2" fill="#6d2323" stroke="${INK}" stroke-width="1.2"/>`;
    svg += `<rect x="3" y="${bottom - 5}" width="${w - 6}" height="1.2" fill="#c9a24a"/>`;
    const n = 6, gap = (w - 12) / n;
    let load = '';
    for (let k = 0; k < n; k++) {
      const x = 7.5 + k * gap, y = top + 5;
      svg += `<rect x="${fmt(x)}" y="${y}" width="${fmt(gap - 4)}" height="9" rx="1.5" fill="${loaded ? '#f2d48a' : '#2b2a30'}" stroke="#3a1616" stroke-width="0.8"/>`;
      if (loaded) load += `<circle cx="${fmt(x + (gap - 4) / 2)}" cy="${y + 5}" r="2.3" fill="#3a2a22"/><rect x="${fmt(x + (gap - 4) / 2 - 3)}" y="${y + 6.8}" width="6" height="2.2" rx="1" fill="#3a2a22"/>`;
      else svg += `<line x1="${fmt(x + 1.5)}" y1="${y + 7}" x2="${fmt(x + 5)}" y2="${y + 2}" stroke="#ffffff" stroke-width="0.8" opacity="0.25"/>`;
    }
    return svg + (loaded ? `<g class="load">${load}</g>` : '');
  } },
  mail: { w: 76, art(w, loaded) {
    const top = 32, bottom = 56, dx = w / 2 - 9;
    let svg = roof(w, top, '#3a6a5c');
    svg += `<rect x="3" y="${top}" width="${w - 6}" height="${bottom - top}" rx="2" fill="#23493f" stroke="${INK}" stroke-width="1.2"/>`;
    for (const x of [8, w - 16]) svg += `<rect x="${x}" y="${top + 5}" width="8" height="6" rx="1" fill="#2b2a30" stroke="#122a24" stroke-width="0.7"/>`;
    svg += `<rect x="3" y="${bottom - 5}" width="${w - 6}" height="1.2" fill="#c9a24a"/>`;
    svg += `<rect x="${fmt(dx)}" y="${top + 3}" width="18" height="${bottom - top - 5}" fill="#151412"/>`; // the open sliding door
    if (loaded) {
      let sacks = '';
      for (const [x, y, r] of [[dx + 4.5, bottom - 6, 4], [dx + 13, bottom - 6, 4.2], [dx + 8.5, bottom - 12.5, 3.8], [dx + 14, bottom - 15, 3]]) sacks += `<ellipse cx="${fmt(x)}" cy="${fmt(y)}" rx="${r}" ry="${fmt(r * 0.85)}" fill="#d8c9a3" stroke="#7a6a48" stroke-width="0.7"/>`;
      svg += `<g class="load">${sacks}</g>`;
    }
    return svg + `<rect x="${fmt(dx + 18)}" y="${top + 2}" width="6" height="${bottom - top - 3}" fill="#2f5d50" stroke="${INK}" stroke-width="0.7"/>`;
  } },
  livestock: { w: 72, art(w, loaded) {
    const top = 34, bottom = 56;
    let svg = roof(w, top - 1, '#936640');
    svg += `<rect x="3" y="${top}" width="${w - 6}" height="${bottom - top}" fill="#2a1e14"/>`;
    if (loaded) {
      let cows = '';
      for (const [x, c] of [[13, '#d9a066'], [30, '#f4efe4'], [47, '#c8874a'], [61, '#efe6d2']]) cows += `<ellipse cx="${x}" cy="${top + 13}" rx="8" ry="6.5" fill="${c}"/><circle cx="${x + 5.5}" cy="${top + 6.5}" r="3.6" fill="${c}"/><circle cx="${x + 6.5}" cy="${top + 5.8}" r="0.8" fill="#2a1e14"/>`;
      svg += `<g class="load">${cows}</g>`;
    }
    for (let x = 3; x <= w - 5; x += 11) svg += `<rect x="${fmt(x)}" y="${top}" width="2.6" height="${bottom - top}" fill="#7a5230" stroke="#4a3018" stroke-width="0.6"/>`;
    return svg + `<rect x="3" y="${top}" width="${w - 6}" height="${bottom - top}" rx="1.5" fill="none" stroke="${INK}" stroke-width="1.2"/>`
      + `<rect x="3" y="${top + 9}" width="${w - 6}" height="2.4" fill="#7a5230" stroke="#4a3018" stroke-width="0.6"/>`;
  } },
  coal: { w: 62, art(w, loaded) {
    const top = 40, bottom = 56;
    let svg = '';
    if (loaded) {
      let heap = `<path d="M5 ${top + 1} Q12 ${top - 9} 20 ${top - 5} Q30 ${top - 12} 40 ${top - 6} Q50 ${top - 10} ${w - 5} ${top + 1} Z" fill="#101010"/>`;
      for (const [x, y] of [[14, top - 3], [24, top - 6], [33, top - 4], [44, top - 5], [50, top - 2]]) heap += `<circle cx="${x}" cy="${y}" r="1.1" fill="#6a6a6e"/>`;
      svg += `<g class="load">${heap}</g>`;
    }
    svg += `<rect x="3" y="${top}" width="${w - 6}" height="${bottom - top}" rx="1.5" fill="#2c2c2e" stroke="${INK}" stroke-width="1.2"/>`;
    for (const x of [w / 3, (2 * w) / 3]) svg += `<rect x="${fmt(x - 1)}" y="${top}" width="2" height="${bottom - top}" fill="#55565a"/>`;
    return svg + `<rect x="2" y="${top - 1.5}" width="${w - 4}" height="2.2" fill="#1a1816"/>`;
  } },
  steel: { w: 80, art(w, loaded) {
    const deck = 52;
    let svg = `<rect x="3" y="${deck}" width="${w - 6}" height="5" fill="#3e4247" stroke="${INK}" stroke-width="1"/>`;
    for (const x of [6, w - 9]) svg += `<rect x="${x}" y="${deck - 9}" width="3" height="9" fill="#2a2d31"/>`; // stakes
    if (loaded) {
      let stack = '';
      for (const [k, inset] of [[0, 9], [1, 11], [2, 14]]) stack += `<rect x="${inset}" y="${deck - 4.4 * (k + 1)}" width="${w - 2 * inset}" height="4" fill="#9aa8b6" stroke="#4a5866" stroke-width="0.7"/><line x1="${inset}" y1="${fmt(deck - 4.4 * (k + 1) + 2)}" x2="${w - inset}" y2="${fmt(deck - 4.4 * (k + 1) + 2)}" stroke="#5d7286" stroke-width="0.6"/>`;
      svg += `<g class="load">${stack}</g>`;
    }
    return svg;
  } },
};

// ---------- the wagons of the regions' economies, built on a few kinds ----------
// a box van, its sliding door open, the load showing inside when loaded
function van({ w = 74, body, roofColor, load, hatches = false }) {
  return { w, art(w, loaded) {
    const top = 32, bottom = 56, dx = w / 2 - 10;
    let svg = roof(w, top, roofColor);
    if (hatches) for (const x of [10, w - 16]) svg += `<rect x="${x}" y="${top - 3.4}" width="6" height="2.6" rx="0.8" fill="#d8d4cc" stroke="${INK}" stroke-width="0.6"/>`;
    svg += `<rect x="3" y="${top}" width="${w - 6}" height="${bottom - top}" rx="2" fill="${body}" stroke="${INK}" stroke-width="1.2"/>`;
    for (const x of [7, w - 11]) svg += `<line x1="${x}" y1="${top + 3}" x2="${x}" y2="${bottom - 2}" stroke="${INK}" stroke-width="0.6" opacity="0.5"/>`;
    svg += `<rect x="${fmt(dx)}" y="${top + 3}" width="20" height="${bottom - top - 5}" fill="#151412"/>`;
    if (loaded) svg += `<g class="load">${load(dx, bottom)}</g>`;
    return svg + `<rect x="${fmt(dx + 20)}" y="${top + 2}" width="6" height="${bottom - top - 3}" fill="${body}" stroke="${INK}" stroke-width="0.7"/>`;
  } };
}
// an open wagon, its load heaped above the sides
function open({ w = 62, body, load }) {
  return { w, art(w, loaded) {
    const top = 40, bottom = 56;
    let svg = loaded ? `<g class="load">${load(w, top)}</g>` : '';
    svg += `<rect x="3" y="${top}" width="${w - 6}" height="${bottom - top}" rx="1.5" fill="${body}" stroke="${INK}" stroke-width="1.2"/>`;
    for (const x of [w / 3, (2 * w) / 3]) svg += `<rect x="${fmt(x - 1)}" y="${top}" width="2" height="${bottom - top}" fill="#000" opacity="0.25"/>`;
    return svg + `<rect x="2" y="${top - 1.5}" width="${w - 4}" height="2.2" fill="#1a1816"/>`;
  } };
}
const heap = (w, top, color, speck) => `<path d="M5 ${top + 1} Q14 ${top - 10} 24 ${top - 6} Q34 ${top - 12} 44 ${top - 6} Q52 ${top - 9} ${w - 5} ${top + 1} Z" fill="${color}"/>`
  + [[14, top - 3], [24, top - 6], [33, top - 4], [44, top - 5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="${speck}"/>`).join('');
// a flat wagon with stakes, its load on the deck
function flat({ w = 76, deck = '#4a3a2c', load }) {
  return { w, art(w, loaded) {
    const y = 52;
    let svg = `<rect x="3" y="${y}" width="${w - 6}" height="5" fill="${deck}" stroke="${INK}" stroke-width="1"/>`;
    for (const x of [6, w - 9]) svg += `<rect x="${x}" y="${y - 12}" width="3" height="12" fill="#2a2420"/>`;
    return svg + (loaded ? `<g class="load">${load(w, y)}</g>` : '');
  } };
}
// a tank wagon: empty, its filling hatch stands open; loaded, it is shut and sealed
function tankWagon({ w = 70, color, band }) {
  return { w, art(w, loaded) {
    const cy = 44, r = 10;
    let svg = `<rect x="6" y="${cy - r}" width="${w - 12}" height="${2 * r}" rx="${r}" fill="${color}" stroke="${INK}" stroke-width="1.2"/>`;
    svg += `<rect x="6" y="${cy + 2}" width="${w - 12}" height="2.2" fill="${band}"/>`;
    svg += `<rect x="${fmt(w / 2 - 4)}" y="${cy - r - 4}" width="8" height="4" rx="1" fill="${color}" stroke="${INK}" stroke-width="0.8"/>`;
    svg += loaded ? `<g class="load"><rect x="${fmt(w / 2 - 5)}" y="${cy - r - 5.4}" width="10" height="2" rx="0.8" fill="${INK}"/><circle cx="${fmt(w / 2)}" cy="${cy - r - 6.4}" r="1.3" fill="#c9a24a"/></g>`
      : `<line x1="${fmt(w / 2 - 4)}" y1="${cy - r - 4}" x2="${fmt(w / 2 + 2)}" y2="${cy - r - 10}" stroke="${INK}" stroke-width="1.6"/>`;
    return svg + `<rect x="3" y="${cy + r - 1}" width="${w - 6}" height="3" fill="#2a2420"/>`;
  } };
}
const crates = (dx, bottom, color, line) => [[0, 0], [9.5, 0], [4.5, -8]].map(([x, y]) => `<rect x="${fmt(dx + 1 + x)}" y="${fmt(bottom - 10 + y)}" width="9" height="8" fill="${color}" stroke="${line}" stroke-width="0.7"/><line x1="${fmt(dx + 1 + x)}" y1="${fmt(bottom - 6 + y)}" x2="${fmt(dx + 10 + x)}" y2="${fmt(bottom - 6 + y)}" stroke="${line}" stroke-width="0.5"/>`).join('');
const casks = (dx, bottom, color) => [[5, -5], [14.5, -5], [9.8, -13.5]].map(([x, y]) => `<ellipse cx="${fmt(dx + x)}" cy="${fmt(bottom + y)}" rx="4.4" ry="4.2" fill="${color}" stroke="#2a1a0e" stroke-width="0.8"/><line x1="${fmt(dx + x - 4.4)}" y1="${fmt(bottom + y)}" x2="${fmt(dx + x + 4.4)}" y2="${fmt(bottom + y)}" stroke="#2a1a0e" stroke-width="0.6"/>`).join('');
const bales = (w, y, color, band, round = 1) => [[12, 0], [w / 2 - 6, 0], [w - 24, 0], [w / 3 - 2, -10], [(2 * w) / 3 - 8, -10]].map(([x, dy]) => `<rect x="${fmt(x)}" y="${fmt(y - 10 + dy)}" width="13" height="10" rx="${round}" fill="${color}" stroke="${band}" stroke-width="0.8"/><line x1="${fmt(x + 4.3)}" y1="${fmt(y - 10 + dy)}" x2="${fmt(x + 4.3)}" y2="${fmt(y + dy)}" stroke="${band}" stroke-width="0.8"/><line x1="${fmt(x + 8.6)}" y1="${fmt(y - 10 + dy)}" x2="${fmt(x + 8.6)}" y2="${fmt(y + dy)}" stroke="${band}" stroke-width="0.8"/>`).join('');

Object.assign(DRAW, {
  goods: van({ body: '#4a3d6e', roofColor: '#5f5288', load: (dx, b) => crates(dx, b, '#b98a52', '#5a3a1e') }),
  food: van({ body: '#e2ddd0', roofColor: '#c8c2b4', hatches: true, load: (dx, b) => crates(dx, b, '#9aa86a', '#4a5a2a') + `<circle cx="${fmt(dx + 10)}" cy="${b - 19.5}" r="3.2" fill="#e8c75a" stroke="#8a6a1a" stroke-width="0.6"/>` }),
  textiles: van({ body: '#6e2a4c', roofColor: '#8a3c62', load: (dx, b) => [['#c9a24a', 0], ['#3f6a8c', 1], ['#e8e2d0', 2], ['#9c3f6b', 3]].map(([c, k]) => `<rect x="${fmt(dx + 2 + k * 4.2)}" y="${b - 20}" width="3.6" height="18" rx="1.6" fill="${c}" stroke="#2a1a22" stroke-width="0.5"/>`).join('') }),
  paper: van({ body: '#55606c', roofColor: '#6c7884', load: (dx, b) => [[5, -5], [14.5, -5], [9.8, -14]].map(([x, y]) => `<circle cx="${fmt(dx + x)}" cy="${fmt(b + y)}" r="4.6" fill="#f4f0e6" stroke="#8a8478" stroke-width="0.7"/><circle cx="${fmt(dx + x)}" cy="${fmt(b + y)}" r="1.2" fill="#8a8478"/>`).join('') }),
  beer: van({ body: '#7a4a2a', roofColor: '#94603a', load: (dx, b) => casks(dx, b, '#b07a44') }),
  jenever: van({ body: '#3f4c58', roofColor: '#56646f', load: (dx, b) => [2, 7.5, 13].map(x => `<path d="M${fmt(dx + x)} ${b - 2} h5 v-9 q0 -3 -2 -3.5 v-2 h-1 v2 q-2 0.5 -2 3.5 Z" fill="#b8a07a" stroke="#5a4a32" stroke-width="0.6"/>`).join('') + [4.5, 10.5].map(x => `<path d="M${fmt(dx + x)} ${b - 16} h5 v-6 q0 -2.5 -2 -3 v-1.5 h-1 v1.5 q-2 0.5 -2 3 Z" fill="#a89070" stroke="#5a4a32" stroke-width="0.6"/>`).join('') }),
  hops: open({ body: '#556b2f', load: (w, top) => [10, 22, 34, 46].map(x => `<rect x="${x}" y="${top - 14}" width="9" height="15" rx="3" fill="#e2dcc8" stroke="#7a7258" stroke-width="0.7"/><line x1="${x + 1}" y1="${top - 9}" x2="${x + 8}" y2="${top - 9}" stroke="#6f8f3a" stroke-width="1"/>`).join('') }),
  salt: open({ body: '#5d6670', load: (w, top) => heap(w, top, '#f2f2ee', '#c8ccd0') }),
  // Chilean nitrate in its sacks, as it came off the ships; fertiliser in a covered van, sacks in the door
  nitrate: open({ body: '#6a5a44', load: (w, top) => [8, 19, 30, 41, 13.5, 24.5, 35.5].map((x, k) => `<rect x="${x}" y="${top - (k < 4 ? 6 : 12)}" width="10" height="6.5" rx="2.6" fill="#d8cfb4" stroke="#7a6e54" stroke-width="0.7"/>`).join('') }),
  fertiliser: van({ body: '#6a5a2e', roofColor: '#84723c', load: (dx, b) => [[1, -8], [10.5, -8], [5.7, -15.5]].map(([x, y]) => `<rect x="${fmt(dx + x)}" y="${fmt(b + y)}" width="9" height="7.5" rx="2.4" fill="#e2d8b8" stroke="#7a6e54" stroke-width="0.7"/><text x="${fmt(dx + x + 4.5)}" y="${fmt(b + y + 5.5)}" font-size="4" text-anchor="middle" fill="#5a4a2a" font-family="serif">P</text>`).join('') }),
  grain: open({ body: '#7a5a2a', load: (w, top) => heap(w, top, '#d9b24a', '#a8842a') }),
  peat: open({ body: '#4a3a28', load: (w, top) => [8, 18, 28, 38, 13, 23, 33].map((x, k) => `<rect x="${x}" y="${top - (k < 4 ? 5 : 10)}" width="9" height="5" fill="#2e2216" stroke="#5c4a34" stroke-width="0.6"/>`).join('') }),
  grapes: open({ body: '#6a4a2a', load: (w, top) => [12, 28, 44].map(x => `<path d="M${x - 6} ${top + 1} L${x - 5} ${top - 7} L${x + 5} ${top - 7} L${x + 6} ${top + 1} Z" fill="#a07a4a" stroke="#4a3018" stroke-width="0.7"/>` + [[-3, -8.5], [0, -10], [3, -8.5], [-1.5, -11.5], [1.5, -11.5]].map(([dx, dy]) => `<circle cx="${x + dx}" cy="${top + dy}" r="1.8" fill="#5c2a4d"/>`).join('')).join('') }),
  wood: flat({ load: (w, y) => [0, 1, 2].map(row => [0, 1, 2, 3].slice(0, 4 - row).map(k => `<circle cx="${fmt(11 + row * 4.5 + k * 9)}" cy="${fmt(y - 4.5 - row * 7.8)}" r="4.5" fill="#c49a62" stroke="#5a3a1e" stroke-width="0.8"/><circle cx="${fmt(11 + row * 4.5 + k * 9)}" cy="${fmt(y - 4.5 - row * 7.8)}" r="1.4" fill="#8a6236"/>`).join('')).join('') + `<rect x="${fmt(w / 2)}" y="${y - 21}" width="${fmt(w / 2 - 9)}" height="17" fill="#a87a48" stroke="#5a3a1e" stroke-width="0.8"/>` }),
  cotton: flat({ load: (w, y) => bales(w, y, '#f2eee2', '#8a8270', 1) }),
  wool: flat({ deck: '#3a3a3e', load: (w, y) => bales(w, y, '#c8bca2', '#6a5e48', 4) }),
  // the twin wooden tubs of the 1860s oil fields; full, black crude shows at the brim
  oil: flat({ w: 72, deck: '#3a2c20', load: (w, y) => [w / 4 + 2, (3 * w) / 4 - 2].map(x => `<ellipse cx="${fmt(x)}" cy="${y - 19}" rx="12" ry="2.6" fill="#0c0a08"/>`).join('') }),
  petroleum: tankWagon({ color: '#9a9a96', band: '#a0782a' }),
  chemicals: tankWagon({ w: 64, color: '#4d6a62', band: '#d8d4cc' }),
  // wine in two great casks lying on a flat wagon, as French railways carried it; full, the casks bear their stencil
  wine: flat({ w: 80, deck: '#3a2420', load: (w, y) => [w / 4 + 1, (3 * w) / 4 - 1].map(x => `<text x="${fmt(x)}" y="${y - 9}" font-size="6" text-anchor="middle" fill="#f2e8d0" font-family="serif">VIN</text>`).join('') }),
});
// the tubs and casks themselves, there full or empty
for (const [type, color, hoop] of [['oil', '#8a6236', '#3a2412'], ['wine', '#8a3a2a', '#2a1410']]) {
  const spec = DRAW[type], art = spec.art;
  spec.art = (w, loaded) => {
    const y = 52, rx = type === 'wine' ? 17 : 12, ry = type === 'wine' ? 11 : 10;
    const vessels = [w / 4 + (type === 'wine' ? 1 : 2), (3 * w) / 4 - (type === 'wine' ? 1 : 2)].map(x => type === 'wine'
      ? `<ellipse cx="${fmt(x)}" cy="${y - ry}" rx="${rx}" ry="${ry}" fill="${color}" stroke="${INK}" stroke-width="1"/>` + [-0.6, 0, 0.6].map(k => `<line x1="${fmt(x + k * rx)}" y1="${fmt(y - ry - ry * Math.sqrt(1 - k * k))}" x2="${fmt(x + k * rx)}" y2="${fmt(y - ry + ry * Math.sqrt(1 - k * k))}" stroke="${hoop}" stroke-width="1.2"/>`).join('')
      : `<path d="M${fmt(x - rx)} ${y - 19} L${fmt(x - rx + 1.5)} ${y} L${fmt(x + rx - 1.5)} ${y} L${fmt(x + rx)} ${y - 19} Z" fill="${color}" stroke="${INK}" stroke-width="1"/>` + [y - 14, y - 5].map(hy => `<line x1="${fmt(x - rx + 0.5)}" y1="${hy}" x2="${fmt(x + rx - 0.5)}" y2="${hy}" stroke="${hoop}" stroke-width="1.2"/>`).join(''));
    return art(w, false) + vessels.join('') + (loaded ? art(w, true).slice(art(w, false).length) : '');
  };
}

// A picture (a wagon's or an engine's) cut down to the band from `top` to `bottom` of its height (80); what is drawn
// outside it (an engine's chimney) still shows, overflowing. Its width, in the same units: `.w`.
export function cropArt(svg, top, bottom) {
  const [x, , w] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  const open = svg.slice(0, svg.indexOf('>') + 1); // (only the picture's own size: not that of the shapes in it)
  const out = open.replace(/ (width|height)="[^"]*"/g, '').replace(/viewBox="[^"]+"/, `viewBox="${fmt(x)} ${top} ${fmt(w)} ${bottom - top}" overflow="visible"`) + svg.slice(open.length);
  return Object.assign(new String(out), { w });
}

export function carArt(type, loaded) {
  const spec = DRAW[type], w = spec.w;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 80" role="img" aria-label="${CARGO[type].name}, ${loaded ? 'loaded' : 'empty'}">`
    + `<rect x="0" y="${RAIL}" width="${w}" height="2.4" fill="#8b8f93"/><rect x="0" y="${RAIL + 2.4}" width="${w}" height="2" fill="#3a3430" opacity="0.6"/>`
    + wheels(w) + frame(w, RAIL - 13) + spec.art(w, loaded) + '</svg>';
}

// The whole train in one picture, heading right: the last wagon on the left, the first one coupled on behind
// the engine (its picture cropped to start at the back of its tender). Each part keeps its own label.
const GAP = 2;
const place = (svg, x, w, viewBox) => svg.replace(/^<svg xmlns="[^"]+" viewBox="[^"]+"/, `<svg x="${fmt(x)}" y="0" width="${fmt(w)}" height="80" viewBox="${viewBox}"`);

// The engine alone, cropped to start at the back of its tender (to stand at the head of a row of wagons), `h` high
export function locoBackArt(loco, h = 80) {
  const left = locoLeft(loco), lw = 200 - left;
  return locoArt(loco).replace(/viewBox="[^"]+"/, `width="${fmt(lw * h / 80)}" height="${h}" viewBox="${fmt(left)} 0 ${fmt(lw)} 80"`);
}

export function trainArt(loco, wagons) {
  let x = 0, svg = '';
  const cars = wagons.map(wagon => wagon.type);
  for (let k = cars.length - 1; k >= 0; k--) {
    const w = DRAW[cars[k]].w;
    svg += place(carArt(cars[k], !!wagons[k].load), x, w, `0 0 ${w} 80`);
    x += w + GAP;
    svg += `<rect x="${fmt(x - GAP - 1)}" y="${RAIL - 12.4}" width="${GAP + 2}" height="1.6" fill="#1a1816"/>`; // the coupling
  }
  const left = locoLeft(loco), lw = 200 - left;
  svg += place(locoArt(loco), x, lw, `${fmt(left)} 0 ${fmt(lw)} 80`);
  x += lw;
  const names = cars.map(cargo => CARGO[cargo].name);
  const label = names.length ? `${loco.name} with ${names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0]}` : loco.name;
  const rail = `<rect x="0" y="${RAIL}" width="${fmt(x)}" height="2.4" fill="#8b8f93"/><rect x="0" y="${RAIL + 2.4}" width="${fmt(x)}" height="2" fill="#3a3430" opacity="0.6"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="train-art" viewBox="0 0 ${fmt(x)} 80" style="width:${fmt(x * 0.42)}px" role="img" aria-label="${label}">${rail}${svg}</svg>`;
}
