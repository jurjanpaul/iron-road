// The title screen's picture: a morning in the valley, painted in the map's own colours (the terrain's grass and
// water, the towns' roofs, its trees), with one of the game's own trains running along the line in front: the engine
// and carriages as the game draws them, the engine's wheels, rods and steam going. Then printed in sepia, in the
// paper's inks, so the colour of the game itself comes as a surprise. Plain SVG; no images to load.
import { locoArt, locoLeft } from './render/locoart.js';
import { ROOFS } from './render/house.js';
import { LOCOS } from './rules.js';
import { makeRng } from './rng.js';

const W = 560, H = 269;
const RAIL_Y = 238, SCALE = 1.8; // the line along the front, and the size of the train on it (nearly twice the game's)
const DY = 16; // all the land is laid this much lower, under a taller sky
const num = n => +n.toFixed(1);
const fine = n => +n.toFixed(2); // for the small parts of figures and carriages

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
const farRidge = x => DY + 80 + 7 * Math.sin(x / 61) + 4 * Math.sin(x / 23 + 1);
const nearRidge = x => DY + 94 + 6 * Math.sin(x / 47 + 2) + 3 * Math.sin(x / 17);
const leftHill = x => DY + 101 + 0.0009 * (x - 118) ** 2 + 2.5 * Math.sin(x / 19);
const rightHill = x => DY + 97 + 0.0011 * (x - 472) ** 2 + 2 * Math.sin(x / 23 + 1);
const valley = x => DY + 146 + 2 * Math.sin(x / 70);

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




// ---------- the train ----------
// a part's own picture, placed in the scene at x, standing on the line (its own <svg>, so the engine's animations keep
// their own coordinates; hidden from screen readers, as the scene has one description)
const nest = (svg, x, w, viewBox) =>
  svg.replace(/^<svg xmlns="[^"]+" viewBox="[^"]+"/, `<svg x="${num(x)}" y="${num(RAIL_Y - 70 * SCALE)}" width="${num(w * SCALE)}" height="${num(80 * SCALE)}" viewBox="${viewBox}" aria-hidden="true"`)
    .replace(/^(<svg[^>]*?) role="img"/, '$1').replace(/^(<svg[^>]*?) aria-label="[^"]*"/, '$1');

// ---------- people, in the manner of a ligne-claire album: clean outlines, flat colours, a touch of caricature ----------
const LINE = '#141210';
const ink = width => `stroke="${LINE}" stroke-width="${fine(width)}" stroke-linejoin="round"`;
const SKIN = '#efcfa6';

// A head in profile, looking ahead (+x), r its half-height: one outline from the back of the head over the crown and
// forehead, down the brow and the nose, over the lips and the chin, along the jaw and down the neck; an ear, an eye
// under its brow. Character in a few numbers: the nose's length and droop, the chin's jut, a jowl.
function head(cx, cy, r, { skin = SKIN, nose = 1, droop = 0, chin = 1, jowl = 0 } = {}) {
  const at = (x, y) => `${fine(cx + x * r)} ${fine(cy + y * r)}`;
  const line = r * 0.11;
  const outline = `M${at(-0.92, 0.2)} C${at(-1.02, -0.68)} ${at(-0.35, -1.04)} ${at(0.22, -0.99)}`
    + ` C${at(0.58, -0.94)} ${at(0.78, -0.62)} ${at(0.74, -0.3)}`
    + ` L${at(0.72 + 0.36 * nose, 0.1 + 0.1 * droop)} L${at(0.79, 0.27)}`
    + ` Q${at(0.88, 0.35)} ${at(0.8, 0.45)} Q${at(0.86, 0.53)} ${at(0.77, 0.61)}`
    + ` Q${at(0.66 + 0.1 * chin, 0.76)} ${at(0.56 + 0.06 * chin, 0.88 + 0.06 * jowl)}`
    + ` Q${at(0.3, 1.02 + 0.12 * jowl)} ${at(0.12, 0.99)} L${at(0.18, 1.4)} L${at(-0.5, 1.4)} L${at(-0.52, 0.86)} Q${at(-0.82, 0.62)} ${at(-0.92, 0.2)} Z`;
  return `<path d="${outline}" fill="${skin}" ${ink(line)}/>`
    + `<path d="M${at(-0.06, -0.14)} C${at(-0.42, -0.16)} ${at(-0.44, 0.3)} ${at(-0.1, 0.3)}" fill="none" ${ink(line * 0.85)}/>`
    + `<path d="M${at(0.3, -0.38)} Q${at(0.48, -0.47)} ${at(0.66, -0.37)}" fill="none" ${ink(line * 0.9)}/>`
    + `<circle cx="${fine(cx + 0.48 * r)}" cy="${fine(cy - 0.16 * r)}" r="${fine(r * 0.09)}" fill="${LINE}"/>`;
}
// over the neck: a coat to y `bottom`, a white collar, and a tie or a bow
const dressed = (cx, cy, r, bottom, coat, { tie = null } = {}) =>
  `<path d="M${fine(cx - r * 1.75)} ${fine(bottom)} C${fine(cx - r * 1.7)} ${fine(cy + r * 1.35)} ${fine(cx - r * 0.9)} ${fine(cy + r * 1.12)} ${fine(cx - r * 0.2)} ${fine(cy + r * 1.12)} L${fine(cx + r * 0.6)} ${fine(cy + r * 1.12)} C${fine(cx + r * 1.2)} ${fine(cy + r * 1.2)} ${fine(cx + r * 1.65)} ${fine(cy + r * 1.5)} ${fine(cx + r * 1.65)} ${fine(bottom)} Z" fill="${coat}" ${ink(r * 0.11)}/>`
  + `<path d="M${fine(cx - r * 0.05)} ${fine(cy + r * 1.08)} L${fine(cx + r * 0.42)} ${fine(cy + r * 1.06)} L${fine(cx + r * 0.3)} ${fine(cy + r * 1.42)} Z" fill="#f6f1e4" ${ink(r * 0.08)}/>`
  + `<path d="M${fine(cx + r * 0.55)} ${fine(cy + r * 1.2)} L${fine(cx + r * 0.2)} ${fine(cy + r * 1.95)}" ${ink(r * 0.07)}/>` // the lapel
  + (tie === 'bow' ? `<path d="M${fine(cx + r * 0.12)} ${fine(cy + r * 1.24)} l${fine(r * 0.32)} ${fine(-r * 0.16)} v${fine(r * 0.34)} Z M${fine(cx + r * 0.12)} ${fine(cy + r * 1.24)} l${fine(-r * 0.3)} ${fine(-r * 0.15)} v${fine(r * 0.32)} Z" fill="${LINE}"/>`
    : tie ? `<path d="M${fine(cx + r * 0.12)} ${fine(cy + r * 1.2)} l${fine(r * 0.12)} ${fine(r * 0.12)} l${fine(-r * 0.05)} ${fine(r * 0.6)} l${fine(-r * 0.12)} ${fine(-r * 0.1)} Z" fill="${tie}" ${ink(r * 0.06)}/>` : '');
