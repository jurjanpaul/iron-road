// The title screen's picture: a morning in the valley, painted in the map's own colours (the terrain's grass and
// water, the towns' roofs, its trees), with one of the game's own trains running along the line in front: the engine
// and carriages as the game draws them, the engine's wheels, rods and steam going. Then printed in sepia, in the
// paper's inks, so the colour of the game itself comes as a surprise. Plain SVG; no images to load.
import { locoArt, locoLeft } from './render/locoart.js';
import { carArt } from './render/carart.js';
import { ROOFS } from './render/house.js';
import { LOCOS } from './rules.js';
import { makeRng } from './rng.js';

const W = 560, H = 210;
const RAIL_Y = 178, SCALE = 0.6; // the line along the front, and the size of the train on it
const num = n => +n.toFixed(1);

// the map's colours (terrain.js, house.js), and the morning's
const GRASS = ['#b3bd6c', '#7f9f4c', '#d2c07a', '#99ad5a', '#a9b866']; // dry, lush, ripe, between
const FOREST = '#587a37';
const TREES = ['#3d6a2c', '#4a7733', '#355f29', '#56803a'];
const WALLS = ['#efe5cb', '#e6d6b2', '#dccaa2'];
const INK = '#2b2116';

// ---------- shapes ----------
// a ridge as a function of x, sampled into points; a polyline through points
const sample = (ridge, x0, x1, step = 3) => {
  const points = [];
  for (let x = x0; x < x1; x += step) points.push([x, num(ridge(x))]);
  return [...points, [x1, num(ridge(x1))]];
};
const line = points => points.map(([x, y], i) => `${i ? 'L' : 'M'}${num(x)} ${num(y)}`).join(' ');
// the land under a ridge, down to the bottom of the picture
const land = (ridge, x0, x1) => `${line(sample(ridge, x0, x1))} L${x1} ${H} L${x0} ${H} Z`;
// the strip between two depths under a ridge, from x0 to x1 (a field on a hillside)
const strip = (ridge, x0, x1, top, bottom) =>
  `${line(sample(x => ridge(x) + top, x0, x1))} ${line(sample(x => ridge(x) + bottom, x0, x1).reverse()).replace(/^M/, 'L')} Z`;

// ---------- the land ----------
const farRidge = x => 80 + 7 * Math.sin(x / 61) + 4 * Math.sin(x / 23 + 1);
const nearRidge = x => 94 + 6 * Math.sin(x / 47 + 2) + 3 * Math.sin(x / 17);
const leftHill = x => 101 + 0.0009 * (x - 118) ** 2 + 2.5 * Math.sin(x / 19);
const rightHill = x => 97 + 0.0011 * (x - 472) ** 2 + 2 * Math.sin(x / 23 + 1);
const valley = x => 146 + 2 * Math.sin(x / 70);

// a hillside of fields: bands that follow the ridge, each cut into fields of the map's grass colours, hedged
function fields(ridge, x0, x1, rng) {
  const depths = [0, 9, 21, 36, 56];
  let shapes = '', hedges = '';
  for (let band = 0; band < depths.length - 1; band++) {
    const [top, bottom] = [depths[band], depths[band + 1]];
    let x = x0;
    while (x < x1) {
      const next = Math.min(x1, x + 40 + rng() * 60);
      shapes += `<path d="${strip(ridge, x, next, top, bottom)}" fill="${GRASS[Math.floor(rng() * GRASS.length)]}"/>`;
      if (next < x1 && rng() < 0.5) hedges += `M${num(next)} ${num(ridge(next) + top)} L${num(next + (next - 280) * 0.04)} ${num(ridge(next) + bottom)} `;
      x = next;
    }
    hedges += line(sample(x => ridge(x) + bottom, x0, x1, 6)) + ' ';
  }
  const hedge = `<path d="${hedges}" fill="none" stroke="${FOREST}" stroke-width="1.4" stroke-dasharray="0.1 3.8" stroke-linecap="round" opacity="0.28"/>`;
  return shapes + hedge;
}