// hair, and the hats over it (the top of the head at y - r)
const HAIR = {
  short: (cx, cy, r, colour = '#5a3e26') => `<path d="M${fine(cx + r * 0.5)} ${fine(cy - r * 0.86)} C${fine(cx + r * 0.1)} ${fine(cy - r * 1.18)} ${fine(cx - r * 0.95)} ${fine(cy - r * 1.02)} ${fine(cx - r * 0.98)} ${fine(cy + r * 0.05)} L${fine(cx - r * 0.66)} ${fine(cy + r * 0.62)} Q${fine(cx - r * 0.4)} ${fine(cy + r * 0.1)} ${fine(cx - r * 0.3)} ${fine(cy - r * 0.28)} Q${fine(cx + r * 0.05)} ${fine(cy - r * 0.62)} ${fine(cx + r * 0.5)} ${fine(cy - r * 0.86)} Z" fill="${colour}" ${ink(r * 0.1)}/>`,
  quiff: (cx, cy, r) => HAIR.short(cx, cy, r, '#c9a060') + `<path d="M${fine(cx + r * 0.15)} ${fine(cy - r * 0.95)} C${fine(cx + r * 0.25)} ${fine(cy - r * 1.6)} ${fine(cx + r * 0.8)} ${fine(cy - r * 1.55)} ${fine(cx + r * 0.72)} ${fine(cy - r * 1.05)} C${fine(cx + r * 0.6)} ${fine(cy - r * 1.3)} ${fine(cx + r * 0.4)} ${fine(cy - r * 1.2)} ${fine(cx + r * 0.38)} ${fine(cy - r * 0.92)} Z" fill="#c9a060" ${ink(r * 0.1)}/>`,
  bun: (cx, cy, r) => HAIR.short(cx, cy, r, '#4a3220') + `<circle cx="${fine(cx - r * 0.95)}" cy="${fine(cy - r * 0.55)}" r="${fine(r * 0.42)}" fill="#4a3220" ${ink(r * 0.1)}/>`,
};
const HATS = {
  topper: (cx, cy, r) => `<path d="M${fine(cx - r * 0.78)} ${fine(cy - r * 0.86)} L${fine(cx - r * 0.7)} ${fine(cy - r * 2.55)} L${fine(cx + r * 0.74)} ${fine(cy - r * 2.6)} L${fine(cx + r * 0.78)} ${fine(cy - r * 0.86)} Z" fill="#2a2622" ${ink(r * 0.11)}/>`
    + `<path d="M${fine(cx - r * 0.72)} ${fine(cy - r * 1.15)} H${fine(cx + r * 0.76)}" stroke="#6a5a4a" stroke-width="${fine(r * 0.18)}"/>`
    + `<path d="M${fine(cx - r * 1.22)} ${fine(cy - r * 0.72)} Q${fine(cx)} ${fine(cy - r * 1.02)} ${fine(cx + r * 1.22)} ${fine(cy - r * 0.78)}" fill="none" stroke="#2a2622" stroke-width="${fine(r * 0.3)}" stroke-linecap="round"/>`,
  bowler: (cx, cy, r) => `<path d="M${fine(cx - r * 0.92)} ${fine(cy - r * 0.62)} C${fine(cx - r * 0.95)} ${fine(cy - r * 1.95)} ${fine(cx + r * 0.95)} ${fine(cy - r * 1.95)} ${fine(cx + r * 0.92)} ${fine(cy - r * 0.62)} Z" fill="#3a2e24" ${ink(r * 0.11)}/>`
    + `<path d="M${fine(cx - r * 1.2)} ${fine(cy - r * 0.62)} Q${fine(cx)} ${fine(cy - r * 0.82)} ${fine(cx + r * 1.22)} ${fine(cy - r * 0.56)}" fill="none" stroke="#3a2e24" stroke-width="${fine(r * 0.26)}" stroke-linecap="round"/>`,
  cap: (cx, cy, r, colour = '#3a4654') => `<path d="M${fine(cx - r * 0.98)} ${fine(cy - r * 0.32)} C${fine(cx - r * 1.05)} ${fine(cy - r * 1.42)} ${fine(cx + r * 0.85)} ${fine(cy - r * 1.42)} ${fine(cx + r * 0.88)} ${fine(cy - r * 0.48)} L${fine(cx + r * 1.62)} ${fine(cy - r * 0.32)} Q${fine(cx + r * 1.1)} ${fine(cy - r * 0.12)} ${fine(cx + r * 0.6)} ${fine(cy - r * 0.26)} Z" fill="${colour}" ${ink(r * 0.11)}/>`,
  bonnet: (cx, cy, r) => `<path d="M${fine(cx + r * 0.62)} ${fine(cy - r * 1.02)} C${fine(cx - r * 0.5)} ${fine(cy - r * 1.75)} ${fine(cx - r * 1.75)} ${fine(cy - r * 0.75)} ${fine(cx - r * 1.3)} ${fine(cy + r * 0.95)} L${fine(cx - r * 0.62)} ${fine(cy + r * 0.72)} C${fine(cx - r * 0.85)} ${fine(cy - r * 0.35)} ${fine(cx - r * 0.1)} ${fine(cy - r * 0.95)} ${fine(cx + r * 0.78)} ${fine(cy - r * 0.62)} Z" fill="#c9a24a" ${ink(r * 0.11)}/>`
    + `<path d="M${fine(cx - r * 0.75)} ${fine(cy + r * 0.78)} q${fine(r * 0.55)} ${fine(r * 0.55)} ${fine(r * 1.05)} ${fine(r * 0.3)}" fill="none" stroke="#a33a2a" stroke-width="${fine(r * 0.2)}" stroke-linecap="round"/>`,
};
const moustache = (cx, cy, r, { walrus = false } = {}) => walrus
  ? `<path d="M${fine(cx + r * 0.52)} ${fine(cy + r * 0.24)} Q${fine(cx + r * 0.95)} ${fine(cy + r * 0.18)} ${fine(cx + r * 0.96)} ${fine(cy + r * 0.5)} Q${fine(cx + r * 0.7)} ${fine(cy + r * 0.42)} ${fine(cx + r * 0.42)} ${fine(cy + r * 0.56)} Z" fill="#6a5a4a" ${ink(r * 0.07)}/>`
  : `<path d="M${fine(cx + r * 0.58)} ${fine(cy + r * 0.28)} Q${fine(cx + r * 0.85)} ${fine(cy + r * 0.25)} ${fine(cx + r * 0.88)} ${fine(cy + r * 0.38)} Q${fine(cx + r * 0.7)} ${fine(cy + r * 0.38)} ${fine(cx + r * 0.52)} ${fine(cy + r * 0.42)} Z" fill="#4a3424" ${ink(r * 0.06)}/>`;
const spectacles = (cx, cy, r) => `<circle cx="${fine(cx + r * 0.5)}" cy="${fine(cy - r * 0.15)}" r="${fine(r * 0.2)}" fill="none" ${ink(r * 0.06)}/><path d="M${fine(cx + r * 0.3)} ${fine(cy - r * 0.15)} L${fine(cx - r * 0.1)} ${fine(cy - r * 0.08)}" ${ink(r * 0.05)}/>`;

// the passengers, each a character (a passenger's head at x, y, half-height r; seated, shown to the chest)
const PASSENGERS = {
  gentleman: (x, y, r) => head(x, y, r, { nose: 1.35, droop: 0.4 }) + moustache(x, y, r, { walrus: true }) + dressed(x, y, r, y + r * 2.6, '#2f3a44', { tie: 'bow' }) + HATS.topper(x, y, r),
  lady: (x, y, r) => HAIR.short(x, y, r, '#5a3a22') + head(x, y, r, { nose: 0.75, chin: 0.9 }) + dressed(x, y, r, y + r * 2.6, '#7a3a4a') + HATS.bonnet(x, y, r),
  clerk: (x, y, r) => head(x, y, r, { nose: 1.05, droop: 0.15, jowl: 1 }) + spectacles(x, y, r) + dressed(x, y, r, y + r * 2.6, '#4a4a3a', { tie: '#7a2a20' }) + HATS.bowler(x, y, r),
  boy: (x, y, r) => HAIR.quiff(x, y + r * 0.4, r * 0.85) + head(x, y + r * 0.4, r * 0.85, { nose: 0.55, chin: 0.85 }) + dressed(x, y + r * 0.4, r * 0.85, y + r * 2.6, '#3a5a6a'),
  reader: (x, y, r) => head(x, y, r, { nose: 1.2, droop: 0.1 }) + moustache(x, y, r) + dressed(x, y, r, y + r * 2.6, '#3a3430', { tie: '#2a2622' }) + HATS.bowler(x, y, r)
    + `<path d="M${fine(x + r * 0.95)} ${fine(y + r * 0.25)} l${fine(r * 1.4)} ${fine(-r * 0.45)} l${fine(r * 0.35)} ${fine(r * 2.3)} l${fine(-r * 1.5)} ${fine(r * 0.25)} Z" fill="#f4efe0" ${ink(r * 0.1)}/>`
    + `<path d="M${fine(x + r * 1.2)} ${fine(y + r * 0.65)} l${fine(r * 0.9)} ${fine(-r * 0.28)} M${fine(x + r * 1.25)} ${fine(y + r * 1.1)} l${fine(r * 0.9)} ${fine(-r * 0.28)} M${fine(x + r * 1.3)} ${fine(y + r * 1.55)} l${fine(r * 0.9)} ${fine(-r * 0.28)}" ${ink(r * 0.07)}/>`, // his newspaper
  waver: (x, y, r) => HAIR.bun(x, y, r) + head(x, y, r, { nose: 0.7, chin: 0.9 }) + dressed(x, y, r, y + r * 2.6, '#5a6a3a'),
  nobody: () => '',
};
// what reaches out of the window, drawn over its frame: the waver's arm and her handkerchief
const REACHING = {
  waver: (x, y, r) => [[LINE, r * 0.82], ['#5a6a3a', r * 0.6]].map(([colour, width]) => // a sleeve, outlined
    `<path d="M${fine(x - r * 0.9)} ${fine(y + r * 1.7)} Q${fine(x - r * 2.2)} ${fine(y + r * 0.5)} ${fine(x - r * 2.6)} ${fine(y - r * 1.3)}" fill="none" stroke="${colour}" stroke-width="${fine(width)}" stroke-linecap="round"/>`).join('')
    + `<circle cx="${fine(x - r * 2.65)}" cy="${fine(y - r * 1.5)}" r="${fine(r * 0.32)}" fill="${SKIN}" ${ink(r * 0.09)}/>`
    + `<path d="M${fine(x - r * 2.8)} ${fine(y - r * 1.7)} q${fine(-r * 0.9)} ${fine(-r * 0.55)} ${fine(-r * 1.65)} ${fine(r * 0.05)} q${fine(r * 0.5)} ${fine(r * 0.15)} ${fine(r * 0.62)} ${fine(r * 0.78)} Z" fill="#fbf8f0" ${ink(r * 0.09)}/>`,
};