// a tree as the map draws them, seen from the side: a trunk, a round crown lit from the right, its shadow
function tree(x, ground, size, rng) {
  const crown = TREES[Math.floor(rng() * TREES.length)];
  const r = size;
  return `<ellipse cx="${num(x + r * 0.3)}" cy="${num(ground)}" rx="${num(r * 1.1)}" ry="${num(r * 0.28)}" fill="rgba(25,35,15,0.25)"/>`
    + `<rect x="${num(x - r * 0.12)}" y="${num(ground - r * 1.2)}" width="${num(r * 0.24)}" height="${num(r * 1.2)}" fill="#5a4630"/>`
    + `<circle cx="${num(x - r * 0.35)}" cy="${num(ground - r * 1.55)}" r="${num(r * 0.75)}" fill="${crown}"/>`
    + `<circle cx="${num(x + r * 0.3)}" cy="${num(ground - r * 1.5)}" r="${num(r * 0.8)}" fill="${crown}"/>`
    + `<circle cx="${num(x)}" cy="${num(ground - r * 2.1)}" r="${num(r * 0.8)}" fill="${crown}"/>`
    + `<circle cx="${num(x + r * 0.35)}" cy="${num(ground - r * 2.15)}" r="${num(r * 0.45)}" fill="rgba(190,215,120,0.35)"/>`;
}
const poplar = (x, ground, size) => `<path d="M${num(x)} ${num(ground - size * 3.4)} q${num(size * 0.9)} ${num(size * 1.6)} ${num(size * 0.15)} ${num(size * 3.4)} h${num(-size * 0.3)} q${num(-size * 0.75)} ${num(-size * 1.8)} ${num(size * 0.15)} ${num(-size * 3.4)} Z" fill="#3a6a2e"/>`;

// a house from the side: walls, a pitched roof in one of the towns' roof colours, a window or two, a chimney
function house(x, ground, w, h, rng, { smoke = false } = {}) {
  const roof = ROOFS[Math.floor(rng() * ROOFS.length)], wall = WALLS[Math.floor(rng() * WALLS.length)];
  const top = ground - h, peak = top - h * 0.65;
  const chimney = x + w * (0.25 + rng() * 0.4);
  return `<rect x="${num(chimney)}" y="${num(peak + h * 0.15)}" width="2" height="${num(h * 0.5)}" fill="#7a4a34"/>`
    + `<rect x="${num(x)}" y="${num(top)}" width="${num(w)}" height="${num(h)}" fill="${wall}"/>`
    + `<rect x="${num(x + w * 0.62)}" y="${num(top)}" width="${num(w * 0.38)}" height="${num(h)}" fill="rgba(60,40,20,0.12)"/>`
    + `<path d="M${num(x - 1)} ${num(top)} L${num(x + w / 2)} ${num(peak)} L${num(x + w + 1)} ${num(top)} Z" fill="${roof}"/>`
    + `<path d="M${num(x + w / 2)} ${num(peak)} L${num(x + w + 1)} ${num(top)} H${num(x + w / 2)} Z" fill="rgba(40,20,10,0.18)"/>`
    + `<rect x="${num(x + w * 0.22)}" y="${num(top + h * 0.3)}" width="2" height="2.4" fill="#4a3a2a" opacity="0.75"/>`
    + (smoke ? `<path d="M${num(chimney + 1)} ${num(peak + h * 0.1)} c-3 -6 5 -8 1 -14 c-3 -5 4 -7 2 -12" fill="none" stroke="#f3ecdc" stroke-width="2.4" stroke-linecap="round" opacity="0.6"/>` : '');
}