// ---------- the magnate ----------
// The owner of all of it, standing in front of his train and smiling at us, seen from the chest up, a gentleman of the
// 1870s: a tall silk hat, grey hair and mutton-chop whiskers, a neat moustache; a high wing collar and black silk tie
// with a gold pin; a black frock coat open over a figured waistcoat stretched over a prosperous front, a gold watch
// chain across it. One hand grips his lapel; the other holds up a fat bundle of bank notes.
// Drawn facing us, centred on x 0, from y 0 (his waist, below the picture's edge) up; some 170 high, his head
// (chin to crown) 46.
const NOTE = '#dfe0c4', NOTE_EDGE = '#efeedc', NOTE_INK = '#5a6a4a', WHISKERS = '#9a8f82', COAT = '#2e2a2c', SLEEVE = '#3a3538', COAT_FOLD = '#4a4448', LAPEL = '#3e383c', VEST = '#9a7a44', VEST_FIGURE = '#6a5226', GREY = '#b4aa9e', GREY_LINE = '#857a6e', GOLD = '#d9b44a', SHIRT = '#f6f1e4';
const mirrored = svg => `${svg}<g transform="scale(-1 1)">${svg}</g>`; // drawn for his right side (our left), and again for his left
function magnate() {
  const line = 1.1;
  // the body: from the collar the shoulders slope out to the points of the shoulders; the sides drop under the arms
  const coat = `<path d="M-45 8 L-44 -70 C-46 -78 -48 -82 -50 -84 C-40 -92 -26 -97 -12 -100 L12 -100 C26 -97 40 -92 50 -84 C48 -82 46 -78 44 -70 L45 8 Z" fill="${COAT}" ${ink(line)}/>`;
  // his left arm (on our right) bent at the elbow, the hand up at his chest to show us what all this brings in: a fat
  // bundle of bank notes, a paper band round it, the back notes fanned. He holds it in his fist, his fingers round its
  // front.
  const RAISED = 'M44 -70 C45 -78 47 -82 50 -84 C58 -82 64 -74 67 -60 L61.4 -70.2 L70.6 -73.8 L82.5 -48.5 C84 -42 78 -38 72 -40 C62 -44 52 -56 44 -70 Z';
  const raised = `<path d="${RAISED}" fill="${SLEEVE}" ${ink(line)}/>`
    + `<path d="M56 -76 C60 -70 63 -64 65 -58 M76 -42 Q72 -44 71 -48 M77 -56 L72 -68" fill="none" stroke="${COAT_FOLD}" stroke-width="1" stroke-linecap="round"/>`
    + `<path d="M61.4 -70.2 L70.6 -73.8 L69.7 -76.1 L60.5 -72.5 Z" fill="${SHIRT}" ${ink(line * 0.7)}/>`; // a cuff
  const note = (dx, turn, face) => `<g transform="translate(55 -72) rotate(${turn}) translate(${dx} 0)"><path d="M-9 -36 H9 V0 H-9 Z" fill="${face ? NOTE : NOTE_EDGE}" ${ink(0.6)}/>`
    + (face ? `<path d="M-7.4 -34.4 H7.4 V-1.6 H-7.4 Z" fill="none" stroke="${NOTE_INK}" stroke-width="0.5"/><ellipse cx="0" cy="-17" rx="4.2" ry="5.4" fill="${NOTE_EDGE}" stroke="${NOTE_INK}" stroke-width="0.5"/>`
      + `<circle cx="0" cy="-18.8" r="1.8" fill="${NOTE_INK}"/><path d="M-3 -13.6 Q0 -16.8 3 -13.6" fill="${NOTE_INK}"/>` // a portrait
      + `<text x="0" y="-26.4" text-anchor="middle" font-family="'Playfair Display', Georgia, serif" font-size="4.4" font-weight="700" fill="${NOTE_INK}">100</text>`
      + `<path d="M-9.6 -9.6 H9.6 V-4.6 H-9.6 Z" fill="${SHIRT}" ${ink(0.6)}/><path d="M-6 -7.1 H6" stroke="${NOTE_INK}" stroke-width="0.9"/>` : '') + '</g>'; // the band
  const bundle = note(-1.4, -24, false) + note(-0.6, -18, false) + [4, 3, 2, 1].map(d => note(d * 0.9, -9, false)).join('') + note(0, -9, true)
    // his hand: the back of it at the bundle's edge, the four fingers wrapped round the bundle's front, one above the
    // other, each with its joint and nail, the little finger shortest; the thumb behind
    + `<path d="M61.6 -73 L69.7 -76.1 C71.8 -79.4 72.8 -83.6 71.8 -86.8 C70.8 -89 67.8 -89.2 66.2 -87.6 L65.4 -74.4 Z" fill="${SKIN}" ${ink(line * 0.8)}/>`
    + `<g transform="rotate(-9 66 -80)">` + [[-87.8, 57], [-84.6, 55.6], [-81.4, 56.4], [-78.2, 58.6]].map(([top, tip], k) => {
      const h = [3.1, 3.2, 3.1, 2.7][k], root = 67.8 - k * 0.3, mid = (tip + root) / 2 + 0.6;
      return `<path d="M${root} ${top} Q${fine((root + tip) / 2)} ${fine(top - 0.4)} ${fine(tip + h / 2)} ${fine(top + 0.2)} Q${fine(tip - 0.2)} ${fine(top + 0.2)} ${fine(tip - 0.2)} ${fine(top + h / 2)} Q${fine(tip - 0.2)} ${fine(top + h)} ${fine(tip + h / 2)} ${fine(top + h)} Q${fine((root + tip) / 2)} ${fine(top + h + 0.3)} ${root} ${fine(top + h)} Z" fill="${SKIN}" ${ink(0.6)}/>`
        + `<path d="M${fine(mid)} ${fine(top + 0.5)} q0.5 ${fine(h / 2 - 0.5)} 0 ${fine(h - 1)} M${fine(tip + 0.6)} ${fine(top + 0.8)} q1.2 0.2 1.4 ${fine(h / 2 - 0.8)}" fill="none" ${ink(0.4)}/>`; // a joint, a nail
    }).join('') + '</g>';
  const vest = `<path d="M-10 -97 L10 -97 C18 -72 28 -40 30 8 L-30 8 C-28 -40 -18 -72 -10 -97 Z" fill="${VEST}" ${ink(line)}/>`
    + [[-6, -78], [5, -74], [-9, -62], [3, -58], [11, -54], [-14, -46], [-4, -42], [8, -38], [16, -32], [-18, -26], [-8, -22], [5, -18], [15, -12], [-22, -8], [-12, -4]]
      .map(([x, y]) => `<path d="M${x} ${y} l2 2 m0 -2 l-2 2" stroke="${VEST_FIGURE}" stroke-width="0.6"/>`).join('') // its figure
    + [-84, -72, -60, -48, -36, -24, -12].map(y => `<circle cx="0" cy="${y}" r="1.2" fill="${LINE}"/>`).join('')
    + `<path d="M-20 -40 Q-10 -30 0 -47 Q10 -30 20 -40" fill="none" stroke="${GOLD}" stroke-width="1.1"/><path d="M0 -46 v5" stroke="${GOLD}" stroke-width="0.8"/><circle cx="0" cy="-39.4" r="1.9" fill="${GOLD}" ${ink(0.5)}/>`; // the watch chain, pocket to pocket, and its fob
  const lapels = mirrored(`<path d="M-10 -99 L-23 -94 L-19 -86 L-24 -83 L-16 -60 C-14 -74 -12 -87 -10 -99 Z" fill="${LAPEL}" ${ink(line)}/><path d="M-11.6 -96 L-21 -92.6" stroke="#6a6266" stroke-width="0.9"/>`
    + `<path d="M-16 -60 C-21 -40 -26 -18 -29 8" fill="none" ${ink(line)}/><circle cx="-21.6" cy="-40" r="1.2" fill="${COAT_FOLD}"/><circle cx="-25" cy="-22" r="1.2" fill="${COAT_FOLD}"/>`); // the open fronts and their buttons
  const neck = `<path d="M-9.6 -112 L-9.8 -97 L9.8 -97 L9.6 -112 Z" fill="${SKIN}" ${ink(line)}/><path d="M-4 -103 Q0 -101.4 4 -103" fill="none" ${ink(0.5)}/>`;
  const collar = `<path d="M-11 -102.4 Q0 -100.4 11 -102.4 L11.4 -95.6 Q0 -94 -11.4 -95.6 Z" fill="${SHIRT}" ${ink(line * 0.8)}/>`
    + mirrored(`<path d="M-1 -101.2 L-6.4 -101.8 L-4.2 -97.6 Z" fill="${SHIRT}" ${ink(line * 0.7)}/>`) // the wings, turned down
    + mirrored(`<path d="M0 -95.6 C-3 -98 -6.6 -98.2 -7.6 -95.6 C-6.6 -93 -3 -93.2 0 -95.6 Z" fill="${LINE}"/>`) + `<circle cx="0" cy="-95.6" r="1.3" fill="${GOLD}" ${ink(0.4)}/>`; // the tie and its pin
  const edge = y => -10 - 6 * (y + 99) / 39; // the lapel's front edge, roughly
  const knuckles = [[-24.4, -84.4], [-23.2, -80.1], [-22, -75.9], [-20.8, -71.6], [-19.4, -67.4]];
  const fingers = knuckles.slice(0, 4).map(([ax, ay], k) => {
    const [bx, by] = knuckles[k + 1], ea = edge(ay) + 0.8, eb = edge(by) + 0.8, bulge = 3.6 - k * 0.4;
    return `<path d="M${fine(ax)} ${fine(ay)} L${fine(ea)} ${fine(ay + 0.3)} Q${fine((ea + eb) / 2 + bulge)} ${fine((ay + by) / 2)} ${fine(eb)} ${fine(by - 0.3)} L${fine(bx)} ${fine(by)} Z" fill="${SKIN}" ${ink(0.6)}/>`;
  }).join('');
  // his right arm (on our left): the upper arm at his side, bent at the elbow, the forearm rising across his chest to
  // the hand that holds his lapel; knuckles out, the fingers over the lapel and curled round its edge
  const grip = `<path d="M-50 -84 C-57 -78 -59.4 -64 -58.4 -50 C-58 -41 -55 -32 -48 -31 C-45 -30.6 -43 -32 -42 -34 L-28 -61 L-34 -69 L-46.4 -52 C-44.4 -58 -43 -64 -42.4 -70 C-42 -76 -45.4 -82 -50 -84 Z" fill="${SLEEVE}" ${ink(line)}/>`
    + `<path d="M-52.6 -66 C-53.4 -58 -53 -50 -51 -43 M-49.4 -38 Q-46 -36.6 -44.4 -40 M-40 -44 L-35.4 -51.6" fill="none" stroke="${COAT_FOLD}" stroke-width="1" stroke-linecap="round"/>` // folds at the elbow, along the forearm
    + `<path d="M-34 -69 L-28 -61 L-26.6 -63 L-32.6 -71 Z" fill="${SHIRT}" ${ink(line * 0.7)}/>` // a cuff
    + `<path d="M-32.6 -71 L-24.4 -84.4 C-22.4 -84.8 -20.6 -80 -19.4 -67.4 L-26.6 -63 Z" fill="${SKIN}" ${ink(line * 0.8)}/>` // the back of his hand
    + `<path d="M${fine(edge(-84) + 1)} -82 Q${fine(edge(-76) + 6)} -76 ${fine(edge(-67) + 2)} -64.6 L${fine(edge(-67) - 1)} -66 Z" fill="${LINE}" opacity="0.35"/>` // their shadow on his waistcoat
    + fingers + `<path d="M-24.2 -82.8 q1.6 1.2 1.2 3 M-22.8 -78.4 q1.6 1.2 1.2 3 M-21.6 -74.2 q1.4 1.2 1.1 2.8" fill="none" ${ink(0.5)}/>`; // knuckles
  const face = mirrored(`<path d="M-15.6 -126.6 C-20.6 -129.6 -22 -121 -19 -116.4 C-18 -115 -16.6 -115 -15.6 -116" fill="${SKIN}" ${ink(line)}/><path d="M-17.6 -124.6 q-2 2.4 -0.6 5.4" fill="none" ${ink(0.5)}/>`) // ears
    + `<path d="M-15.6 -140 C-17 -131 -17.4 -121 -16.2 -114.6 C-14.8 -108 -8.8 -103.6 0 -103.6 C8.8 -103.6 14.8 -108 16.2 -114.6 C17.4 -121 17 -131 15.6 -140 Z" fill="${SKIN}" ${ink(line)}/>` // the face; the hat hides its top
    + mirrored(`<path d="M-15.6 -139 C-17 -132 -17.4 -124 -16.6 -118 C-16.2 -113.6 -14.6 -110 -12 -109.4 C-9.6 -109 -8.6 -111.4 -9 -113.6 C-9.6 -117.4 -11.6 -120 -12.6 -125 C-13 -129 -12.8 -134 -12.2 -139 Z" fill="${WHISKERS}" ${ink(line * 0.8)}/>`
      + `<path d="M-14.8 -132 q-0.6 5 0 9 M-14.6 -120 q0.6 4 3 7.4 M-12.4 -119 q0.8 2.6 2.4 4.6" fill="none" stroke="${GREY_LINE}" stroke-width="0.5"/>`) // grey hair over the temples, down into mutton-chop whiskers
    + `<path d="M-11 -130.6 C-9.4 -133.6 -6 -134.4 -2.8 -132.6 C-3 -131.6 -3.4 -131.2 -4 -131.2 C-6.4 -132 -8.6 -131.6 -11 -130.6 Z" fill="${GREY_LINE}" ${ink(0.4)}/>`
    + `<path d="M11.2 -132 C9.6 -135.6 6 -136.6 2.8 -134 C3 -133 3.4 -132.6 4 -132.6 C6.4 -133.8 8.8 -133.4 11.2 -132 Z" fill="${GREY_LINE}" ${ink(0.4)}/>` // bushy brows, one raised: he is enjoying this
    + mirrored(`<path d="M-9.8 -126.6 Q-6.8 -129.6 -3.4 -127 Q-6.6 -124.6 -9.8 -126.6 Z" fill="#fffaf0"/>`
      + `<circle cx="-6.4" cy="-126.9" r="1.55" fill="#6a5240"/><circle cx="-6.4" cy="-126.9" r="0.85" fill="${LINE}"/><circle cx="-5.9" cy="-127.5" r="0.45" fill="#fffdf4"/>`
      + `<path d="M-9.8 -126.6 Q-6.8 -129.6 -3.4 -127" fill="none" ${ink(0.9)}/>` // the lid
      + `<path d="M-9 -125 Q-6.6 -123.8 -4.2 -125" fill="none" ${ink(0.45)}/><path d="M-10.6 -126.8 l-1.4 -0.6 M-10.4 -125.6 l-1.4 0.6" fill="none" ${ink(0.35)}/>`) // the cheek lifted, laughter lines: eyes open, bright and amused
    + `<path d="M-1.4 -129 C-1.8 -124 -2.6 -121 -3.2 -119.2" fill="none" ${ink(0.6)}/>` // the nose, lit from our right
    + mirrored(`<path d="M-2.6 -119.8 Q-5.8 -119.2 -5 -116.4 Q-4.4 -115.4 -3.4 -115.8" fill="none" ${ink(0.6)}/>`) // its wings
    + `<ellipse cx="0.6" cy="-118.4" rx="1.4" ry="0.9" fill="#fff6e8" opacity="0.7"/>` // the light on its tip
    + `<path d="M-4 -117 Q-2.6 -115.2 -1 -116 Q0 -115.2 1 -116 Q2.6 -115.2 4 -117" fill="none" ${ink(0.7)}/>`
    + mirrored(`<path d="M-4.6 -115.8 Q-10.4 -114.6 -11 -111" fill="none" ${ink(0.45)}/><path d="M-10.4 -113.8 q-1.2 0.4 -1.6 1.6" fill="none" ${ink(0.6)}/><path d="M-12 -120.6 Q-10 -118.4 -7.6 -118.8" fill="none" ${ink(0.4)}/>`) // smile lines, the cheeks lifted
    // his mouth, open in a laugh just under the moustache, drawn the ligne-claire way: one outline, a band of upper
    // teeth, the dark of the mouth, the tongue and just the edge of the lower teeth, and a line for the lower lip
    + `<path d="M-9.2 -112.8 Q0 -111.4 9.2 -112.8 Q6.4 -105.6 0 -105.4 Q-6.4 -105.6 -9.2 -112.8 Z" fill="#5a2420" ${ink(0.7)}/>`
    + `<path d="M-8.4 -112.6 Q0 -111.2 8.4 -112.6 Q8 -111.6 7.6 -110.8 Q0 -109.8 -7.6 -110.8 Q-8 -111.6 -8.4 -112.6 Z" fill="${SHIRT}"/>`
    + `<path d="M-5.4 -106.8 Q0 -109.6 5.4 -106.8 Q0 -105.6 -5.4 -106.8 Z" fill="#a8564a"/>` // the tongue
    + `<path d="M-4.4 -106.4 Q0 -107.2 4.4 -106.4 Q2.4 -105.6 0 -105.6 Q-2.4 -105.6 -4.4 -106.4 Z" fill="${SHIRT}"/>` // the edge of the lower teeth
    + `<path d="M-5 -103.4 Q0 -102 5 -103.4" fill="none" ${ink(0.55)}/><path d="M-2.4 -101.6 Q0 -101 2.4 -101.6" fill="none" stroke="#d8b890" stroke-width="0.8"/>` // the lower lip, and the light under it
    + mirrored(`<path d="M0 -115 C-3 -116.4 -8 -115.8 -10.8 -111.6 C-7.8 -112.6 -3.8 -112.8 0 -112.4 Z" fill="${WHISKERS}" ${ink(0.7)}/><path d="M-2 -114.2 l-1 1.4 M-4.4 -114.2 l-1.2 1.4 M-6.6 -113.2 l-1 1.2" stroke="${GREY_LINE}" stroke-width="0.4"/>`); // a neat moustache
  const hat = `<g transform="rotate(-4 0 -138)">`
    + `<path d="M-15.6 -138 L-17.2 -170 C-6 -172.4 6 -172.4 17.2 -170 L15.6 -138 Z" fill="#1e1c1e" ${ink(line)}/>`
    + `<path d="M-15.8 -141.6 L15.8 -141.6 L16.1 -147 L-16.1 -147 Z" fill="#4a4448"/>` // the band
    + `<path d="M-9.6 -150 L-10.6 -166" stroke="#7a7478" stroke-width="2.2" stroke-linecap="round" opacity="0.8"/>` // the sheen of the silk
    + `<path d="M-24 -142 Q-21 -135.8 -12 -136.6 L12 -136.6 Q21 -135.8 24 -142 Q19 -138.8 0 -139 Q-19 -138.8 -24 -142 Z" fill="#1e1c1e" ${ink(line)}/></g>`; // its curled brim, low over his brows
  // To lift him off the train behind him (which is drawn a little lighter, too): a heavier contour around the whole of
  // him, as a foreground figure has in ligne claire.
  const head = (inner, outer = '') => `<g transform="translate(0 -97) scale(1.12) translate(0 97)">${outer}<g transform="rotate(-3 0 -104)">${inner}</g></g>`;
  const contour = `<g fill="${LINE}" stroke="${LINE}" stroke-width="3.4" stroke-linejoin="round">`
    + ['M-45 8 L-44 -70 C-46 -78 -48 -82 -50 -84 C-40 -92 -26 -97 -12 -100 L12 -100 C26 -97 40 -92 50 -84 C48 -82 46 -78 44 -70 L45 8 Z',
      RAISED,
      'M-50 -84 C-57 -78 -59.4 -64 -58.4 -50 C-58 -41 -55 -32 -48 -31 C-45 -30.6 -43 -32 -42 -34 L-28 -61 L-34 -69 L-46.4 -52 C-44.4 -58 -43 -64 -42.4 -70 C-42 -76 -45.4 -82 -50 -84 Z']
      .map(d => `<path d="${d}"/>`).join('')
    + head(mirrored(`<path d="M-15.6 -126.6 C-20.6 -129.6 -22 -121 -19 -116.4 C-18 -115 -16.6 -115 -15.6 -116 Z"/>`)
      + `<path d="M-15.6 -140 C-17 -131 -17.4 -121 -16.2 -114.6 C-14.8 -108 -8.8 -103.6 0 -103.6 C8.8 -103.6 14.8 -108 16.2 -114.6 C17.4 -121 17 -131 15.6 -140 Z"/>`
      + `<g transform="rotate(-4 0 -138)"><path d="M-15.6 -138 L-17.2 -170 C-6 -172.4 6 -172.4 17.2 -170 L15.6 -138 Z"/><path d="M-24 -142 Q-21 -135.8 -12 -136.6 L12 -136.6 Q21 -135.8 24 -142 Q19 -138.8 0 -139 Q-19 -138.8 -24 -142 Z"/></g>`,
      `<path d="M-9.6 -112 L-9.8 -97 L9.8 -97 L9.6 -112 Z"/>`) + '</g>';
  return contour + coat + vest + lapels + head(`${face}${hat}`, `${neck}${collar}`) + raised + bundle + grip;
}