function church(x, ground) {
  const top = ground - 13;
  return `<rect x="${x}" y="${num(top)}" width="20" height="13" fill="${WALLS[1]}"/>`
    + `<path d="M${x - 1} ${num(top)} L${x + 10} ${num(top - 8)} L${x + 21} ${num(top)} Z" fill="${ROOFS[3]}"/>`
    + `<rect x="${x + 20}" y="${num(top - 12)}" width="8" height="25" fill="${WALLS[0]}"/>`
    + `<rect x="${x + 25}" y="${num(top - 12)}" width="3" height="25" fill="rgba(60,40,20,0.12)"/>`
    + `<path d="M${x + 19.5} ${num(top - 12)} L${x + 24} ${num(top - 30)} L${x + 28.5} ${num(top - 12)} Z" fill="${ROOFS[3]}"/>`
    + `<rect x="${x + 22.6}" y="${num(top - 7)}" width="2.8" height="4" rx="1.4" fill="#4a3a2a" opacity="0.8"/>`;
}


// the river, out from under the viaduct and down the valley to the left
function river() {
  const centre = [[296, 145], [282, 149], [250, 153], [210, 156], [160, 158], [100, 160], [40, 161], [-10, 162]];
  const width = [2, 3, 4.5, 6, 7.5, 9, 10, 11];
  const edge = sign => centre.map(([x, y], i) => [x, y + (sign * width[i]) / 2]);
  const shape = `${line(edge(-1))} ${line(edge(1).reverse()).replace(/^M/, 'L')} Z`;
  const glints = [[230, 155, 10], [150, 158, 14], [70, 160, 16], [190, 157.5, 7], [110, 160.5, 9]]
    .map(([x, y, w]) => `M${x} ${y} h${w}`).join(' ');
  return `<path d="${shape}" fill="url(#hero-water)"/><path d="${glints}" stroke="#e3f0ea" stroke-width="0.9" stroke-linecap="round" opacity="0.75"/>`;
}


// ---------- the train ----------
// a part's own picture, placed in the scene at x, standing on the line (its own <svg>, so the engine's animations keep
// their own coordinates; hidden from screen readers, as the scene has one description)
const nest = (svg, x, w, viewBox) =>
  svg.replace(/^<svg xmlns="[^"]+" viewBox="[^"]+"/, `<svg x="${num(x)}" y="${num(RAIL_Y - 70 * SCALE)}" width="${num(w * SCALE)}" height="${num(80 * SCALE)}" viewBox="${viewBox}" aria-hidden="true"`)
    .replace(/^(<svg[^>]*?) role="img"/, '$1').replace(/^(<svg[^>]*?) aria-label="[^"]*"/, '$1');

function train(back) {
  let x = back, parts = '';
  for (const type of ['mail', 'passengers', 'passengers']) { // from the back
    const art = carArt(type, true), w = +art.match(/viewBox="0 0 ([\d.]+) 80"/)[1];
    parts += nest(art, x, w, `0 0 ${w} 80`);
    x += w * SCALE;
    parts += `<rect x="${num(x - 0.5)}" y="${num(RAIL_Y - 12.4 * SCALE)}" width="2.2" height="1.2" fill="#1a1816"/>`;
    x += 1.2;
  }
  const engine = LOCOS.find(loco => loco.id === 'american'), left = locoLeft(engine);
  const art = locoArt(engine, { moving: true, rail: false });
  const [, cx, cy] = art.match(/class="steam" cx="([\d.]+)" cy="([\d.]+)"/).map(Number);
  return { svg: parts + nest(art, x, 200 - left, `${left} 0 ${200 - left} 80`), chimney: [x + (cx - left) * SCALE, RAIL_Y - 70 * SCALE + cy * SCALE] };
}