// ---------- the train: the game's engine, and carriages drawn for this picture ----------
// An American day coach of the 1850s, in its own box (120 by 80, its rail at 70, like the game's pictures): a
// clerestory roof with little windows and lamp chimneys, the railroad's name on the letterboard (turned back to read
// right in the mirrored picture), arched windows with passengers in them, panelled sides, open platforms with railings
// and steps at both ends, a brake wheel at the back, truss rods under the floor and two four-wheeled trucks on springs.
const WOOD = '#8a3a26', WOOD_LIGHT = '#a24a2c', ROOF = '#3a3430', GLASS = '#d9dccb', IRON = '#2a2622', BRASS = '#c9a24a';

function coachWheel(cx) {
  const cy = 70 - 6.2;
  let spokes = '';
  for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; spokes += `M${cx} ${fine(cy)} L${fine(cx + Math.cos(a) * 5)} ${fine(cy + Math.sin(a) * 5)} `; }
  return `<circle cx="${cx}" cy="${fine(cy)}" r="6.2" fill="${IRON}" ${ink(0.6)}/><path d="${spokes}" stroke="#4a443e" stroke-width="0.5"/><circle cx="${cx}" cy="${fine(cy)}" r="5.2" fill="none" stroke="#4a443e" stroke-width="0.4"/><circle cx="${cx}" cy="${fine(cy)}" r="1.4" fill="${BRASS}" ${ink(0.3)}/>`;
}
function truck(x) { // x: its front wheel's centre
  const springs = [0, 1, 2].map(k => `<ellipse cx="${x + 6.5}" cy="${fine(56.6 + k * 1.15)}" rx="2.4" ry="0.6" fill="#5a524a" ${ink(0.25)}/>`).join('');
  return `<rect x="${x - 5}" y="58.6" width="23" height="2.6" rx="0.8" fill="${IRON}" ${ink(0.4)}/>${springs}`
    + `<rect x="${x - 1.4}" y="61.4" width="2.8" height="2.4" fill="#4a443e" ${ink(0.3)}/><rect x="${x + 11.6}" y="61.4" width="2.8" height="2.4" fill="#4a443e" ${ink(0.3)}/>`
    + coachWheel(x) + coachWheel(x + 13);
}
function platform(x0, { brake = false } = {}) { // an open end platform from x0, 8 wide
  const posts = [x0 + 1, x0 + 4, x0 + 7].map(x => `<rect x="${x - 0.35}" y="41.5" width="0.7" height="12.5" fill="${IRON}"/>`).join('');
  return `<rect x="${x0}" y="53.4" width="8" height="2.2" fill="#5a3a26" ${ink(0.4)}/>`
    + `<rect x="${x0 + 1.5}" y="57.4" width="5" height="1" fill="#5a3a26" ${ink(0.3)}/><rect x="${x0 + 1.5}" y="60.6" width="5" height="1" fill="#5a3a26" ${ink(0.3)}/>`
    + `<path d="M${x0 + 1.5} 55.6 V61.6 M${x0 + 6.5} 55.6 V61.6" ${ink(0.35)}/>`
    + posts + `<path d="M${x0} 41.6 H${x0 + 8} M${x0} 47.5 H${x0 + 8}" ${ink(0.55)}/>`
    + (brake ? `<path d="M${x0 + 4} 41.6 V37" ${ink(0.5)}/><circle cx="${x0 + 4}" cy="36.4" r="2.6" fill="none" ${ink(0.55)}/><path d="M${x0 + 1.4} 36.4 H${x0 + 6.6} M${x0 + 4} 33.8 V39" ${ink(0.3)}/>` : '');
}
function conductor(x) { // standing on the front platform before its railing, his hand on the rail, looking ahead
  const r = 2.2, y = 36.6;
  return `<rect x="${fine(x - 1.5)}" y="47" width="1.4" height="6.6" fill="#2a3440" ${ink(0.25)}/><rect x="${fine(x + 0.2)}" y="47" width="1.4" height="6.6" fill="#2a3440" ${ink(0.25)}/>`
    + head(x, y, r, { nose: 1.15, droop: 0.2 }) + moustache(x, y, r, { walrus: true })
    + `<path d="M${fine(x - 2.3)} 48.4 C${fine(x - 2.5)} 42.4 ${fine(x - 1.6)} 39.4 ${x} 39.3 C${fine(x + 1.7)} 39.4 ${fine(x + 2.5)} 42.4 ${fine(x + 2.3)} 48.4 Z" fill="#2a3440" ${ink(0.28)}/>`
    + [41.4, 43.4, 45.4].map(cy => `<circle cx="${fine(x + 1)}" cy="${cy}" r="0.34" fill="${BRASS}"/>`).join('')
    + `<path d="M${fine(x + 1.5)} 41.2 Q${fine(x + 3.4)} 43.6 ${fine(x + 3.6)} 47.4" fill="none" stroke="#2a3440" stroke-width="1.05" stroke-linecap="round"/><circle cx="${fine(x + 3.6)}" cy="47.6" r="0.55" fill="${SKIN}" ${ink(0.15)}/>`
    + HATS.cap(x, y, r, '#2a3440') + `<rect x="${fine(x - 0.2)}" y="${fine(y - r * 0.95)}" width="0.9" height="0.6" fill="${BRASS}"/>`;
}
function coach(name, seats, { conductorAt = null } = {}) { // name: unique in the picture, for the windows' clip paths
  const windows = seats.map((who, i) => {
    const x = 15 + i * 11.4, id = `hero-${name}-pane-${i}`;
    const pane = `M${x} 43.2 V35.4 A3.4 3.4 0 0 1 ${fine(x + 6.8)} 35.4 V43.2 Z`;
    return `<clipPath id="${id}"><path d="${pane}"/></clipPath><path d="${pane}" fill="${GLASS}"/><g clip-path="url(#${id})">${PASSENGERS[who](x + 3.2, 38.9, 2.05)}</g>`
      + `<path d="${pane}" fill="none" stroke="#e8d8b0" stroke-width="0.9"/><path d="${pane}" fill="none" ${ink(0.4)}/>${REACHING[who]?.(x + 3.2, 38.9, 2.05) ?? ''}`;
  }).join('');
  const panels = seats.map((who, i) => `<rect x="${fine(15 + i * 11.4)}" y="46.2" width="6.8" height="5.6" rx="0.6" fill="none" stroke="#5a2414" stroke-width="0.35"/>`).join('');
  const clerestory = Array.from({ length: 14 }, (_, k) => `<rect x="${fine(19 + k * 6)}" y="16.2" width="3.4" height="2.2" fill="${GLASS}" ${ink(0.25)}/>`).join('');
  const lettering = `<text x="60" y="29.3" text-anchor="middle" transform="matrix(-1 0 0 1 120 0)" font-family="'Playfair Display', Georgia, serif" font-weight="700" font-size="4.3" letter-spacing="1.1" fill="#e8c068">IRON ROAD</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80">`
    + `<path d="M20 57.4 L40 63.2 H80 L100 57.4 M40 57.4 V63.2 M80 57.4 V63.2" fill="none" ${ink(0.5)}/>` // truss rods and queen posts
    + truck(18) + truck(89)
    + `<rect x="6" y="53.6" width="108" height="3.8" fill="${IRON}" ${ink(0.5)}/>`
    + `<rect x="-2.5" y="54.2" width="3" height="1.6" fill="${IRON}"/><rect x="119.5" y="54.2" width="3" height="1.6" fill="${IRON}"/>` // couplers
    + platform(0, { brake: true }) + platform(112)
    + `<rect x="8" y="24" width="104" height="29.8" fill="${WOOD}" ${ink(0.6)}/>`
    + `<rect x="8" y="24" width="104" height="6.6" fill="${WOOD_LIGHT}" ${ink(0.45)}/>` + lettering
    + `<path d="M8 44.6 H112" stroke="#5a2414" stroke-width="0.5"/>` + panels + windows
    + `<path d="M2 24.4 Q2 21.4 8 20.6 H112 Q118 21.4 118 24.4 Z" fill="${ROOF}" ${ink(0.55)}/>` // the lower roof, over the platforms too
    + `<rect x="15" y="15.2" width="90" height="5.4" fill="${WOOD_LIGHT}" ${ink(0.45)}/>${clerestory}`
    + `<path d="M12 15.6 Q13 12.6 18 12.2 H102 Q107 12.6 108 15.6 Z" fill="${ROOF}" ${ink(0.5)}/>`
    + [33, 60, 87].map(x => `<rect x="${x - 0.9}" y="9.2" width="1.8" height="3.2" fill="${IRON}" ${ink(0.25)}/><rect x="${x - 1.4}" y="8.6" width="2.8" height="0.9" fill="${IRON}" ${ink(0.2)}/>`).join('') // lamp chimneys
    + (conductorAt == null ? '' : conductor(conductorAt))
    + `</svg>`;
}