// the steam trailing back over the train from its chimney, rising and spreading as it goes: billows merged into one
// cloud, shaded underneath, fading out along its length (a mask, so overlapping billows don't blotch)
function plume([x, y]) {
  const rng = makeRng('plume');
  let shade = '', body = '';
  for (let k = 0; k < 24; k++) {
    const t = k / 23, cx = x - 4 - t * 205, cy = y - 3 - t * 52 - Math.sin(t * 3.2) * 4;
    for (let j = 0; j < 3; j++) {
      const r = 2.6 + t * 14 * (0.7 + rng() * 0.6), px = cx + (rng() - 0.5) * r * 1.3, py = cy + (rng() - 0.5) * r * 0.8;
      shade += `<circle cx="${num(px + r * 0.2)}" cy="${num(py + r * 0.32)}" r="${num(r)}"/>`;
      body += `<circle cx="${num(px)}" cy="${num(py)}" r="${num(r * 0.92)}"/>`;
    }
  }
  return `<mask id="hero-steam-fade" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" fill="url(#hero-steam-ramp)"/></mask>
    <linearGradient id="hero-steam-ramp" gradientUnits="userSpaceOnUse" x1="${num(x)}" y1="0" x2="${num(x - 225)}" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity="0.7"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <g mask="url(#hero-steam-fade)"><g fill="#e2d9c7">${shade}</g><g fill="#fcf8ef">${body}</g></g>`;
}

// the line itself: ballast on top of the embankment, the sleepers' ends, the rail
function track() {
  const rng = makeRng('ballast');
  let stones = '';
  for (let k = 0; k < 220; k++) stones += `<circle cx="${num(rng() * W)}" cy="${num(RAIL_Y + 2 + rng() * 6)}" r="${num(0.5 + rng() * 0.7)}" fill="${rng() < 0.5 ? '#7d7266' : '#b3a898'}"/>`;
  let sleepers = '';
  for (let x = 2; x < W; x += 8.5) sleepers += `<rect x="${x}" y="${RAIL_Y + 1.6}" width="4.6" height="2.2" fill="#5a4636"/>`;
  return `<path d="M0 ${RAIL_Y - 1} H${W} V${RAIL_Y + 9} H0 Z" fill="#9b9082"/>${stones}${sleepers}`
    + `<rect x="0" y="${RAIL_Y}" width="${W}" height="1.5" fill="#8b8f93"/><rect x="0" y="${RAIL_Y + 1.5}" width="${W}" height="1.2" fill="#3a3430" opacity="0.6"/>`;
}

// a tile of fine specks, light and dark, laid over the land as grain (large and random enough not to show its repeat)
function grain() {
  const rng = makeRng('grain');
  return Array.from({ length: 70 }, () => `<circle cx="${num(rng() * 97)}" cy="${num(rng() * 61)}" r="${num(0.3 + rng() * 0.45)}" fill="${rng() < 0.55 ? '#2b3a14' : '#fffbe0'}" opacity="${num(0.07 + rng() * 0.1)}"/>`).join('');
}

// ---------- the print ----------
// Every colour in the picture mapped by its lightness onto the inks of the paper the title is printed on (style.css):
// ink, sepia, wash, paper; with a little more contrast in the middle, as an engraving has.
const INKS = ['#2b2116', '#7a5a2a', '#c9a96a', '#efe3c4'].map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
const contrast = l => l + 0.12 * Math.sin((l - 0.5) * 2 * Math.PI);
function inked([r, g, b]) {
  const l = Math.min(1, Math.max(0, contrast((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255)));
  const at = l * (INKS.length - 1), i = Math.min(INKS.length - 2, Math.floor(at)), f = at - i;
  return INKS[i].map((c, k) => Math.round(c + (INKS[i + 1][k] - c) * f));
}
const hexOf = channels => `#${channels.map(c => c.toString(16).padStart(2, '0')).join('')}`;
const channelsOf = hex => (hex.length === 3 ? [...hex].map(c => c + c) : [hex.slice(0, 2), hex.slice(2, 4), hex.slice(4, 6)]).map(h => parseInt(h, 16));
const sepia = svg => svg
  .replace(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g, (match, hex) => hexOf(inked(channelsOf(hex))))
  .replace(/rgba?\(([^)]+)\)/g, (match, args) => {
    const [r, g, b, a] = args.split(',').map(Number);
    return a === undefined ? hexOf(inked([r, g, b])) : `rgba(${inked([r, g, b]).join(',')},${a})`;
  });