// the train: the engine (its front at x `front`), its tender, a coach and the next one going out of the picture
function train(front) {
  const engine = LOCOS.find(loco => loco.id === 'american'), left = locoLeft(engine);
  const art = locoArt(engine, { rail: false }).replace(/<\/svg>$/, `${touches()}</svg>`); // standing still
  // where its smoke comes from: where the running engine's puffs start, at the top of its chimney
  const [, cx, cy] = locoArt(engine, { moving: true, rail: false }).match(/class="steam" cx="([\d.]+)" cy="([\d.]+)"/).map(Number);
  const ex = front - (200 - left) * SCALE, gap = 3 * SCALE;
  const first = ex - gap - 120 * SCALE, second = first - gap - 120 * SCALE;
  const couple = x => `<rect x="${num(x)}" y="${num(RAIL_Y - 15.2 * SCALE)}" width="${num(gap)}" height="${num(1.6 * SCALE)}" fill="#1a1816"/>`;
  const parts = nest(coach('second', ['lady', 'gentleman', 'nobody', 'boy', 'clerk', 'reader', 'nobody', 'gentleman']), second, 120, '0 0 120 80') + couple(first - gap)
    + nest(coach('first', ['clerk', 'lady', 'gentleman', 'nobody', 'reader', 'boy', 'waver', 'lady'], { conductorAt: 115 }), first, 120, '0 0 120 80') + couple(ex - gap)
    + nest(art, ex, 200 - left, `${left} 0 ${200 - left} 80`);
  return { svg: parts, chimney: [ex + (cx - left) * SCALE, RAIL_Y - 70 * SCALE + cy * SCALE] };
}

// Touches for this picture only, on the engine as the game draws it (in its own coordinates, so they stay on it): the
// driver leaning out of the cab, his forearm over the side; the fireman's face lit by the fire; the headlamp lit;
// steam spurting from the cylinders' drain cocks.
function touches() {
  const driver = head(95, 19.2, 2.6, { nose: 1.2, droop: 0.3 }) + moustache(95, 19.2, 2.6, { walrus: true }) + dressed(95, 19.2, 2.6, 23.6, '#3a4a5a', { tie: '#a33a2a' })
    + HATS.cap(95, 19.2, 2.6) + `<rect x="93.2" y="22.8" width="4.6" height="1.8" rx="0.9" fill="#3a4a5a" ${ink(0.28)}/><rect x="97.4" y="22.9" width="1.7" height="1.5" rx="0.7" fill="${SKIN}" ${ink(0.22)}/>`; // his forearm along the sill
  const fireman = head(86.4, 20.1, 2.4, { skin: '#e0a070', nose: 0.95, chin: 1.1 }) + dressed(86.4, 20.1, 2.4, 23.6, '#4a3a2e') + HATS.cap(86.4, 20.1, 2.4, '#4a3a2e');
  const lamp = `<path d="M184.5 20.6 L236 11 L236 34 L184.5 23.6 Z" fill="url(#hero-beam)"/><circle cx="183.6" cy="22" r="7" fill="url(#hero-lamp)"/>`;
  const wisps = [['f', 172], ['b', 180]].flatMap(([way, x]) => [0, 0.43, 0.86].map(delay =>
    `<circle class="hero-wisp ${way}" cx="${x}" cy="56" r="2.2" fill="#f4efe4" style="animation-delay:${delay + (way === 'b' ? 0.2 : 0)}s"/>`)).join('');
  return driver + fireman + lamp + wisps;
}