// ---------- the picture ----------
export function introArt() {
  const rng = makeRng('morning');
  const rail = train(132);
  const town = [[436, 9, 8], [452, 11, 9], [500, 10, 7], [514, 12, 9], [530, 9, 8], [418, 8, 6]]
    .map(([x, w, h], i) => house(x, rightHill(x + w / 2) + 1.5, w, h, rng, { smoke: i === 1 || i === 3 })).join('');
  const hillTrees = [[60, 3.2], [74, 2.6], [168, 3], [205, 2.4], [384, 2.8], [400, 2.4], [548, 2.8]]
    .map(([x, size]) => tree(x, (x < 300 ? leftHill(x) : rightHill(x)) + 14, size, rng)).join('');
  const wood = [12, 20, 28, 37, 45, 24, 33].map((x, i) => tree(x, leftHill(x) + (i < 5 ? 9 : 4), 3.4 + (i % 3) * 0.5, rng)).join('');
  const meadowTrees = [[218, 3.4], [330, 3], [345, 2.6], [470, 3.6], [520, 3]].map(([x, size]) => tree(x, valley(x) + 19, size, rng)).join('');
  const poplars = [404, 409, 548].map(x => poplar(x, rightHill(x) + 3, 3.4)).join('');
  const birds = [[150, 38], [161, 33], [171, 41]].map(([x, y]) => `M${x} ${y} q3 -3 6 0 q3 -3 6 0`).join(' ');
  const tufts = Array.from({ length: 34 }, () => { const x = rng() * W, y = RAIL_Y + 14 + rng() * (H - RAIL_Y - 16); return `M${num(x)} ${num(y)} q-0.4 -1.6 -1.4 -2.6 M${num(x)} ${num(y)} q0.2 -1.8 0.9 -3`; }).join(' ');
  const flowers = Array.from({ length: 26 }, () => `<circle cx="${num(rng() * W)}" cy="${num(RAIL_Y + 14 + rng() * 22)}" r="1.1" fill="${['#f4ecd2', '#e8c44e', '#c8553d'][Math.floor(rng() * 3)]}"/>`).join('');
  const clouds = [[92, 46, 1], [306, 30, 0.75], [392, 56, 0.55]].map(([x, y, s]) => {
    const billows = [[-18, -2, 8], [-6, -8, 11], [9, -11, 12], [24, -6, 9], [35, -1, 6]];
    return `<ellipse cx="${num(x + 8 * s)}" cy="${num(y + 2 * s)}" rx="${num(34 * s)}" ry="${num(6 * s)}" fill="#e7dfcf" opacity="0.8"/>`
      + billows.map(([dx, dy, r]) => `<circle cx="${num(x + dx * s)}" cy="${num(y + dy * s)}" r="${num(r * s)}" fill="#fffaf0"/>`).join('')
      + `<ellipse cx="${num(x + 8 * s)}" cy="${num(y - 1 * s)}" rx="${num(32 * s)}" ry="${num(5 * s)}" fill="#fffaf0"/>`;
  }).join('');

  return sepia(`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="A steam train running through a green valley in the morning, towards a town on the hill" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="hero-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc2d6"/><stop offset="0.55" stop-color="#d6e4de"/><stop offset="1" stop-color="#f6e7c2"/></linearGradient>
      <radialGradient id="hero-sun" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff8dc"/><stop offset="0.25" stop-color="#fdf0c8" stop-opacity="0.9"/><stop offset="1" stop-color="#f6e7c2" stop-opacity="0"/></radialGradient>
      <linearGradient id="hero-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8cdc0"/><stop offset="1" stop-color="#cdd9c6"/></linearGradient>
      <linearGradient id="hero-near" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fb894"/><stop offset="1" stop-color="#b3c59f"/></linearGradient>
      <linearGradient id="hero-meadow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a7ba68"/><stop offset="1" stop-color="#86a550"/></linearGradient>
      <linearGradient id="hero-bank" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7f9f4c"/><stop offset="1" stop-color="#557a33"/></linearGradient>
      <linearGradient id="hero-water" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3f7f98"/><stop offset="1" stop-color="#7fbcc2"/></linearGradient>
      <radialGradient id="hero-vignette" cx="0.5" cy="0.45" r="0.75"><stop offset="0.6" stop-color="#2b2116" stop-opacity="0"/><stop offset="1" stop-color="#2b2116" stop-opacity="0.28"/></radialGradient>
      <pattern id="hero-hatch" width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0 V4.5" stroke="${INK}" stroke-width="0.6" opacity="0.32"/></pattern>
      <pattern id="hero-hatch-fine" width="3.6" height="3.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-25)"><path d="M0 0 V3.6" stroke="${INK}" stroke-width="0.5" opacity="0.22"/></pattern>
      <pattern id="hero-grain" width="97" height="61" patternUnits="userSpaceOnUse">${grain()}</pattern>
      <clipPath id="hero-frame"><rect width="${W}" height="${H}" rx="8"/></clipPath>
    </defs>
    <g clip-path="url(#hero-frame)">
      <rect width="${W}" height="${H}" fill="url(#hero-sky)"/>
      <circle cx="472" cy="58" r="95" fill="url(#hero-sun)"/>
      ${clouds}
      <path d="${birds}" fill="none" stroke="${INK}" stroke-width="0.9" opacity="0.55"/>
      <path d="${land(farRidge, 0, W)}" fill="url(#hero-far)"/>
      <path d="${land(nearRidge, 0, W)}" fill="url(#hero-near)"/><path d="${land(nearRidge, 0, W)}" fill="url(#hero-hatch-fine)"/>
      <path d="${land(leftHill, 0, 300)}" fill="${GRASS[1]}"/>${fields(leftHill, 0, 300, rng)}
      <path d="${land(leftHill, 0, 300)}" fill="url(#hero-hatch)" opacity="0.55"/>
      ${wood}
      <path d="${land(rightHill, 300, W)}" fill="${GRASS[1]}"/>${fields(rightHill, 300, W, rng)}
      <path d="${land(rightHill, 300, W)}" fill="url(#hero-hatch)" opacity="0.55"/>
      ${poplars}${church(476, rightHill(490) + 1.5)}${town}${hillTrees}
      <path d="${land(valley, 0, W)}" fill="url(#hero-meadow)"/>
      ${river()}
      ${meadowTrees}
      <rect y="100" width="${W}" height="${RAIL_Y - 100}" fill="url(#hero-grain)"/>
      <path d="M0 ${RAIL_Y - 12} Q${W / 2} ${RAIL_Y - 16} ${W} ${RAIL_Y - 12} V${RAIL_Y} H0 Z" fill="#8fab56"/>
      ${track()}
      ${plume(rail.chimney)}${rail.svg}
      <path d="M0 ${RAIL_Y + 9} H${W} V${H} H0 Z" fill="url(#hero-bank)"/>
      <rect y="${RAIL_Y + 9}" width="${W}" height="${H - RAIL_Y - 9}" fill="url(#hero-grain)"/>
      <rect y="${RAIL_Y + 9}" width="${W}" height="${H - RAIL_Y - 9}" fill="url(#hero-hatch)"/>
      <path d="${tufts}" stroke="#4a6e2c" stroke-width="0.7" stroke-linecap="round" opacity="0.45"/>${flowers}
      <rect width="${W}" height="${H}" fill="url(#hero-vignette)"/>
    </g>
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="8" fill="none" stroke="${INK}" stroke-width="1.5"/>
  </svg>`);
}