// a semaphore signal on the far side of the line, its arm raised: the way is clear (a little bigger than life, like
// the train)
function signal(x, foot) {
  const top = foot - 104, arm = `<g transform="rotate(-40 ${x} ${top + 12})"><path d="M${x} ${top + 9.6} h30 v5 h-30 Z" fill="#c8553d" ${ink(0.7)}/><path d="M${x + 22} ${top + 9.6} h3.6 v5 h-3.6 Z" fill="#f4ecd2"/></g>`;
  return `<path d="M${x - 5} ${foot} h10 l-1.6 -4 h-6.8 Z" fill="#5a5048" ${ink(0.7)}/>`
    + `<path d="M${x - 1.8} ${foot - 4} L${x - 1.2} ${top} H${x + 1.2} L${x + 1.8} ${foot - 4} Z" fill="#4a4440" ${ink(0.7)}/>`
    + Array.from({ length: 12 }, (_, k) => `<path d="M${x - 4.4} ${foot - 8 - k * 7.4} h3" stroke="#4a4440" stroke-width="0.7"/>`).join('') // the ladder's rungs
    + `<path d="M${x - 4.4} ${foot - 4} V${top + 16} M${x - 1.4} ${foot - 4} V${top + 16}" fill="none" stroke="#4a4440" stroke-width="0.5"/>`
    + arm + `<circle cx="${x}" cy="${top + 12}" r="2" fill="#3a3430" ${ink(0.5)}/>`
    + `<path d="M${x - 2} ${top + 22} h-7 v8 h7 Z" fill="#3a3430" ${ink(0.6)}/><circle cx="${x - 5.5}" cy="${top + 26}" r="2.2" fill="#fff3c4"/>` // the lamp
    + `<path d="M${x - 2.4} ${top} h4.8 l-2.4 -6 Z" fill="#3a3430" ${ink(0.6)}/>`; // the finial
}

// the low sun glinting on the rail ahead of the train
const glints = from => [[8, 9], [26, 14], [52, 6], [70, 12], [96, 8], [118, 13], [142, 7]]
  .map(([dx, w]) => `M${num(from + dx)} ${RAIL_Y + 0.4} h${w}`).join(' ');

// The train stands, its fire up: smoke rising from the chimney, puff after puff, each one swelling and thinning as
// it climbs and drifts back on a light breeze. Every puff takes the same path, a little differently (its own drift,
// rise and size), and starts at its own moment, so the column is always full.
const SMOKE_PUFFS = 14, SMOKE_SECONDS = 9;
function smoke([x, y]) {
  const rng = makeRng('smoke');
  return Array.from({ length: SMOKE_PUFFS }, (_, k) => {
    const dx = -(40 + rng() * 50), dy = -(105 + rng() * 40), size = 4.2 + rng() * 2;
    const delay = -(k * SMOKE_SECONDS / SMOKE_PUFFS + rng() * 0.3);
    return `<circle class="hero-smoke" cx="${num(x + (rng() - 0.5) * 2)}" cy="${num(y - 2)}" r="5" fill="${k % 2 ? '#f6f1e6' : '#e9e1cf'}" `
      + `style="--dx:${num(dx)}px;--dy:${num(dy)}px;--s:${num(size)};animation-delay:${delay.toFixed(2)}s"/>`;
  }).join('');
}
const SMOKE_STYLE = `.hero-smoke{transform-box:fill-box;transform-origin:center;opacity:0;animation:hero-smoke ${SMOKE_SECONDS}s linear infinite}`
  + '@keyframes hero-smoke{0%{transform:translate(0,0) scale(.5);opacity:0}6%{opacity:.9}'
  + '40%{transform:translate(calc(var(--dx)*.3),calc(var(--dy)*.45)) scale(calc(var(--s)*.5));opacity:.7}'
  + '100%{transform:translate(var(--dx),var(--dy)) scale(var(--s));opacity:0}}';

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
// every colour in some markup, changed by `change` ([r, g, b] to [r, g, b])
const recoloured = (svg, change) => svg
  .replace(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g, (match, hex) => hexOf(change(channelsOf(hex))))
  .replace(/rgba?\(([^)]+)\)/g, (match, args) => {
    const [r, g, b, a] = args.split(',').map(Number);
    return a === undefined ? hexOf(change([r, g, b])) : `rgba(${change([r, g, b]).join(',')},${a})`;
  });
const sepia = svg => recoloured(svg, inked);
// a little lighter, as further off: the train behind the magnate, so that he stands out against it
const hazed = svg => recoloured(svg, channels => channels.map(c => Math.round(c + (255 - c) * 0.14)));

// ---------- the picture ----------
export function introArt() {
  const rng = makeRng('morning');
  const rail = train(452); // the engine's front at x 452, its carriages trailing out of the picture
  const town = [[462, 9, 8], [475, 10, 8], [520, 10, 7], [533, 12, 9], [548, 9, 8], [452, 8, 6]]
    .map(([x, w, h], i) => house(x, rightHill(x + w / 2) + 1.5, w, h, rng, { smoke: i === 1 || i === 3 })).join('');
  const hillTrees = [[60, 3.2], [74, 2.6], [168, 3], [205, 2.4], [384, 2.8], [400, 2.4], [548, 2.8]]
    .map(([x, size]) => tree(x, (x < 300 ? leftHill(x) : rightHill(x)) + 14, size, rng)).join('');
  const wood = [12, 20, 28, 37, 45, 24, 33].map((x, i) => tree(x, leftHill(x) + (i < 5 ? 9 : 4), 3.4 + (i % 3) * 0.5, rng)).join('');
  const meadowTrees = [[218, 3.4], [330, 3], [345, 2.6], [470, 3.6], [520, 3]].map(([x, size]) => tree(x, valley(x) + 19, size, rng)).join('');
  const poplars = [404, 409, 548].map(x => poplar(x, rightHill(x) + 3, 3.4)).join('');
  const birds = [[150, 38], [161, 33], [171, 41]].map(([x, y]) => `M${x} ${y} q3 -3 6 0 q3 -3 6 0`).join(' ');
  const tufts = Array.from({ length: 34 }, () => { const x = rng() * W, y = RAIL_Y + 14 + rng() * (H - RAIL_Y - 16); return `M${num(x)} ${num(y)} q-0.4 -1.6 -1.4 -2.6 M${num(x)} ${num(y)} q0.2 -1.8 0.9 -3`; }).join(' ');
  const flowers = Array.from({ length: 26 }, () => `<circle cx="${num(rng() * W)}" cy="${num(RAIL_Y + 13 + rng() * (H - RAIL_Y - 15))}" r="1.1" fill="${['#f4ecd2', '#e8c44e', '#c8553d'][Math.floor(rng() * 3)]}"/>`).join('');
  const clouds = [[92, 46, 1], [306, 30, 0.75], [392, 56, 0.55]].map(([x, y, s]) => {
    const billows = [[-18, -2, 8], [-6, -8, 11], [9, -11, 12], [24, -6, 9], [35, -1, 6]];
    return `<ellipse cx="${num(x + 8 * s)}" cy="${num(y + 2 * s)}" rx="${num(34 * s)}" ry="${num(6 * s)}" fill="#e7dfcf" opacity="0.8"/>`
      + billows.map(([dx, dy, r]) => `<circle cx="${num(x + dx * s)}" cy="${num(y + dy * s)}" r="${num(r * s)}" fill="#fffaf0"/>`).join('')
      + `<ellipse cx="${num(x + 8 * s)}" cy="${num(y - 1 * s)}" rx="${num(32 * s)}" ry="${num(5 * s)}" fill="#fffaf0"/>`;
  }).join('');

  return sepia(`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="A railroad magnate in a top hat smiles at us, one hand on his lapel and the other holding up a fat bundle of bank notes, in front of his steam train, standing in a valley in the morning below a town on a hill, smoke rising from its chimney" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="hero-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc2d6"/><stop offset="0.55" stop-color="#d6e4de"/><stop offset="1" stop-color="#f6e7c2"/></linearGradient>
      <radialGradient id="hero-sun" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff8dc"/><stop offset="0.25" stop-color="#fdf0c8" stop-opacity="0.9"/><stop offset="1" stop-color="#f6e7c2" stop-opacity="0"/></radialGradient>
      <linearGradient id="hero-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8cdc0"/><stop offset="1" stop-color="#cdd9c6"/></linearGradient>
      <linearGradient id="hero-near" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fb894"/><stop offset="1" stop-color="#b3c59f"/></linearGradient>
      <linearGradient id="hero-meadow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a7ba68"/><stop offset="1" stop-color="#86a550"/></linearGradient>
      <linearGradient id="hero-bank" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7f9f4c"/><stop offset="1" stop-color="#557a33"/></linearGradient>
      <radialGradient id="hero-vignette" cx="0.5" cy="0.45" r="0.75"><stop offset="0.6" stop-color="#2b2116" stop-opacity="0"/><stop offset="1" stop-color="#2b2116" stop-opacity="0.28"/></radialGradient>
      <pattern id="hero-hatch" width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0 V4.5" stroke="${INK}" stroke-width="0.6" opacity="0.32"/></pattern>
      <pattern id="hero-hatch-fine" width="3.6" height="3.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-25)"><path d="M0 0 V3.6" stroke="${INK}" stroke-width="0.5" opacity="0.22"/></pattern>
      <pattern id="hero-grain" width="97" height="61" patternUnits="userSpaceOnUse">${grain()}</pattern>
      <radialGradient id="hero-lamp"><stop offset="0" stop-color="#fffbe6"/><stop offset="0.3" stop-color="#fff3c4" stop-opacity="0.8"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></radialGradient>
      <linearGradient id="hero-beam"><stop offset="0" stop-color="#fff6d6" stop-opacity="0.55"/><stop offset="1" stop-color="#fff6d6" stop-opacity="0"/></linearGradient>
      <style>${SMOKE_STYLE}.hero-wisp{transform-box:fill-box;transform-origin:center;opacity:0;animation:2.6s ease-out infinite}.hero-wisp.f{animation-name:hero-wisp-f}.hero-wisp.b{animation-name:hero-wisp-b}@keyframes hero-wisp-f{0%{transform:translate(0,0) scale(.4);opacity:0}12%{opacity:.85}100%{transform:translate(17px,7px) scale(2.8);opacity:0}}@keyframes hero-wisp-b{0%{transform:translate(0,0) scale(.4);opacity:0}12%{opacity:.8}100%{transform:translate(-14px,7px) scale(2.5);opacity:0}}</style>
      <clipPath id="hero-frame"><rect width="${W}" height="${H}" rx="8"/></clipPath>
    </defs>
    <g clip-path="url(#hero-frame)"><g transform="matrix(-1 0 0 1 ${W} 0)">
      <rect width="${W}" height="${H}" fill="url(#hero-sky)"/>
      <circle cx="472" cy="62" r="100" fill="url(#hero-sun)"/>
      ${clouds}
      <path d="${birds}" fill="none" stroke="${INK}" stroke-width="0.9" opacity="0.55"/>
      <path d="${land(farRidge, 0, W)}" fill="url(#hero-far)"/>
      <path d="${land(nearRidge, 0, W)}" fill="url(#hero-near)"/><path d="${land(nearRidge, 0, W)}" fill="url(#hero-hatch-fine)"/>
      <path d="${land(leftHill, 0, 300)}" fill="${GRASS[1]}"/>${fields(leftHill, 0, 300, rng)}
      <path d="${land(leftHill, 0, 300)}" fill="url(#hero-hatch)" opacity="0.55"/>
      ${wood}
      <path d="${land(rightHill, 300, W)}" fill="${GRASS[1]}"/>${fields(rightHill, 300, W, rng)}
      <path d="${land(rightHill, 300, W)}" fill="url(#hero-hatch)" opacity="0.55"/>
      ${poplars}${church(489, rightHill(503) + 1.5)}${town}${hillTrees}
      <path d="${land(valley, 0, W)}" fill="url(#hero-meadow)"/>
      ${meadowTrees}
      <rect y="${100 + DY}" width="${W}" height="${RAIL_Y - 100 - DY}" fill="url(#hero-grain)"/>
      <path d="M0 ${RAIL_Y - 12} Q${W / 2} ${RAIL_Y - 16} ${W} ${RAIL_Y - 12} V${RAIL_Y} H0 Z" fill="#8fab56"/>
      ${signal(478, RAIL_Y - 8)}
      ${track()}<path d="${glints(455)}" stroke="#fffdf0" stroke-width="0.9" stroke-linecap="round" opacity="0.9"/>
      ${smoke(rail.chimney)}${hazed(rail.svg)}
      <path d="M0 ${RAIL_Y + 9} H${W} V${H} H0 Z" fill="url(#hero-bank)"/>
      <rect y="${RAIL_Y + 9}" width="${W}" height="${H - RAIL_Y - 9}" fill="url(#hero-grain)"/>
      <rect y="${RAIL_Y + 9}" width="${W}" height="${H - RAIL_Y - 9}" fill="url(#hero-hatch)"/>
      <path d="${tufts}" stroke="#4a6e2c" stroke-width="0.7" stroke-linecap="round" opacity="0.45"/>${flowers}
    </g>
    <g transform="translate(352 ${H + 44}) scale(1.28)">${magnate()}</g>
    <rect width="${W}" height="${H}" fill="url(#hero-vignette)"/></g>
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="8" fill="none" stroke="${INK}" stroke-width="1.5"/>
  </svg>`);
}
