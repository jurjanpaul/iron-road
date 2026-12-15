// The title screen's picture: the opening day of a line. A morning in the valley, painted in the map's own colours (the
// terrain's grass, the towns' roofs, its trees). An engine stands on the line in front, flags on its buffer beam, its
// smoke rising, a full coach behind it; people from the town on the hill have come down the path to the fence to
// cheer it; and before it all stands its owner, the magnate, laughing, a carnation in his buttonhole and two bundles
// of bank notes in his fist. Then printed in sepia, in the paper's inks, so the colour of the game itself comes as a
// surprise. Plain SVG; no images to load.
// Everything in it agrees. One manner of drawing for all that is near (engine, coach and people: fine ink outlines,
// flat colours, the parts all there); the light comes from one side (the left as printed); the breeze blows one way
// (the smoke, the flags, the handkerchiefs); and nothing behind the train stands so as to seem a part of it.
import { ROOFS } from './render/house.js';
import { makeRng } from './rng.js';

const W = 560, H = 269;
const RAIL_Y = 238, SCALE = 1.8; // the line along the front (the top of its near rail), and the size of the train on it (nearly twice the game's)
// The train's wheels rest on the rail by their treads; their flanges, inside the rail, reach below its top: seen from the
// side, the near rail runs in front of the bottom of each wheel. So the train stands RAIL_HEAD lower than the rail's
// top, and the near rail, that deep, is drawn over it.
const RAIL_HEAD = 1.5, WHEELS_Y = RAIL_Y + RAIL_HEAD;
const DY = 16; // all the land is laid this much lower, under a taller sky
const num = n => +n.toFixed(1);
const fine = n => +n.toFixed(2); // for the small parts of figures and carriages

// the map's colours (terrain.js, house.js), and the morning's
const GRASS = ['#b3bd6c', '#7f9f4c', '#d2c07a', '#99ad5a', '#a9b866']; // dry, lush, ripe, between
const FOREST = '#587a37';
const TREES = ['#3d6a2c', '#4a7733', '#355f29', '#56803a'];
const WALLS = ['#efe5cb', '#e6d6b2', '#dccaa2'];
const INK = '#2b2116';
const SUN_X = 472; // where the morning light comes from, high in the haze (before the picture is turned about): what faces it is lit

// ---------- shapes ----------
// a ridge as a function of x, sampled into points; a polyline through points
const sample = (ridge, x0, x1, step = 3) => {
  const points = [];
  for (let x = x0; x < x1; x += step) points.push([x, num(ridge(x))]);
  return [...points, [x1, num(ridge(x1))]];
};
const polyline = points => points.map(([x, y], i) => `${i ? 'L' : 'M'}${num(x)} ${num(y)}`).join(' ');
// the land under a ridge, down to the bottom of the picture
const land = (ridge, x0, x1) => `${polyline(sample(ridge, x0, x1))} L${x1} ${H} L${x0} ${H} Z`;
// the strip between two depths under a ridge, from x0 to x1 (a field on a hillside)
const strip = (ridge, x0, x1, top, bottom) =>
  `${polyline(sample(x => ridge(x) + top, x0, x1))} ${polyline(sample(x => ridge(x) + bottom, x0, x1).reverse()).replace(/^M/, 'L')} Z`;

// ---------- the land ----------
const farRidge = x => DY + 80 + 7 * Math.sin(x / 61) + 4 * Math.sin(x / 23 + 1);
const nearRidge = x => DY + 94 + 6 * Math.sin(x / 47 + 2) + 3 * Math.sin(x / 17);
const leftHill = x => DY + 79 + 0.00118 * (x - 90) ** 2 + 2.5 * Math.sin(x / 19); // (the skyline behind the coach: well clear of its roof)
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
    hedges += polyline(sample(at => ridge(at) + bottom, x0, x1, 6)) + ' ';
  }
  const hedge = `<path d="${hedges}" fill="none" stroke="${FOREST}" stroke-width="1.4" stroke-dasharray="0.1 3.8" stroke-linecap="round" opacity="0.28"/>`;
  return shapes + hedge;
}

// a tree as the map draws them, seen from the side: a trunk, a round crown lit on the side of the sun, its shadow
// falling away from it
function tree(x, ground, size, rng) {
  const crown = TREES[Math.floor(rng() * TREES.length)];
  const r = size, sun = x < SUN_X ? 1 : -1;
  return `<ellipse cx="${num(x - sun * r * 0.45)}" cy="${num(ground + r * 0.08)}" rx="${num(r * 1.1)}" ry="${num(r * 0.28)}" fill="rgba(25,35,15,0.25)"/>`
    + `<rect x="${num(x - r * 0.12)}" y="${num(ground - r * 1.2)}" width="${num(r * 0.24)}" height="${num(r * 1.2)}" fill="#5a4630"/>`
    + `<circle cx="${num(x - r * 0.35)}" cy="${num(ground - r * 1.55)}" r="${num(r * 0.75)}" fill="${crown}"/>`
    + `<circle cx="${num(x + r * 0.3)}" cy="${num(ground - r * 1.5)}" r="${num(r * 0.8)}" fill="${crown}"/>`
    + `<circle cx="${num(x)}" cy="${num(ground - r * 2.1)}" r="${num(r * 0.8)}" fill="${crown}"/>`
    + `<circle cx="${num(x + sun * r * 0.35)}" cy="${num(ground - r * 2.15)}" r="${num(r * 0.45)}" fill="rgba(190,215,120,0.35)"/>`;
}
const poplar = (x, ground, size) => `<path d="M${num(x)} ${num(ground - size * 3.4)} q${num(size * 0.9)} ${num(size * 1.6)} ${num(size * 0.15)} ${num(size * 3.4)} h${num(-size * 0.3)} q${num(-size * 0.75)} ${num(-size * 1.8)} ${num(size * 0.15)} ${num(-size * 3.4)} Z" fill="#3a6a2e"/>`;

// a house from the side: walls, a pitched roof in one of the towns' roof colours, a window or two, a chimney
function house(x, ground, w, h, rng, { smoking = false } = {}) {
  const roof = ROOFS[Math.floor(rng() * ROOFS.length)], wall = WALLS[Math.floor(rng() * WALLS.length)];
  const top = ground - h, peak = top - h * 0.65;
  const chimney = x + w * (0.25 + rng() * 0.4);
  return `<rect x="${num(chimney)}" y="${num(peak + h * 0.15)}" width="2" height="${num(h * 0.5)}" fill="#7a4a34"/>`
    + `<rect x="${num(x)}" y="${num(top)}" width="${num(w)}" height="${num(h)}" fill="${wall}"/>`
    + `<rect x="${num(x + w * 0.62)}" y="${num(top)}" width="${num(w * 0.38)}" height="${num(h)}" fill="rgba(60,40,20,0.12)"/>`
    + `<path d="M${num(x - 1)} ${num(top)} L${num(x + w / 2)} ${num(peak)} L${num(x + w + 1)} ${num(top)} Z" fill="${roof}"/>`
    + `<path d="M${num(x + w / 2)} ${num(peak)} L${num(x + w + 1)} ${num(top)} H${num(x + w / 2)} Z" fill="rgba(40,20,10,0.18)"/>`
    + `<rect x="${num(x + w * 0.22)}" y="${num(top + h * 0.3)}" width="2" height="2.4" fill="#4a3a2a" opacity="0.75"/>`
    + (smoking ? `<path d="M${num(chimney + 1)} ${num(peak + h * 0.1)} c-3 -6 5 -8 1 -14 c-3 -5 4 -7 2 -12" fill="none" stroke="#f3ecdc" stroke-width="2.4" stroke-linecap="round" opacity="0.6"/>` : '');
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




// A windmill on the crest behind the coach, its sails turning slowly in the morning breeze.
function windmill(x, ground) {
  const sail = `<path d="M0 0 H12.4" stroke="#5a4630" stroke-width="0.7" stroke-linecap="round"/><path d="M3.4 0 H12.2 V3 H3.4 Z" fill="#f4ecd2" fill-opacity="0.85" stroke="#5a4630" stroke-width="0.4"/><path d="M5.6 0 V3 M7.8 0 V3 M10 0 V3 M3.4 1.5 H12.2" stroke="#5a4630" stroke-width="0.3"/>`;
  return `<ellipse cx="${num(x - 3)}" cy="${num(ground)}" rx="8" ry="1.4" fill="rgba(25,35,15,0.22)"/>`
    + `<path d="M${x - 4.4} ${num(ground)} L${x - 2.7} ${num(ground - 15)} H${x + 2.7} L${x + 4.4} ${num(ground)} Z" fill="${WALLS[0]}"/>`
    + `<path d="M${x - 4.4} ${num(ground)} L${x - 2.7} ${num(ground - 15)} H${x - 0.6} L${x - 1.4} ${num(ground)} Z" fill="rgba(60,40,20,0.14)"/>` // its shaded side, away from the sun
    + `<path d="M${x - 3.3} ${num(ground - 14.8)} Q${x} ${num(ground - 21)} ${x + 3.3} ${num(ground - 14.8)} Z" fill="${ROOFS[3]}"/>`
    + `<rect x="${x - 1}" y="${num(ground - 3.6)}" width="2" height="3.6" rx="1" fill="#4a3a2a" opacity="0.8"/><rect x="${x - 0.7}" y="${num(ground - 10)}" width="1.4" height="1.8" fill="#4a3a2a" opacity="0.75"/>`
    + `<g transform="translate(${x} ${num(ground - 16.4)})"><g class="hero-sails">${[20, 110, 200, 290].map(turn => `<g transform="rotate(${turn})">${sail}</g>`).join('')}</g><circle r="0.9" fill="#5a4630"/></g>`;
}

// ---------- the train ----------
// a part's own picture, placed in the scene at x, standing on the line (its own <svg>, so the engine's animations keep
// their own coordinates; hidden from screen readers, as the scene has one description)
const nest = (svg, x, w, viewBox) =>
  svg.replace(/^<svg xmlns="[^"]+" viewBox="[^"]+"/, `<svg x="${num(x)}" y="${num(WHEELS_Y - 70 * SCALE)}" width="${num(w * SCALE)}" height="${num(80 * SCALE)}" viewBox="${viewBox}" aria-hidden="true"`)
    .replace(/^(<svg[^>]*?) role="img"/, '$1').replace(/^(<svg[^>]*?) aria-label="[^"]*"/, '$1');

// ---------- people, in the manner of a ligne-claire album: clean outlines, flat colours, a touch of caricature ----------
const LINE = '#141210';
const ink = width => `stroke="${LINE}" stroke-width="${fine(width)}" stroke-linejoin="round"`;
const SKIN = '#efcfa6';
// A hand as one shape: its parts (closed paths: the back of the hand, the fingers, the thumb) under one ink outline,
// `outline` wide, and nothing drawn where a finger or the thumb joins the hand. The only lines in it are `between`
// the fingers (path data): a finger belongs to its hand, and is parted only from the finger beside it.
function wholeHand(parts, between, outline = 0.7) {
  const all = draw => parts.map(draw).join('');
  return '<g data-hand="">' + all(d => `<path d="${d}" fill="${LINE}" stroke="${LINE}" stroke-width="${fine(outline * 2)}" stroke-linejoin="round"/>`)
    + all(d => `<path d="${d}" fill="${SKIN}"/>`)
    + `<path d="${between.join(' ')}" fill="none" stroke="${LINE}" stroke-width="${fine(outline * 0.7)}" stroke-linecap="round"/></g>`;
}
// A hand is drawn at one size and shown at another: `<g transform>` to scale by `size` about x, y (lines drawn inside
// it are to be given their width divided by `size`).
const sized = (size, x, y) => `translate(${fine(x)} ${fine(y)}) scale(${size}) translate(${fine(-x)} ${fine(-y)})`;
const sizedPoint = (size, x, y) => ([px, py]) => [x + (px - x) * size, y + (py - y) * size];
const xy = ([x, y]) => `${fine(x)} ${fine(y)}`;
// A finger or thumb as a closed path: `width` wide along a cubic curve from p0 to p3, round at both ends.
function digit([p0, p1, p2, p3], width) {
  const at = t => [0, 1].map(k => (1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t ** 2 * p2[k] + t ** 3 * p3[k]);
  const steps = Array.from({ length: 25 }, (_, k) => k / 24), r = width / 2;
  const sides = steps.map(t => { const [x0, y0] = at(Math.max(0, t - 0.02)), [x1, y1] = at(Math.min(1, t + 0.02)), [x, y] = at(t), long = Math.hypot(x1 - x0, y1 - y0);
    const [nx, ny] = [-(y1 - y0) / long * r, (x1 - x0) / long * r]; return [[x + nx, y + ny], [x - nx, y - ny]]; });
  const run = points => points.map(([x, y]) => `${fine(x)} ${fine(y)}`).join(' L');
  const left = sides.map(side => side[0]), right = sides.map(side => side[1]).reverse();
  return `M${run(left)} A${fine(r)} ${fine(r)} 0 0 0 ${fine(right[0][0])} ${fine(right[0][1])} L${run(right)} A${fine(r)} ${fine(r)} 0 0 0 ${fine(left[0][0])} ${fine(left[0][1])} Z`;
}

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
  boy: (x, y, r) => head(x, y + r * 0.4, r * 0.85, { nose: 0.55, chin: 0.85 }) + HAIR.quiff(x, y + r * 0.4, r * 0.85) + dressed(x, y + r * 0.4, r * 0.85, y + r * 2.6, '#3a5a6a'),
  reader: (x, y, r) => head(x, y, r, { nose: 1.2, droop: 0.1 }) + moustache(x, y, r) + dressed(x, y, r, y + r * 2.6, '#3a3430', { tie: '#2a2622' }) + HATS.bowler(x, y, r)
    + `<path d="M${fine(x + r * 0.95)} ${fine(y + r * 0.25)} l${fine(r * 1.4)} ${fine(-r * 0.45)} l${fine(r * 0.35)} ${fine(r * 2.3)} l${fine(-r * 1.5)} ${fine(r * 0.25)} Z" fill="#f4efe0" ${ink(r * 0.1)}/>`
    + `<path d="M${fine(x + r * 1.2)} ${fine(y + r * 0.65)} l${fine(r * 0.9)} ${fine(-r * 0.28)} M${fine(x + r * 1.25)} ${fine(y + r * 1.1)} l${fine(r * 0.9)} ${fine(-r * 0.28)} M${fine(x + r * 1.3)} ${fine(y + r * 1.55)} l${fine(r * 0.9)} ${fine(-r * 0.28)}" ${ink(r * 0.07)}/>`, // his newspaper
  waver: (x, y, r) => HAIR.bun(x, y, r) + head(x, y, r, { nose: 0.7, chin: 0.9 }) // (seen from the side: her back straight down from her shoulder, see REACHING)
    + `<path d="M${fine(x - r * 0.5)} ${fine(y + r * 1.1)} C${fine(x - r * 0.72)} ${fine(y + r * 1.5)} ${fine(x - r * 0.74)} ${fine(y + r * 2)} ${fine(x - r * 0.72)} ${fine(y + r * 2.6)} L${fine(x + r * 1.05)} ${fine(y + r * 2.6)} C${fine(x + r * 1.05)} ${fine(y + r * 1.9)} ${fine(x + r * 0.95)} ${fine(y + r * 1.3)} ${fine(x + r * 0.5)} ${fine(y + r * 1.1)} Z" fill="#5a6a3a" ${ink(r * 0.11)}/>`
    + `<path d="M${fine(x - r * 0.3)} ${fine(y + r * 1.08)} L${fine(x + r * 0.5)} ${fine(y + r * 1.06)} L${fine(x + r * 0.42)} ${fine(y + r * 1.4)} Z" fill="#f6f1e4" ${ink(r * 0.08)}/>`, // her collar
};
// what reaches out of the window, drawn over its frame and over the coach's side: the waver's arm and her handkerchief
const REACHING = {
  waver(x, y, r) { // her near arm out of the window, forward and up (the elbow a little bent); her hand pointing on, a handkerchief up from it.
    // The arm waves, swung from her shoulder (the lowest, leftmost point of it); the handkerchief flutters in her hand.
    const [hx, hy, size] = [x + r * 2.3, y - r * 1.35, r * 0.26], hand = pinch(hx, hy, -45, size);
    return '<g class="hero-wave" style="animation-duration:0.8s;animation-delay:-0.4s">' + limb([[x - r * 0.32, y + r * 1.62], [x + r * 1.8, y + r * 1], hand.wrist], [r * 0.4, r * 0.33, r * 0.28], '#5a6a3a', r * 0.11)
      + hand.under
      + `<g transform="translate(${fine(hx)} ${fine(hy)}) rotate(37) scale(${fine(size)})"><path class="hero-wave" style="animation-duration:0.4s" d="M-0.2 0.2 q-0.6 -3.2 0.6 -5.4 q2 -1.6 4.8 -1.2 q-1.6 2.4 -0.4 5 q-2.6 -0.6 -5 1.6 Z" fill="#fbf8f0" ${ink(r * 0.09 / size)}/></g>`
      + hand.over + '</g>';
  },
};

// ---------- the onlookers ----------
// It is the line's opening day, and people have come down the path from the town to see the first train: a couple
// behind the fence (he lifts his hat, she waves her handkerchief), a boy sitting on it waving his cap, a girl with a
// little flag and her dog on the verge. Each drawn facing +x (towards the engine), from its feet (or seat) at 0, 0.
// An arm, in its sleeve: straight from the shoulder to the elbow and from the elbow to the wrist, bent at the elbow
// (which has a corner, as an elbow has), and narrowing: `widths` are half its width at the three. Round over the
// shoulder (or, seen from the front in a coat, `setIn`: the sleeve's head comes to the point of the shoulder, given,
// from where its seam runs down to the armpit: no rounder than the coat's own shoulder); cut square at the wrist, for
// a hand to be drawn over its end. Its shape, as the closed paths that make it
// up (the upper arm, the forearm, the point of the elbow), and, where the arm is folded so far that the forearm lies
// over the upper arm, the `crease` along the forearm's inner edge; and the `band` of a cuff at the wrist.
function limbShape([shoulder, elbow, wrist], [atShoulder, atElbow, atWrist], { setIn = null } = {}) {
  const along = (p, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]; };
  const beside = ([x, y], [dx, dy], by) => [x - dy * by, y + dx * by]; // (to one side of a line through a point)
  const towards = (p, q, by) => { const d = along(p, q); return [p[0] + d[0] * by, p[1] + d[1] * by]; };
  const closed = points => `M${points.map(xy).join(' L')} Z`;
  const upper = along(shoulder, elbow), fore = along(elbow, wrist), foreLength = Math.hypot(wrist[0] - elbow[0], wrist[1] - elbow[1]);
  // the side of the arm the elbow points to: away from the inside of the bend
  const out = (-upper[1]) * (upper[0] - fore[0]) + upper[0] * (upper[1] - fore[1]) > 0 ? 1 : -1;
  const bend = Math.acos(Math.max(-1, Math.min(1, -(upper[0] * fore[0] + upper[1] * fore[1])))); // (the angle at the elbow)
  const point = towards(elbow, [elbow[0] + upper[0] - fore[0], elbow[1] + upper[1] - fore[1]], Math.min(atElbow / Math.max(Math.sin(bend / 2), 0.2), atElbow * 1.4));
  const away = setIn && (setIn[0] - shoulder[0]) * -upper[1] + (setIn[1] - shoulder[1]) * upper[0] > 0 ? 1 : -1; // (the side of the arm away from the body: the point of the shoulder's)
  const [outerTop, armpit] = [beside(shoulder, upper, away * atShoulder), beside(shoulder, upper, -away * atShoulder)];
  const parts = [
    setIn
      ? `M${xy(setIn)} Q${xy([outerTop[0] + (setIn[0] - outerTop[0]) * 0.12, setIn[1] + (outerTop[1] - setIn[1]) * 0.12])} ${xy(outerTop)} L${xy(beside(elbow, upper, away * atElbow))} L${xy(beside(elbow, upper, -away * atElbow))} L${xy(armpit)}`
        + ` C${xy([armpit[0], armpit[1] + (setIn[1] - armpit[1]) * 0.55])} ${xy([setIn[0] + (armpit[0] - setIn[0]) * 0.45, setIn[1] + 1.2])} ${xy(setIn)} Z`
      : `M${xy(beside(shoulder, upper, atShoulder))} L${xy(beside(elbow, upper, atElbow))} L${xy(beside(elbow, upper, -atElbow))} L${xy(beside(shoulder, upper, -atShoulder))} A${atShoulder} ${atShoulder} 0 0 0 ${xy(beside(shoulder, upper, atShoulder))} Z`,
    closed([beside(elbow, fore, atElbow), beside(wrist, fore, atWrist), beside(wrist, fore, -atWrist), beside(elbow, fore, -atElbow)]),
    closed([towards(elbow, point, -atElbow * 0.5), beside(elbow, upper, out * atElbow), point, beside(elbow, fore, out * atElbow)]),
  ];
  const [innerWrist, innerElbow] = [beside(wrist, fore, -out * atWrist), beside(elbow, fore, -out * atElbow)];
  const folded = atElbow / Math.tan(bend / 2) > foreLength * 0.6; // (the forearm's inner edge meets the upper arm's only near the wrist, or not at all)
  const crease = folded ? `M${xy(innerWrist)} L${xy(towards(innerWrist, innerElbow, foreLength * 0.72))}` : null;
  const back = by => [towards(beside(wrist, fore, atWrist), elbow, by), towards(beside(wrist, fore, -atWrist), elbow, by)];
  return { parts, crease, band: closed([...back(0), ...back(atWrist * 0.9).reverse()]) };
}
// Closed paths as one shape of one colour, under one outline: no line where one part lies over another.
function oneShape(parts, colour, outline) {
  const all = draw => parts.map(draw).join('');
  return all(d => `<path d="${d}" fill="${LINE}" stroke="${LINE}" stroke-width="${fine(outline * 2)}" stroke-linejoin="round"/>`)
    + all(d => `<path d="${d}" fill="${colour}" stroke="${colour}" stroke-width="${fine(outline * 0.2)}"/>`); // (the hairline: so that no seam shows between the parts)
}
const limb = (joints, widths, colour, outline, { cuff = null, setIn = null } = {}) => drawnLimb(limbShape(joints, widths, { setIn }), colour, outline, { cuff });
function drawnLimb({ parts, crease, band }, colour, outline, { cuff = null } = {}) {
  return `<g data-limb="">${oneShape(parts, colour, outline)}` + (crease ? `<path d="${crease}" fill="none" ${ink(outline)} stroke-linecap="round"/>` : '') + '</g>'
    + (cuff ? `<path d="${band}" fill="${cuff}" ${ink(outline * 0.8)}/>` : '');
}
// (where a thing drawn at x, y, turned and scaled, has the point that is x0, y0 in its own drawing)
function placed(x, y, turn, [sx, sy], [x0, y0]) {
  const a = turn * Math.PI / 180;
  return [x + x0 * sx * Math.cos(a) - y0 * sy * Math.sin(a), y + x0 * sx * Math.sin(a) + y0 * sy * Math.cos(a)];
}
// Hands, drawn by how they hold a thing. Each is one shape under one outline: no line where the fingers or the thumb
// join the hand; the only lines in it part one finger from the next.
// A fist round a rod (a stick, a rail): the rod runs through it along its knuckles (drawn first, the fist over it, so
// it shows on both sides). The wrist at 0, 1 and the knuckles up, turned by `turn` degrees; `size` its half-width.
// (fistWrist: where its arm ends, a little way inside it)
const fistWrist = (x, y, turn = 0, size = 1.15) => placed(x, y, turn, [size, size], [0, 0.8]);
const fist = (x, y, turn = 0, size = 1.15) => `<g transform="translate(${fine(x)} ${fine(y)}) rotate(${turn}) scale(${size})">`
  + `<path d="M-0.95 1.05 C-1.1 0.3 -1.2 -0.5 -1.05 -1 Q-0.85 -1.75 -0.1 -1.72 L0.5 -1.7 Q1.25 -1.55 1.25 -0.8 C1.25 -0.1 1.15 0.5 1 1.05 Z" fill="${SKIN}" ${ink(0.38 / size)}/>`
  + `<path d="M-0.42 -1.7 Q-0.36 -1.3 -0.42 -0.95 M0.14 -1.7 Q0.2 -1.3 0.14 -0.95 M0.7 -1.62 Q0.76 -1.3 0.68 -1" fill="none" stroke="${LINE}" stroke-width="${fine(0.24 / size)}" stroke-linecap="round"/></g>`; // (between the fingers)
// A hand holding a thin thing (a brim, a cap, a cloth) between thumb and fingers: the thing leaves the hand at 0, 0
// along +x (turned by `turn` degrees); the wrist is behind and below it (above, if `flip`). In two parts: the thumb,
// to draw before the thing, and the rest of the hand, its fingers closed over the thing, to draw after: outlined
// everywhere but where it meets the thumb, so that thumb and hand are one; and `wrist`: where its arm ends, a little
// way inside it.
function pinch(x, y, turn, size = 1, flip = false) {
  const place = `<g transform="translate(${fine(x)} ${fine(y)}) rotate(${turn}) scale(${size} ${flip ? -size : size})">`;
  return {
    wrist: placed(x, y, turn, [size, flip ? -size : size], [-2, 1.45]),
    under: `${place}<path d="M-1.9 0.9 C-1 0.35 0.4 0.2 1.4 0.3 Q2.2 0.5 1.9 1 Q1.5 1.3 0.8 1.25 Q-0.4 1.4 -1.6 1.9 Z" fill="${SKIN}" ${ink(0.38 / size)}/></g>`,
    over: `${place}<path d="M-2.7 1.7 C-3.2 0.5 -2.9 -0.9 -1.8 -1.45 Q-1.1 -1.85 -0.5 -1.5 C0.3 -1.5 1.3 -1.1 2 -0.7 Q2.5 -0.3 2.1 0 Q1.9 0.15 1.5 0.05 L-0.3 0.05 Q-1.2 0.7 -1.5 1.9 Z" fill="${SKIN}"/>`
      + `<path d="M-0.72 0.4 Q-0.5 0.12 -0.3 0.05 L1.5 0.05 Q1.9 0.15 2.1 0 Q2.5 -0.3 2 -0.7 C1.3 -1.1 0.3 -1.5 -0.5 -1.5 Q-1.1 -1.85 -1.8 -1.45 C-2.9 -0.9 -3.2 0.5 -2.7 1.7" fill="none" ${ink(0.38 / size)} stroke-linecap="round"/></g>`,
  };
}
const LINEN = '#f2ead6', BOOT = '#2a2420';
const ONLOOKERS = {
  man() {
    const r = 4, [hx, hy] = [0.6, -44.6], hat = pinch(7.7, -50.2, -32, 1);
    return `<path d="M-4.2 -22.4 L-4.8 -2 L-1.2 -2 L-0.2 -17 L1 -2 L4.6 -2 L4 -22.4 Z" fill="#7a6a50" ${ink(0.45)}/>` // trousers
      + `<path d="M-5.4 -2.2 h4.4 q2.6 0.3 2.9 2.2 h-7.3 Z M0.6 -2.2 h4.2 q2.6 0.3 2.9 2.2 h-7.1 Z" fill="${BOOT}" ${ink(0.35)}/>`
      + head(hx, hy, r, { nose: 1.2, droop: 0.25, jowl: 0.4 }) + HAIR.short(hx, hy, r, '#6a5236') + moustache(hx, hy, r, { walrus: true })
      + `<path d="M-2.8 -39.5 C-3.5 -34 -3.8 -27.6 -3.8 -22 L4 -22 C5.6 -27.4 5.2 -33.6 3.2 -39 Q0.4 -40.2 -2.8 -39.5 Z" fill="#4a4034" ${ink(0.45)}/>` // his waistcoat (his back straight: seen from the side, it is in line with his shoulder)
      + `<path d="M1.2 -39.4 L3.4 -38.6 L2.6 -35.6 Z" fill="${LINEN}" ${ink(0.3)}/><path d="M3.9 -34 v9" stroke="${BRASS}" stroke-width="0.7" stroke-dasharray="0.1 2.2" stroke-linecap="round"/>` // collar, buttons
      + limb([[-1, -37.2], [8.3, -40.2], hat.wrist], [1.8, 1.35, 1.05], LINEN, 0.42, { cuff: LINEN }) // his near arm, in its shirt sleeve: the elbow forward, the forearm up: he lifts his hat, held by its brim
      + hat.under + `<g transform="translate(7.7 -50.2) rotate(-32)"><g class="hero-wave" style="animation-duration:1.3s"><path d="M1.5 0 C1.2 -6 9.8 -6 9.5 0 Z" fill="#3a2e24" ${ink(0.45)}/><path d="M0 0.2 Q5.6 -1 11.3 0.4" fill="none" stroke="#3a2e24" stroke-width="1.2" stroke-linecap="round"/></g></g>` + hat.over;
  },
  woman() {
    const r = 3.6, [hx, hy] = [0.4, -40.2], cloth = pinch(8.3, -45, -82, 0.9, true);
    return `<path d="M-2.8 -24.6 C-7.4 -17 -9.6 -8 -10.2 -0.6 Q0 1.4 9.2 -0.6 C8.8 -9 6.8 -18 2.8 -24.6 Z" fill="#7a4a3c" ${ink(0.45)}/>` // her skirt
      + `<path d="M0.8 -24.4 C4.9 -18 7.1 -9 7.7 -1 L3.6 -0.5 C3.4 -9 2.6 -17 0.8 -24.4 Z" fill="${LINEN}" ${ink(0.35)}/>` // her apron
      + `<path d="M-5.4 -14 C-6.6 -9 -7 -5 -7.2 -1.4 M-1.6 -18 C-2.6 -11 -2.8 -6 -2.8 -0.6" fill="none" stroke="${LINE}" stroke-width="0.4" opacity="0.6"/>` // folds
      + HAIR.short(hx, hy, r, '#5a3a22') + head(hx, hy, r, { nose: 0.75, chin: 0.9 }) + HATS.bonnet(hx, hy, r)
      + `<path d="M-2.5 -35.8 C-3.3 -31 -3.2 -27.4 -2.8 -24.2 L2.8 -24.2 C4.2 -27.6 4.2 -31.6 2.4 -35.4 Q0 -36.4 -2.6 -35.8 Z" fill="#7a4a3c" ${ink(0.45)}/>` // her bodice
      + `<path d="M-2.4 -35.9 Q0.4 -34.5 2.6 -35.6 L2.9 -34.3 Q0.4 -33.1 -2.8 -34.5 Z" fill="#d8c9a0" ${ink(0.35)}/>` // her collar
      + limb([[-1, -33], [4.5, -37], cloth.wrist], [1.6, 1.2, 0.9], '#7a4a3c', 0.4, { cuff: LINEN }) // her near arm, all of it before her: raised from the shoulder, a little bent, waving her handkerchief high
      + cloth.under + `<path class="hero-wave" style="animation-duration:0.7s;animation-delay:-0.2s" d="M8.1 -44.8 q-0.6 -3.2 0.6 -5.4 q2 -1.6 4.8 -1.2 q-1.6 2.4 -0.4 5 q-2.6 -0.6 -5 1.6 Z" fill="#fbf8f0" ${ink(0.4)}/>` + cloth.over;
  },
  boy() { // sitting on the top rail, facing us, his head turned to the train; 0, 0 is the top of the rail under him
    const r = 3.1, [hx, hy] = [0.7, -13.7], cap = pinch(8.3, -17.5, -28, 0.8), SLEEVE = [1.3, 1, 0.8];
    const [propped, waving] = [limbShape([[-3.6, -7], [-5.9, -4.1], fistWrist(-4.6, 0, 172, 0.9)], SLEEVE), limbShape([[3.6, -7], [7.7, -9.6], cap.wrist], SLEEVE)];
    return `<path d="M-3.3 -0.4 L-3.5 8.6 L-0.9 8.6 L-0.7 -0.4 Z M0.7 -0.4 L1.1 9.4 L3.7 9.4 L3.3 -0.4 Z" fill="#5a4a3a" ${ink(0.4)}/>` // his legs, dangling
      + `<path d="M-4 8.4 h3.4 v1.4 q-1.9 1.3 -3.7 0 Z M0.8 9.2 h3.4 v1.4 q-1.9 1.3 -3.7 0 Z" fill="${BOOT}" ${ink(0.3)}/>`
      + head(hx, hy, r, { nose: 0.55, chin: 0.85 }) + HAIR.quiff(hx, hy, r)
      // his shirt, open at the neck, and its sleeves: one garment, under one outline (one arm propped, its hand on the
      // rail; the other out and up from the elbow, waving his cap, held by its edge); the cuffs; his braces
      + `<g data-shirt="">${oneShape(['M-3.4 1 L-3.5 -6 L-4.4 -7.6 Q-2.8 -9.2 -0.9 -9.5 L0.5 -8.2 L1.7 -9.5 Q3.4 -9.2 4.4 -7.6 L3.5 -6 L3.4 1 Z', ...propped.parts, ...waving.parts], LINEN, 0.4)}</g>`
      + [propped, waving].map(({ band }) => `<path d="${band}" fill="${LINEN}" ${ink(0.3)}/>`).join('')
      + `<path d="M-1.9 -9.1 L-1.5 0.8 M2.1 -9.2 L1.5 0.8" stroke="#6a5236" stroke-width="0.8"/>` + fist(-4.6, 0, 172, 0.9)
      + cap.under + `<g transform="translate(8.3 -17.5) rotate(-28)"><g class="hero-wave" style="animation-duration:0.55s;animation-delay:-0.3s"><path d="M0 0.2 C-0.3 -3.3 5.6 -3.5 5.9 -0.5 L8.1 0.4 Q6.2 1.2 4.4 0.6 Z" fill="#4a4034" ${ink(0.4)}/></g></g>` + cap.over;
  },
  girl() {
    const r = 2.9, [hx, hy] = [0.3, -25.8];
    return `<path d="M-2.3 -6.4 L-2.1 -1.6 L-0.7 -1.6 L-0.6 -6.4 Z M0.5 -6.4 L0.8 -1.6 L2.2 -1.6 L2 -6.4 Z" fill="${LINEN}" ${ink(0.35)}/>` // stockings
      + `<path d="M-2.6 -1.8 h2.4 q1.6 0.2 1.8 1.8 h-4.2 Z M0.5 -1.8 h2.3 q1.6 0.2 1.8 1.8 h-4.1 Z" fill="${BOOT}" ${ink(0.3)}/>`
      + `<path d="M-2.4 -24.6 q-3 1.6 -2.4 6.6" fill="none" stroke="${LINE}" stroke-width="2.3" stroke-linecap="round"/><path d="M-2.4 -24.6 q-3 1.6 -2.4 6.6" fill="none" stroke="#b08a50" stroke-width="1.5" stroke-linecap="round"/>` // her plait
      + `<path d="M-4.8 -18.4 l-1.8 -1.3 v2.6 Z M-4.8 -18.4 l1.8 -1.3 v2.6 Z" fill="#a8402c" ${ink(0.3)}/>` // and its bow
      + head(hx, hy, r, { nose: 0.5, chin: 0.85 }) + HAIR.short(hx, hy, r, '#b08a50')
      + `<path d="M-2 -21.8 C-2.5 -18.6 -2.6 -16.6 -2.6 -15.2 C-5 -11.4 -6 -8.6 -6.2 -6 Q0 -4.6 6.2 -6 C5.8 -9 4.8 -12 2.6 -15.2 C3.2 -17.4 2.8 -19.8 1.9 -21.6 Q0 -22.4 -2 -21.8 Z" fill="#8a7a5a" ${ink(0.4)}/>` // her frock
      + `<path d="M0.2 -21.6 L2 -21.4 C2.8 -19.6 3.1 -17.4 2.6 -15.2 C4.4 -12.4 5.3 -9.6 5.7 -6.4 L2.2 -5.6 C2 -9 1.4 -12 0.6 -15 Z" fill="${LINEN}" ${ink(0.35)}/>` // her pinafore
      + `<g class="hero-wave" style="animation-delay:-0.5s"><path d="M5.2 -20 L8 -34.6" stroke="#3a2e24" stroke-width="0.7" stroke-linecap="round"/>` // her flag on its stick, swung from her hand
      + `<path d="M8 -34.6 c1.8 -1.4 3.6 0.8 5.6 -0.4 l1.9 -0.4 l-1.5 2.6 l1.2 2.6 l-1.8 -0.2 c-2 1.2 -3.8 -1 -5.6 0.4 Z" fill="#f6efd8" ${ink(0.4)}/></g>`
      + limb([[-0.9, -20.4], [2.6, -19.3], fistWrist(5.75, -22.7, 101, 0.85)], [1.15, 0.9, 0.75], '#8a7a5a', 0.36) + fist(5.75, -22.7, 101, 0.85); // her arm: the elbow at her side, the forearm up and out, the stick through her fist
  },
  dog() { // sitting, looking up at the engine, its tail going
    return `<g class="hero-tail"><path d="M-4.6 -2.2 q-3 -1.8 -2.6 -5.8" fill="none" stroke="${LINE}" stroke-width="2" stroke-linecap="round"/><path d="M-4.6 -2.2 q-3 -1.8 -2.6 -5.8" fill="none" stroke="${LINEN}" stroke-width="1.2" stroke-linecap="round"/></g>`
      + `<path d="M4.6 0 L4.3 -5.6 Q4.9 -7.4 4.5 -9.6 L7.4 -10 Q8.6 -10.6 8 -11.8 L5.9 -12.9 Q5.2 -14.6 3.2 -14.8 Q1.4 -14.6 1.2 -12.8 Q0.4 -10.4 -1.8 -8.2 Q-5 -5.6 -5.2 -1.6 Q-5 0 -3.6 0 L1 0 Q1.9 -0.4 1.5 -1.4 Q2.6 -2.4 2.8 0 Z" fill="${LINEN}" ${ink(0.45)}/>`
      + `<path d="M-1.6 -8 Q-4.4 -5.4 -4.2 -2.2 Q-1.4 -2.6 0.2 -5.4 Q0.2 -7.4 -1.6 -8 Z" fill="#8a6a44"/>` // a patch on its back
      + `<path d="M2.9 -14.6 Q0.8 -14 1.1 -10.6 Q2.9 -11.2 3.7 -13.4 Z" fill="#6a4a2c" ${ink(0.35)}/>` // an ear
      + `<circle cx="5" cy="-12.6" r="0.42" fill="${LINE}"/><circle cx="7.9" cy="-11.6" r="0.55" fill="${LINE}"/><path d="M7.2 -10.2 Q6 -9.2 4.9 -9.8" fill="none" ${ink(0.35)}/>`
      + `<path d="M2.9 -0.1 L2.7 -5" fill="none" ${ink(0.35)}/>`; // its fore legs, one behind the other
  },
};
// placed in the picture (which is mirrored: so turned about, to face the engine): its x there, and the ground under it
const onlooker = (who, x, ground) => `<g transform="translate(${W - x} ${ground}) scale(-1 1)">${ONLOOKERS[who]()}</g>`;

// ---------- the magnate ----------
// The owner of all of it, standing in front of his train and smiling at us, seen from the chest up, a gentleman of the
// 1870s: a tall silk hat, grey hair and mutton-chop whiskers, a neat moustache; a high wing collar and black silk tie
// with a gold pin; a black frock coat open over a figured waistcoat stretched over a prosperous front, a gold watch
// chain across it. One hand grips his lapel, the thumb bent over it; the other holds up two fat bundles of bank notes
// in its fist. Each hand is one shape under one outline.
// Drawn facing us, centred on x 0, from y 0 (his waist, below the picture's edge) up; some 170 high, his head
// (chin to crown) 46.
const NOTE = '#dfe0c4', NOTE_EDGE = '#efeedc', NOTE_INK = '#5a6a4a', WHISKERS = '#9a8f82', COAT = '#383336', COAT_FOLD = '#4a4448', LAPEL = '#6c6468', VEST = '#9a7a44', VEST_FIGURE = '#6a5226', GREY_LINE = '#857a6e', GOLD = '#d9b44a', SHIRT = '#f6f1e4';
// his face: broad at the cheeks, jowls, and under them a firm round chin; his hair in one piece on each side (on our
// left: mirrored for the other): out from under the hat at the temple, down before the ear, bushy over the jowl;
// an ear, small, its top level with his brow
const FACE = 'M-15.4 -140 C-16.4 -133 -16.8 -125 -16.2 -118 C-15.8 -113.2 -14.4 -109.6 -11.6 -107.6 Q-9.8 -106.4 -8.5 -106.8 C-8 -103.2 -4.4 -100.6 0 -100.6 C4.4 -100.6 8 -103.2 8.5 -106.8 Q9.8 -106.4 11.6 -107.6 C14.4 -109.6 15.8 -113.2 16.2 -118 C16.8 -125 16.4 -133 15.4 -140 Z';
const WHISKER = 'M-12.4 -139 L-15.2 -139.4 Q-17.5 -139 -17.3 -136.6 Q-17.9 -134.8 -16.9 -133.2 C-16.4 -130 -16.5 -126.6 -16.4 -123.4 Q-17.7 -122 -16.9 -120 Q-17.9 -118 -16.7 -116 Q-17.7 -113.6 -15.9 -112 Q-16.1 -109.4 -13.7 -108.4 Q-12.7 -106 -10.3 -106.5 Q-8.8 -105.8 -8.3 -107.6 C-8.4 -110 -9.3 -112.8 -10.8 -116 C-12 -119 -12.6 -123 -12.6 -127 Z';
const EAR = 'M-15.9 -131.6 C-18.7 -133.2 -19.7 -127.6 -18.5 -123.6 C-17.9 -122 -16.7 -121.6 -15.9 -122.4';
const mirrored = svg => `${svg}<g transform="scale(-1 1)">${svg}</g>`; // drawn for his right side (our left), and again for his left
function magnate() {
  const line = 1.1;
  // the body, in a coat: from the collar the shoulders slope a little, as a tailor builds them, out to the points of
  // the shoulders; the sides drop under the arms. Each sleeve is set in at the point of its shoulder (its seam running
  // down from there to the armpit), stout, and bent at the elbow (see limb): of the coat's own cloth.
  const SHOULDER = [49, -91.5], BODY = `M-45 8 L-45 -74 C-45 -82 -46 -89 ${-SHOULDER[0]} ${SHOULDER[1]} C-37 -94.6 -24 -98 -12 -100 L12 -100 C24 -98 37 -94.6 ${xy(SHOULDER)} C46 -89 45 -82 45 -74 L45 8 Z`;
  const coat = `<path d="${BODY}" fill="${COAT}" ${ink(line)}/>`, ARM = [9.8, 10, 5.8]; // (an arm's half-widths: under the shoulder, at the elbow, at the cuff)
  // his left arm (on our right) bent at the elbow, the hand up at his chest to show us what all this brings in: two fat
  // bundles of bank notes, each with a paper band round it, the one behind fanned out from the other. He holds them in his
  // fist, his fingers round the front of the one in front.
  // (his two hands are the same hand: this one, a little nearer to us, a little larger than the one on his lapel. It
  // is drawn in its own frame, turned with the bundle, and scaled about a point at the bundle's edge.)
  const NOTES_HAND = 1.25, NOTES_HAND_AT = [62, -79.45], NOTES_TURN = -9, NOTES_PIVOT = [66, -80];
  // the fingers on the notes, the index finger uppermost: each one's tip (its x) and its height; each lies against
  // the one above it, from HAND_TOP down to HAND_FOOT, where the hand ends and the cuff begins
  const HAND_TOP = -88, NOTE_FINGERS = [[57, 3.1], [55.6, 3.2], [56.4, 3.1], [58.6, 2.7]].map(([tip, height], k, all) => ({ tip, height, root: 67.8 - k * 0.3, top: HAND_TOP + all.slice(0, k).reduce((sum, [, h]) => sum + h - 0.05, 0) }));
  const HAND_FOOT = NOTE_FINGERS[3].top + NOTE_FINGERS[3].height;
  const shown = sizedPoint(NOTES_HAND, ...NOTES_HAND_AT), cuffTop = shown([0, HAND_FOOT])[1], CUFF = [65.6, 74.6]; // (the cuff: from, to, in the hand's frame)
  const unturned = ([x, y]) => { // from the hand's frame to the magnate's
    const a = NOTES_TURN * Math.PI / 180, dx = x - NOTES_PIVOT[0], dy = y - NOTES_PIVOT[1];
    return [NOTES_PIVOT[0] + dx * Math.cos(a) - dy * Math.sin(a), NOTES_PIVOT[1] + dx * Math.sin(a) + dy * Math.cos(a)];
  };
  const RAISED = [[45, -80.5], [63.5, -51], unturned([(CUFF[0] + CUFF[1]) / 2, cuffTop + 2.5])]; // (the elbow out and down, the forearm up, and towards us, to the cuff)
  const raisedArm = limbShape(RAISED, ARM, { setIn: SHOULDER }), raised = drawnLimb(raisedArm, COAT, line);
  const note = (dx, turn, face) => `<g transform="translate(55 -72) rotate(${turn}) translate(${dx} 0)"><path d="M-9 -36 H9 V0 H-9 Z" fill="${face ? NOTE : NOTE_EDGE}" ${ink(0.6)}/>`
    + (face ? `<path d="M-7.4 -34.4 H7.4 V-1.6 H-7.4 Z" fill="none" stroke="${NOTE_INK}" stroke-width="0.5"/><ellipse cx="0" cy="-17" rx="4.2" ry="5.4" fill="${NOTE_EDGE}" stroke="${NOTE_INK}" stroke-width="0.5"/>`
      + `<circle cx="0" cy="-18.8" r="1.8" fill="${NOTE_INK}"/><path d="M-3 -13.6 Q0 -16.8 3 -13.6" fill="${NOTE_INK}"/>` // a portrait
      + `<text x="0" y="-26.4" text-anchor="middle" font-family="'Playfair Display', Georgia, serif" font-size="4.4" font-weight="700" fill="${NOTE_INK}">100</text>`
      + `<path d="M-9.6 -9.6 H9.6 V-4.6 H-9.6 Z" fill="${SHIRT}" ${ink(0.6)}/><path d="M-6 -7.1 H6" stroke="${NOTE_INK}" stroke-width="0.9"/>` : '') + '</g>'; // the band
  // a bundle of notes: the edges of those under it, then the top one, printed, under its band; a second bundle behind
  // the one in front, fanned out from the same grip
  const banded = (turn, dx = 0) => [4, 3, 2, 1].map(d => note(dx + d * 0.9, turn, false)).join('') + note(dx, turn, true);
  const bundles = banded(-22, -1.2) + banded(-9)
    // his hand, one shape: the back of it at the bundle's edge (its top running on from the index finger's, round
    // the knuckle and down to the cuff) and the four fingers round the bundle's front, one under the other, the little
    // finger shortest and the last of the hand (the thumb is behind); a short line between each finger and the next,
    // and their nails; then his cuff, right under the little finger
    + `<g transform="rotate(${NOTES_TURN} ${NOTES_PIVOT.join(' ')})"><g transform="${sized(NOTES_HAND, ...NOTES_HAND_AT)}">` + wholeHand([`M65.6 ${HAND_TOP + 0.05} L67.8 ${HAND_TOP} C69.9 ${HAND_TOP + 0.1} 71.7 ${HAND_TOP + 1.2} 72.2 ${HAND_TOP + 3.4} C72.8 ${HAND_TOP + 6} 72.8 ${fine(HAND_FOOT - 3)} 72.2 ${fine(HAND_FOOT)} L65.6 ${fine(HAND_FOOT)} Z`,
      ...NOTE_FINGERS.map(({ tip, height: h, root, top }) => `M${root} ${fine(top)} Q${fine((root + tip) / 2)} ${fine(top - 0.4)} ${fine(tip + h / 2)} ${fine(top + 0.2)} Q${fine(tip - 0.2)} ${fine(top + 0.2)} ${fine(tip - 0.2)} ${fine(top + h / 2)} Q${fine(tip - 0.2)} ${fine(top + h)} ${fine(tip + h / 2)} ${fine(top + h)} Q${fine((root + tip) / 2)} ${fine(top + h + 0.3)} ${root} ${fine(top + h)} Z`)],
    NOTE_FINGERS.slice(1).map(({ tip, top }, k) => { const from = Math.max(tip, NOTE_FINGERS[k].tip) + 1.2; return `M${fine(from)} ${fine(top + 0.1)} q1.9 -0.3 3.8 -0.1`; }), 0.7 / NOTES_HAND)
    + `<path d="${NOTE_FINGERS.map(({ tip, top, height }) => `M${fine(tip + 0.6)} ${fine(top + 0.8)} q1.2 0.2 1.4 ${fine(height / 2 - 0.8)}`).join(' ')}" fill="none" ${ink(0.4 / NOTES_HAND)} stroke-linecap="round"/></g>` // their nails
    + '</g>';
  // he shakes them a little, to show them off: the bundles and his hand rock from his wrist (the middle of the top of his
  // cuff). (An empty square centred on the wrist sets the middle of what turns there, for it to turn about.)
  const WRIST = unturned([(CUFF[0] + CUFF[1]) / 2, cuffTop]), REACH = 60;
  const shownOff = `<g class="hero-show"><rect x="${fine(WRIST[0] - REACH)}" y="${fine(WRIST[1] - REACH)}" width="${REACH * 2}" height="${REACH * 2}" fill="none"/>${bundles}</g>`
    + `<g transform="rotate(${NOTES_TURN} ${NOTES_PIVOT.join(' ')})"><path d="M${CUFF[0]} ${fine(cuffTop)} H${CUFF[1]} V${fine(cuffTop + 2.5)} H${CUFF[0]} Z" fill="${SHIRT}" ${ink(line * 0.7)}/></g>`; // (the sleeve ends at its foot)
  const vest = `<path d="M-10 -97 L10 -97 C18 -72 28 -40 30 8 L-30 8 C-28 -40 -18 -72 -10 -97 Z" fill="${VEST}" ${ink(line)}/>`
    + [[-6, -78], [5, -74], [-9, -62], [3, -58], [11, -54], [-14, -46], [-4, -42], [8, -38], [16, -32], [-18, -26], [-8, -22], [5, -18], [15, -12], [-22, -8], [-12, -4]]
      .map(([x, y]) => `<path d="M${x} ${y} l2 2 m0 -2 l-2 2" stroke="${VEST_FIGURE}" stroke-width="0.6"/>`).join('') // its figure
    + [-84, -72, -60, -48, -36, -24, -12].map(y => `<circle cx="0" cy="${y}" r="1.2" fill="${LINE}"/>`).join('')
    + `<path d="M-20 -40 Q-10 -30 0 -47 Q10 -30 20 -40" fill="none" stroke="${GOLD}" stroke-width="1.1"/><path d="M0 -46 v5" stroke="${GOLD}" stroke-width="0.8"/><circle cx="0" cy="-39.4" r="1.9" fill="${GOLD}" ${ink(0.5)}/>`; // the watch chain, pocket to pocket, and its fob
  const lapels = mirrored(`<path d="M-10 -99 L-23 -94 L-19 -86 L-24 -83 L-18 -50 C-15 -66 -12.4 -84 -10 -99 Z" fill="${LAPEL}" ${ink(line)}/><path d="M-11.8 -95.6 L-20.6 -92.4" stroke="#7a7276" stroke-width="0.8"/>`
    + `<path d="M-18 -50 C-21.6 -34 -26 -16 -29 8" fill="none" ${ink(line)}/><circle cx="-23" cy="-34" r="1.2" fill="${COAT_FOLD}"/>`); // the open fronts and their buttons
  const neck = `<path d="M-9.6 -112 L-9.8 -97 L9.8 -97 L9.6 -112 Z" fill="${SKIN}" ${ink(line)}/><path d="M-4 -103 Q0 -101.4 4 -103" fill="none" ${ink(0.5)}/>`;
  const collar = `<path d="M-11 -102.4 Q0 -100.4 11 -102.4 L11.4 -95.6 Q0 -94 -11.4 -95.6 Z" fill="${SHIRT}" ${ink(line * 0.8)}/>`
    + mirrored(`<path d="M-1 -101.2 L-6.4 -101.8 L-4.2 -97.6 Z" fill="${SHIRT}" ${ink(line * 0.7)}/>`) // the wings, turned down
    + mirrored(`<path d="M0 -95.6 C-3 -98 -6.6 -98.2 -7.6 -95.6 C-6.6 -93 -3 -93.2 0 -95.6 Z" fill="${LINE}"/>`) + `<circle cx="0" cy="-95.6" r="1.3" fill="${GOLD}" ${ink(0.4)}/>`; // the tie and its pin
  const edge = y => -10 - 6 * (y + 99) / 39; // the lapel's front edge, roughly
  // the four fingers of the hand on his lapel, the index finger uppermost: each from the back of the hand across the
  // lapel, round, and bent back round the lapel's edge
  const KNUCKLES = [[-23.8, -82.2], [-22.6, -78], [-21.4, -73.8], [-20.2, -69.6]], tipOf = ([, sy], k) => [edge(sy) + 2 - k * 0.15, sy + 0.5];
  const fingers = KNUCKLES.map(([sx, sy], k) => {
    const [tx, ty] = tipOf([sx, sy], k), h = 2.3 - k * 0.08;
    return `M${fine(sx)} ${fine(sy - h)} C${fine(sx + 3)} ${fine(sy - h - 0.5)} ${fine(tx - 3)} ${fine(ty - h - 0.3)} ${fine(tx - 0.7)} ${fine(ty - h + 0.25)} Q${fine(tx + 2.2)} ${fine(ty)} ${fine(tx - 0.7)} ${fine(ty + h - 0.25)}`
      + ` C${fine(tx - 3)} ${fine(ty + h + 0.3)} ${fine(sx + 3)} ${fine(sy + h + 0.5)} ${fine(sx)} ${fine(sy + h)} Q${fine(sx - 1.7)} ${fine(sy)} ${fine(sx)} ${fine(sy - h)} Z`;
  });
  // (the lines between them: from short of the knuckles to where the fingertips part)
  const betweenFingers = KNUCKLES.slice(1).map(([sx, sy], k) => {
    const [px, py] = KNUCKLES[k], [ax, ay] = tipOf(KNUCKLES[k], k), [bx, by] = tipOf([sx, sy], k + 1);
    const from = [(px + sx) / 2 + 3, (py + sy) / 2 + 0.25], to = [Math.min(ax, bx) - 0.9, (ay + by) / 2];
    return `M${fine(from[0])} ${fine(from[1])} Q${fine((from[0] + to[0]) / 2)} ${fine((from[1] + to[1]) / 2 - 0.35)} ${fine(to[0])} ${fine(to[1])}`;
  });
  // his right arm (on our left): the upper arm at his side, bent at the elbow, the forearm rising across his chest to
  // the hand that holds his lapel as one holds a strap: the lapel runs up out of the fist and down out of it, the
  // fingers across it and bent round its edge, the thumb bent over it
  // (drawn large and shown smaller, about a point on the lapel's edge, to be of a size with his other hand)
  const LAPEL_HAND = 0.84, LAPEL_HAND_AT = [edge(-76), -76], held = sizedPoint(LAPEL_HAND, ...LAPEL_HAND_AT);
  const [cuffNear, cuffFar] = [held([-28, -61]), held([-34, -69])];
  const GRIP = [[-45, -80.5], [-49.8, -50.5], [(cuffNear[0] + cuffFar[0]) / 2, (cuffNear[1] + cuffFar[1]) / 2]]; // (the upper arm at his side, the forearm up across his chest to the cuff)
  const gripArm = limbShape(GRIP, ARM, { setIn: [-SHOULDER[0], SHOULDER[1]] }), grip = drawnLimb(gripArm, COAT, line)
    + `<g transform="${sized(LAPEL_HAND, ...LAPEL_HAND_AT)}"><path d="M-34 -69 L-28 -61 L-26.6 -63 L-32.6 -71 Z" fill="${SHIRT}" ${ink(line * 0.7 / LAPEL_HAND)}/>` // a cuff
    + `<path d="M${fine(edge(-84) + 1)} -82 Q${fine(edge(-76) + 6)} -76 ${fine(edge(-67) + 2)} -64.6 L${fine(edge(-67) - 1)} -66 Z" fill="${LINE}" opacity="0.35"/>` // the fingers' shadow on his waistcoat
    // the hand, one shape under one outline: the back of the hand, his thumb growing out of it (bent at its joint,
    // lying diagonally over the lapel above the fingers), the four fingers; lines only between the fingers
    + wholeHand(['M-32.6 -71 C-31 -76.4 -28.4 -81.6 -25.6 -85 Q-24.4 -86.2 -23.4 -85 L-19.2 -67.6 Q-19.4 -65.8 -21.2 -65.2 L-26.6 -63 Z', digit([[-26.4, -81.6], [-26, -85.6], [-23.6, -87.6], [-18.4, -88.6]], 4.5), ...fingers], betweenFingers, line * 0.6 / LAPEL_HAND)
    + `<path d="M-20.5 -89.9 Q-17.5 -90.5 -17 -88.6 Q-17.3 -87.3 -19.6 -86.9" fill="none" ${ink(0.4 / LAPEL_HAND)} stroke-linecap="round"/></g>`; // the thumb's nail
  const face = mirrored(`<path d="${EAR}" fill="${SKIN}" ${ink(line * 0.75)}/><path d="M-17.4 -130 q-1.2 2.4 -0.3 4.8" fill="none" ${ink(0.4)}/>`) // ears
    + `<path d="${FACE}" fill="${SKIN}" ${ink(line)}/>` // the face; the hat hides its top
    + mirrored(`<path d="${WHISKER}" fill="${WHISKERS}" ${ink(line * 0.75)}/>`
      + `<path d="M-14.6 -137 q-1 5.6 -0.3 11 M-15 -122 q0.4 5.4 3.6 9.8 M-13 -119 q0.5 4.6 3.2 8.4 M-11.2 -113 q0.6 2.6 2 4.4 M-15.4 -117 q0.4 3 1.6 5" fill="none" stroke="${GREY_LINE}" stroke-width="0.5" stroke-linecap="round"/>`) // side whiskers from his temples down, bushy over the jowls, his chin shaven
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
    + mirrored(`<path d="M-10.4 -113.8 q-1.2 0.4 -1.6 1.6" fill="none" ${ink(0.6)}/><path d="M-12 -120.6 Q-10 -118.4 -7.6 -118.8" fill="none" ${ink(0.4)}/>`) // smile lines (the rest of them: along the moustache's top, see below), the cheeks lifted
    // his mouth, open in a laugh just under the moustache, drawn the ligne-claire way: one outline, a band of upper
    // teeth, the dark of the mouth, the tongue and just the edge of the lower teeth, and a line for the lower lip
    + `<path d="M-9.2 -112.8 Q0 -111.4 9.2 -112.8 Q6.4 -107.5 0 -107.3 Q-6.4 -107.5 -9.2 -112.8 Z" fill="#5a2420" ${ink(0.7)}/>`
    + `<path d="M-8.4 -112.6 Q0 -111.2 8.4 -112.6 Q8 -111.6 7.6 -110.8 Q0 -109.8 -7.6 -110.8 Q-8 -111.6 -8.4 -112.6 Z" fill="${SHIRT}"/>`
    + `<path d="M-5.2 -108.6 Q0 -110.9 5.2 -108.6 Q0 -107.5 -5.2 -108.6 Z" fill="#a8564a"/>` // the tongue
    + `<path d="M-4.2 -108.2 Q0 -109 4.2 -108.2 Q2.3 -107.5 0 -107.5 Q-2.3 -107.5 -4.2 -108.2 Z" fill="${SHIRT}"/>` // the edge of the lower teeth
    + `<path d="M-5 -106.1 Q0 -104.7 5 -106.1" fill="none" ${ink(0.55)}/>` // the lower lip
    + `<path d="M-3.2 -103.3 Q0 -104.5 3.2 -103.3" fill="none" ${ink(0.4)}/><path d="M0 -102.5 v1" fill="none" ${ink(0.35)}/>` // his chin: the crease over it, its cleft
    + mirrored(`<path d="M-8 -106.6 Q-7.4 -104.6 -6 -103.2" fill="none" ${ink(0.35)}/>`) // (where the jowls end and the chin begins)
    // a neat moustache, each half fluttering in the breeze and the shaking of the train, from its root under his nose;
    // the smile line along its top goes with it (else, as it dips, the line's end would show above it)
    + mirrored(`<g class="hero-tache"><path d="M-4.6 -115.8 Q-10.4 -114.6 -11 -111" fill="none" ${ink(0.45)}/><path d="M0 -115 C-3 -116.4 -8 -115.8 -10.8 -111.6 C-7.8 -112.6 -3.8 -112.8 0 -112.4 Z" fill="${WHISKERS}" ${ink(0.7)}/><path d="M-2 -114.2 l-1 1.4 M-4.4 -114.2 l-1.2 1.4 M-6.6 -113.2 l-1 1.2" stroke="${GREY_LINE}" stroke-width="0.4"/></g>`);
  const hat = `<g transform="rotate(-4 0 -138)">`
    + `<path d="M-15.6 -138 L-17.2 -170 C-6 -172.4 6 -172.4 17.2 -170 L15.6 -138 Z" fill="#1e1c1e" ${ink(line)}/>`
    + `<path d="M-15.8 -141.6 L15.8 -141.6 L16.1 -147 L-16.1 -147 Z" fill="#4a4448"/>` // the band
    + `<path d="M-9.6 -150 L-10.6 -166" stroke="#7a7478" stroke-width="2.2" stroke-linecap="round" opacity="0.8"/>` // the sheen of the silk
    + `<path d="M-24 -142 Q-21 -135.8 -12 -136.6 L12 -136.6 Q21 -135.8 24 -142 Q19 -138.8 0 -139 Q-19 -138.8 -24 -142 Z" fill="#1e1c1e" ${ink(line)}/></g>`; // its curled brim, low over his brows
  // To lift him off the train behind him (which is drawn a little lighter, too): a heavier contour around the whole of
  // him, as a foreground figure has in ligne claire.
  const headFrame = (inner, outer = '') => `<g transform="translate(0 -97) scale(1.12) translate(0 97)">${outer}<g transform="rotate(-3 0 -104)">${inner}</g></g>`;
  const contour = `<g fill="${LINE}" stroke="${LINE}" stroke-width="3.4" stroke-linejoin="round">`
    + [BODY, ...raisedArm.parts, ...gripArm.parts]
      .map(d => `<path d="${d}"/>`).join('')
    + headFrame(mirrored(`<path d="${EAR} Z"/>`)
      + `<path d="${FACE}"/>` + mirrored(`<path d="${WHISKER}"/>`)
      + `<g transform="rotate(-4 0 -138)"><path d="M-15.6 -138 L-17.2 -170 C-6 -172.4 6 -172.4 17.2 -170 L15.6 -138 Z"/><path d="M-24 -142 Q-21 -135.8 -12 -136.6 L12 -136.6 Q21 -135.8 24 -142 Q19 -138.8 0 -139 Q-19 -138.8 -24 -142 Z"/></g>`,
      `<path d="M-9.6 -112 L-9.8 -97 L9.8 -97 L9.6 -112 Z"/>`) + '</g>';
  // a white carnation in his buttonhole: it is a day to dress for
  const carnation = `<g transform="translate(17.4 -87.6) scale(0.92)"><path d="M0.4 2 q-0.2 3 -2 5.2" fill="none" stroke="#6a7a4a" stroke-width="1" stroke-linecap="round"/><path d="M-0.2 4 q-2.6 -0.2 -3.4 1.6 q2.2 0.6 3.2 -0.4 Z" fill="#7a8a56" ${ink(0.35)}/>`
    + [0, 60, 120, 180, 240, 300].map(turn => `<circle cx="${fine(Math.cos(turn * Math.PI / 180) * 1.9)}" cy="${fine(Math.sin(turn * Math.PI / 180) * 1.9)}" r="1.5" fill="#fffaf0" ${ink(0.4)}/>`).join('')
    + `<circle r="1.7" fill="#fffaf0"/><path d="M-0.9 -0.3 q0.9 -0.9 1.8 0 M-0.6 0.8 q0.6 0.6 1.3 0" fill="none" ${ink(0.3)}/></g>`;
  return contour + coat + vest + lapels + carnation + headFrame(`${face}${hat}`, `${neck}${collar}`) + raised + shownOff + grip;
}

// ---------- the train: an engine and a coach, drawn for this picture ----------
// An American day coach of the 1850s, in its own box (120 by 80, its rail at 70, like the game's pictures): a
// clerestory roof with little windows and lamp chimneys, the railroad's name on the letterboard (turned back to read
// right in the mirrored picture), arched windows with passengers in them, panelled sides, open platforms with railings
// and steps at both ends, a brake wheel at the back, truss rods under the floor and two four-wheeled trucks on springs.
// a window's frame: a pale moulding with a fine ink line on it
const framed = pane => `<path d="${pane}" fill="none" stroke="#e8d8b0" stroke-width="0.9"/><path d="${pane}" fill="none" ${ink(0.4)}/>`;
// what is seen through a window: cut off by it (`id`: the clip path's, unique in the picture)
// (`behind`: what is drawn under it, as the glass)
const seenThrough = (id, pane, inside, behind = '') => `<clipPath id="${id}"><path d="${pane}"/></clipPath>${behind}<g clip-path="url(#${id})">${inside}</g>`;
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
    + limb([[x - 1.4, 41], [x + 1.5, 44.4], fistWrist(x + 3.6, 47.4, 175, 0.5)], [0.8, 0.62, 0.5], '#2a3440', 0.25) + fist(x + 3.6, 47.4, 175, 0.5)
    + HATS.cap(x, y, r, '#2a3440') + `<rect x="${fine(x - 0.2)}" y="${fine(y - r * 0.95)}" width="0.9" height="0.6" fill="${BRASS}"/>`;
}
const seatX = i => 15 + i * 11.4; // the left of the coach's i-th window
function coach(seats, conductorAt) {
  const windows = seats.map((who, i) => {
    const x = seatX(i), pane = `M${x} 43.2 V35.4 A3.4 3.4 0 0 1 ${fine(x + 6.8)} 35.4 V43.2 Z`;
    return seenThrough(`hero-first-pane-${i}`, pane, PASSENGERS[who](x + 3.2, 38.9, 2.05), `<path d="${pane}" fill="${GLASS}"/>`) + framed(pane);
  }).join('');
  // (what reaches out of a window is outside the coach, before all of it: drawn last, so that nothing of the coach cuts it off)
  const reaching = seats.map((who, i) => REACHING[who]?.(seatX(i) + 3.2, 38.9, 2.05) ?? '').join('');
  const panels = seats.map((_, i) => `<rect x="${fine(seatX(i))}" y="46.2" width="6.8" height="5.6" rx="0.6" fill="none" stroke="#5a2414" stroke-width="0.35"/>`).join('');
  const clerestory = Array.from({ length: 14 }, (_, k) => `<rect x="${fine(19 + k * 6)}" y="16.2" width="3.4" height="2.2" fill="${GLASS}" ${ink(0.25)}/>`).join('');
  const lettering = `<text x="47" y="29.3" text-anchor="middle" transform="matrix(-1 0 0 1 120 0)" font-family="'Playfair Display', Georgia, serif" font-weight="700" font-size="4.3" letter-spacing="1.1" fill="#e8c068">FIRST CLASS</text>`;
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
    + conductor(conductorAt) + reaching
    + `</svg>`;
}

// The engine, drawn for this picture in the coach's manner (fine ink outlines, flat colours, its parts all there): an
// American 4-4-0 of the 1850s with its tender, as the game's American is laid out (in the same box, 200 by 80, the
// rail at 70; it begins at ENGINE_LEFT). From the front: a slatted pilot and the buffer beam; the smokebox, riveted,
// with a box headlamp on its bracket and a balloon stack; cylinders with their steam chests and drain cocks, the
// crosshead in its guides, main rod and side rod on the crank pins; a four-wheeled leading truck and two pairs of
// spoked driving wheels with their counterweights; the boiler in Russia iron with brass bands, a handrail on
// stanchions, the bell in its yoke, sand dome and steam dome, the sand pipe, a whistle; the wooden cab with arched
// windows and a curved roof; and the tender, lined out, on two trucks, its coal heaped up.
const ENGINE_LEFT = 30.5, STACK_TOP = [175, 1.6];
const RED = '#a33a2a', STEEL = '#b9b4a8', RUSSIA = '#4f6a76', SMOKEBOX = '#2e2c2c', TENDER = '#2f5a3e';
// a spoked wheel: steel tyre, red rim, spokes and hub; a driving wheel has its crank pin (at `pin` degrees, 5.6 out)
// and a counterweight opposite
function spoked(cx, cy, r, spokes, pin = null) {
  const rim = r * 0.9, inner = r * 0.74, hub = Math.max(1.3, r * 0.2), at = (a, d) => `${fine(cx + Math.cos(a) * d)} ${fine(cy + Math.sin(a) * d)}`;
  const arms = Array.from({ length: spokes }, (_, k) => { const a = (k + 0.5) * 2 * Math.PI / spokes; return `M${at(a, hub)} L${at(a, inner)}`; }).join(' ');
  const turn = pin == null ? 0 : (pin + 180) * Math.PI / 180;
  const weight = pin == null ? '' : `<path d="M${at(turn - 0.62, inner)} A${fine(inner)} ${fine(inner)} 0 0 1 ${at(turn + 0.62, inner)} Z" fill="${RED}" ${ink(0.3)}/>`;
  const crank = pin == null ? '' : `<path d="M${cx} ${cy} L${at(pin * Math.PI / 180, 5.6)}" stroke="${LINE}" stroke-width="3" stroke-linecap="round"/><path d="M${cx} ${cy} L${at(pin * Math.PI / 180, 5.6)}" stroke="${RED}" stroke-width="2.3" stroke-linecap="round"/>`;
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#a3a39e" ${ink(0.5)}/><circle cx="${cx}" cy="${cy}" r="${fine(rim)}" fill="${RED}" ${ink(0.35)}/>`
    + `<circle cx="${cx}" cy="${cy}" r="${fine(inner)}" fill="#1f1c1a" ${ink(0.3)}/>${weight}`
    + `<path d="${arms}" stroke="${LINE}" stroke-width="${fine(r * 0.1 + 0.55)}"/><path d="${arms}" stroke="${RED}" stroke-width="${fine(r * 0.1)}"/>`
    + crank + `<circle cx="${cx}" cy="${cy}" r="${fine(hub)}" fill="${RED}" ${ink(0.35)}/><circle cx="${cx}" cy="${cy}" r="${fine(hub * 0.45)}" fill="${BRASS}" ${ink(0.22)}/>`;
}
// a rod from pin to pin: a steel bar, a boss round each pin
const rod = ([x0, y0], [x1, y1], width) => `<path d="M${x0} ${y0} L${x1} ${y1}" stroke="${LINE}" stroke-width="${fine(width + 0.7)}" stroke-linecap="round"/><path d="M${x0} ${y0} L${x1} ${y1}" stroke="${STEEL}" stroke-width="${fine(width)}" stroke-linecap="round"/>`
  + [[x0, y0], [x1, y1]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${fine(width * 0.85)}" fill="${STEEL}" ${ink(0.35)}/><circle cx="${x}" cy="${y}" r="${fine(width * 0.32)}" fill="${IRON}"/>`).join('');
const rivets = (points, r = 0.24) => points.map(([x, y]) => `<circle cx="${fine(x)}" cy="${fine(y)}" r="${r}" fill="#6f6a62"/>`).join('');
const column = (x, y0, y1, step = 2.4) => Array.from({ length: Math.floor((y1 - y0) / step) + 1 }, (_, k) => [x, y0 + k * step]);
// a dome of polished brass on the boiler, from x0 to x1, its top at y `top`: its base ring, a band, a knob
const dome = (x0, x1, top) => { const mid = (x0 + x1) / 2; return `<path d="M${x0 + 0.3} 26 L${fine(x0 + 1.1)} ${fine(top + 5.4)} Q${mid} ${fine(top - 0.4)} ${fine(x1 - 1.1)} ${fine(top + 5.4)} L${x1 - 0.3} 26 Z" fill="${BRASS}" ${ink(0.5)}/>`
  + `<path d="M${fine(x0 + 1)} ${fine(top + 6)} H${fine(x1 - 1)}" ${ink(0.3)}/><path d="M${fine(x0 + 2.4)} ${fine(top + 4.6)} Q${fine(x0 + 2.2)} ${fine(top + 12)} ${fine(x0 + 2)} 24.4" fill="none" stroke="#f4e2a4" stroke-width="0.7" stroke-linecap="round"/>`
  + `<rect x="${x0 - 0.4}" y="24.8" width="${fine(x1 - x0 + 0.8)}" height="1.5" rx="0.5" fill="#b08a3a" ${ink(0.3)}/><circle cx="${mid}" cy="${fine(top + 1.9)}" r="0.9" fill="${BRASS}" ${ink(0.3)}/>`; };

const CAB_PANES = [83.5, 91.5], cabPane = x => `M${x} 24.6 V17.8 A3 3 0 0 1 ${x + 6} 17.8 V24.6 Z`; // the cab's two windows
function engine() {
  const pin = 152, crank = cx => [fine(cx + Math.cos(pin * Math.PI / 180) * 5.6), fine(58.5 + Math.sin(pin * Math.PI / 180) * 5.6)];
  // the tender: two trucks, the frame, the tank lined out, its flared top, the coal
  const tenderTruck = x => `<rect x="${x - 5}" y="61.2" width="19" height="2" rx="0.7" fill="${IRON}" ${ink(0.4)}/>`
    + [0, 1, 2].map(k => `<ellipse cx="${x + 4.5}" cy="${fine(59.6 + k * 0.9)}" rx="2" ry="0.5" fill="#5a524a" ${ink(0.22)}/>`).join('')
    + spoked(x, 65.5, 4.5, 8) + spoked(x + 9, 65.5, 4.5, 8)
    + `<rect x="${x - 1.3}" y="64.4" width="2.6" height="2.2" rx="0.4" fill="#4a443e" ${ink(0.3)}/><rect x="${x + 7.7}" y="64.4" width="2.6" height="2.2" rx="0.4" fill="#4a443e" ${ink(0.3)}/>`;
  const coal = [[34.5, 1.9], [38.4, 2.6], [42.8, 3.1], [47.4, 3.6], [52.2, 3.2], [56.8, 3.8], [61.6, 3.3], [66.2, 2.8], [70.4, 3], [74.4, 2.2]]
    .map(([x, r], k) => `<path d="M${fine(x - r)} 38 Q${fine(x - r)} ${fine(38 - r * 1.25)} ${x} ${fine(38 - r * 1.3 - (k % 2) * 0.5)} Q${fine(x + r)} ${fine(38 - r * 1.25)} ${fine(x + r)} 38 Z" fill="${k % 3 ? '#2a2420' : '#3a322c'}" ${ink(0.4)}/>`
      + `<path d="M${fine(x - r * 0.45)} ${fine(38 - r * 0.95)} l${fine(r * 0.5)} ${fine(-r * 0.15)}" stroke="#7a7068" stroke-width="0.35" stroke-linecap="round"/>`).join('');
  const tender = tenderTruck(37.5) + tenderTruck(62.5)
    + `<rect x="31.5" y="57.2" width="46.5" height="2.8" fill="${IRON}" ${ink(0.45)}/><rect x="28" y="56.4" width="3.6" height="1.6" fill="${IRON}"/><rect x="77.8" y="56.2" width="4" height="1.5" fill="${IRON}"/>`
    + coal + `<rect x="32.2" y="40.4" width="45" height="17" fill="${TENDER}" ${ink(0.6)}/>`
    + `<rect x="34.6" y="43.2" width="40.2" height="11.6" rx="1.2" fill="none" stroke="${BRASS}" stroke-width="0.5"/><rect x="35.8" y="44.4" width="37.8" height="9.2" rx="0.8" fill="none" stroke="#1f3a28" stroke-width="0.35"/>`
    + rivets(Array.from({ length: 15 }, (_, k) => [34 + k * 3, 56.2]))
    + `<path d="M31.4 40.6 L30.6 37.4 H78.6 L77.8 40.6 Z" fill="#274a34" ${ink(0.5)}/><path d="M31.2 39 H78" stroke="${BRASS}" stroke-width="0.35"/>`
    + `<rect x="33.4" y="35.2" width="6.4" height="2.4" rx="0.5" fill="#274a34" ${ink(0.4)}/><path d="M77.6 40 V31.6 q0 -1.2 -1.2 -1.2" fill="none" ${ink(0.45)}/>`; // the water hatch; a handrail by the cab
  // the frame, the ashpan, the wheels
  const frame = `<rect x="80.5" y="46.6" width="101.5" height="14.6" fill="#24211e" ${ink(0.5)}/><path d="M103.4 47 L105 57.4 H115.6 L117.2 47 Z" fill="#191715" ${ink(0.4)}/>`
    + `<rect x="144" y="59.6" width="27" height="2.2" rx="0.8" fill="${IRON}" ${ink(0.4)}/><path d="M157.2 52 V59.6" stroke="${IRON}" stroke-width="2"/>`
    + [100, 126].map(x => `<path d="M${x - 7} 47.4 Q${x} 44.4 ${x + 7} 47.4 M${x - 6} 48.2 Q${x} 45.6 ${x + 6} 48.2" fill="none" stroke="#6a625a" stroke-width="0.45"/>`).join(''); // (the springs over the driving axles)
  const wheels = spoked(150, 63.5, 6.5, 10) + spoked(164.5, 63.5, 6.5, 10) + spoked(100, 58.5, 11.5, 14, pin) + spoked(126, 58.5, 11.5, 14, pin);
  // the motion: cylinder and steam chest, guides, crosshead, the rods
  const motion = `<rect x="147.4" y="45" width="1.5" height="7.6" fill="${IRON}" ${ink(0.3)}/>`
    + `<rect x="148" y="46.5" width="19.4" height="0.9" fill="${STEEL}" ${ink(0.25)}/><rect x="148" y="51" width="19.4" height="0.9" fill="${STEEL}" ${ink(0.25)}/>`
    + `<path d="M158 49.2 H167.4" stroke="${LINE}" stroke-width="1.2"/><path d="M158 49.2 H167.4" stroke="${STEEL}" stroke-width="0.7"/>`
    + rod([156.4, 49.2], crank(126), 1.7) + rod(crank(100), crank(126), 2)
    + `<rect x="154.2" y="47.4" width="4.4" height="3.6" rx="0.5" fill="${STEEL}" ${ink(0.35)}/><circle cx="156.4" cy="49.2" r="0.7" fill="${IRON}"/>`
    + `<rect x="167" y="44.4" width="15.8" height="9.8" rx="1.6" fill="#3f545e" ${ink(0.55)}/><rect x="167" y="44.4" width="1.9" height="9.8" rx="0.8" fill="${BRASS}" ${ink(0.3)}/><rect x="180.9" y="44.4" width="1.9" height="9.8" rx="0.8" fill="${BRASS}" ${ink(0.3)}/>`
    + `<path d="M169.4 46.6 H180.6" stroke="#fff" stroke-width="1.2" opacity="0.14"/><path d="M174.9 44.6 V54" stroke="${BRASS}" stroke-width="0.5"/>`
    + `<rect x="171" y="54.2" width="1" height="1.7" fill="${BRASS}" ${ink(0.2)}/><rect x="179" y="54.2" width="1" height="1.7" fill="${BRASS}" ${ink(0.2)}/>`; // the drain cocks
  // the pilot: a wedge of slats; the buffer beam, bolted; a coupling link at the pilot's nose
  const pilot = `<path d="M184 48.4 L196.8 69.4 L183.2 69.4 Z" fill="#7a4a2a" ${ink(0.55)}/>`
    + [4.2, 8.4, 12.6, 16.8].map(d => `<path d="M184.2 ${fine(48.4 + d)} L${fine(196.8 - d * 12.8 / 21)} 69.2" fill="none" ${ink(0.4)}/>`).join('')
    + `<path d="M183.6 67 H195" stroke="${LINE}" stroke-width="0.4"/><rect x="195.6" y="66.4" width="3" height="1.3" rx="0.6" fill="${IRON}" ${ink(0.25)}/>`
    + `<rect x="181.8" y="41.8" width="4.4" height="9.4" rx="0.5" fill="#7a2a1e" ${ink(0.5)}/>${rivets([[184, 44], [184, 49]], 0.4)}`;
  // the boiler: firebox, barrel, smokebox; bands, rivets, handrail, sand pipe
  const boiler = `<path d="M101.5 47.4 V27 Q101.5 23.4 105.2 23.4 H113.8 Q117.6 23.4 117.6 27 V47.4 Z" fill="${RUSSIA}" ${ink(0.6)}/>`
    + rivets([...column(103, 27.6, 45.6), ...column(116.2, 27.6, 45.6)])
    + `<rect x="117" y="26" width="52.4" height="17.4" fill="${RUSSIA}" ${ink(0.6)}/><rect x="117.4" y="27.2" width="51.6" height="2.6" fill="#fff" opacity="0.15"/><rect x="117.4" y="38.8" width="51.6" height="4.2" fill="#000" opacity="0.13"/>`
    + [117, 129.6, 142.5, 155.3, 167.8].map(x => `<rect x="${x}" y="26" width="1.5" height="17.4" fill="${BRASS}" ${ink(0.25)}/>`).join('')
    + `<rect x="169" y="25.4" width="14" height="18" rx="1" fill="${SMOKEBOX}" ${ink(0.6)}/><rect x="182.3" y="24.8" width="1.7" height="19.2" rx="0.7" fill="#454240" ${ink(0.35)}/>`
    + rivets([...column(170.6, 27.2, 41.6), ...column(181, 27.2, 41.6), ...[173, 175.4, 177.8].map(x => [x, 27.2])])
    + `<path d="M150.4 26 C150.4 33 148.6 38 147 43" fill="none" stroke="${LINE}" stroke-width="0.9"/><path d="M150.4 26 C150.4 33 148.6 38 147 43" fill="none" stroke="#8a7a5c" stroke-width="0.45"/>` // the sand pipe, down from its dome
    + `<path d="M102 32 H181.6" stroke="${LINE}" stroke-width="0.95"/><path d="M102 32 H181.6" stroke="#e0c070" stroke-width="0.5"/>`
    + [109.6, 123.4, 136, 148.8, 161.6, 175].map(x => `<path d="M${x} 32 v2.2" stroke="${LINE}" stroke-width="0.5"/><circle cx="${x}" cy="32" r="0.62" fill="${BRASS}" ${ink(0.22)}/>`).join('')
    + `<rect x="101.5" y="43" width="82.6" height="1.9" fill="#2a2622" ${ink(0.4)}/><path d="M101.8 43.5 H183.8" stroke="#7a7268" stroke-width="0.3"/>` // the running board
    + `<rect x="170" y="39.4" width="10.2" height="5.2" rx="0.7" fill="#3f545e" ${ink(0.45)}/><rect x="169.4" y="39" width="11.4" height="1.3" rx="0.5" fill="${BRASS}" ${ink(0.25)}/>${rivets([[171.6, 42.4], [175.1, 42.4], [178.6, 42.4]], 0.3)}`; // the steam chest on its cylinder, before the smokebox
  // on the boiler: steam dome and whistle, sand dome, the bell in its yoke; the stack; the headlamp
  const fittings = dome(130, 141, 14.4) + dome(148.1, 159.1, 15.6)
    + `<path d="M135.5 16.3 V12.4" stroke="${LINE}" stroke-width="1"/><rect x="134.5" y="9.4" width="2" height="3.2" rx="0.5" fill="${BRASS}" ${ink(0.3)}/><path d="M134.3 9.4 h2.4" ${ink(0.4)}/>` // the whistle on the steam dome
    + `<path d="M110 23.4 V20.6 M108.2 20.6 H111.8" ${ink(0.45)}/><rect x="108.4" y="17.4" width="1.3" height="3.2" rx="0.4" fill="${BRASS}" ${ink(0.25)}/><rect x="110.3" y="17.4" width="1.3" height="3.2" rx="0.4" fill="${BRASS}" ${ink(0.25)}/>` // the safety valves
    + `<path d="M161 26 V19 Q161 17.6 163.4 17.6 Q165.8 17.6 165.8 19 V26" fill="none" ${ink(0.5)}/>`
    + `<path d="M161.9 24 Q162 20 163.4 19.6 Q164.8 20 164.9 24 L165.4 24.7 H161.4 Z" fill="${BRASS}" ${ink(0.35)}/><circle cx="163.4" cy="25.1" r="0.5" fill="${IRON}"/><circle cx="163.4" cy="18.9" r="0.55" fill="${BRASS}" ${ink(0.2)}/>`
    + `<path d="M172.2 25.6 L172.6 17 L167.2 5.6 H182.8 L177.4 17 L177.8 25.6 Z" fill="#2a2622" ${ink(0.6)}/><rect x="171" y="24.4" width="8" height="1.7" rx="0.5" fill="#454240" ${ink(0.3)}/>`
    + `<rect x="172" y="16.2" width="6" height="1.5" rx="0.4" fill="${BRASS}" ${ink(0.25)}/><path d="M169.6 8.4 L173.2 16 M180.4 8.4 L176.8 16" stroke="#4a443e" stroke-width="0.4"/>`
    + `<path d="M167.4 4.4 Q175 -0.8 182.6 4.4 Z" fill="#3a3430" ${ink(0.45)}/><path d="M170.4 3 L172 4.2 M173.4 1.8 L174.4 4.2 M176.6 1.8 L175.6 4.2 M179.6 3 L178 4.2" stroke="#6a625a" stroke-width="0.3"/>` // its netted top
    + `<rect x="166.5" y="4.2" width="17" height="1.9" rx="0.9" fill="${BRASS}" ${ink(0.3)}/>`
    + `<path d="M175.2 25.4 V23.6 H184 V25.4" fill="none" ${ink(0.5)}/><rect x="175.4" y="17.4" width="8.2" height="6.4" fill="#2a2622" ${ink(0.5)}/><rect x="176.5" y="18.5" width="4.2" height="4.2" fill="none" stroke="${BRASS}" stroke-width="0.4"/>`
    + `<rect x="183.2" y="17.8" width="1.2" height="5.6" rx="0.4" fill="${BRASS}" ${ink(0.25)}/><path d="M174.6 17.5 L179.5 14.6 L184.6 17.5 Z" fill="#2a2622" ${ink(0.4)}/><rect x="178.7" y="13" width="1.6" height="1.8" rx="0.3" fill="#2a2622" ${ink(0.3)}/>`;
  // the cab: wooden, panelled, two arched windows, a curved roof over it; its step
  const cab = `<rect x="79.5" y="13.4" width="22" height="30.4" fill="${WOOD}" ${ink(0.6)}/><rect x="79.5" y="13.4" width="22" height="2" fill="${WOOD_LIGHT}" ${ink(0.3)}/>`
    + `<path d="M79.5 26.4 H101.5" stroke="#5a2414" stroke-width="0.55"/>` + [81.3, 91.3].map(x => `<rect x="${x}" y="28.2" width="8.4" height="13" rx="0.6" fill="none" stroke="#5a2414" stroke-width="0.4"/>`).join('')
    + CAB_PANES.map(x => `<path d="${cabPane(x)}" fill="${GLASS}"/>${framed(cabPane(x))}`).join('')
    + `<path d="M76.4 14 Q90.5 7.2 104.6 14 L104.4 15.3 Q90.5 9 76.6 15.3 Z" fill="${ROOF}" ${ink(0.5)}/>`
    + `<rect x="78.4" y="43.4" width="23.6" height="1.9" fill="#2a2622" ${ink(0.4)}/><path d="M79.4 45.3 V52.4 H82.6 M79.4 49 H82.6" fill="none" ${ink(0.45)}/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 80">${tender}${frame}${wheels}${motion}${pilot}${boiler}${fittings}${cab}</svg>`;
}

// the train: the engine (its front at x `front`), its tender and a coach, its back end out of the picture
function train(front) {
  const art = engine().replace(/<\/svg>$/, `${touches()}</svg>`); // standing still
  const ex = front - (200 - ENGINE_LEFT) * SCALE, gap = 3 * SCALE;
  const first = ex - gap - 120 * SCALE;
  const couple = x => `<rect x="${num(x)}" y="${num(WHEELS_Y - 15.2 * SCALE)}" width="${num(gap)}" height="${num(1.6 * SCALE)}" fill="#1a1816"/>`;
  const parts = nest(coach(['lady', 'clerk', 'gentleman', 'reader', 'lady', 'boy', 'waver', 'clerk'], 115), first, 120, '0 0 120 80') + couple(ex - gap)
    + nest(art, ex, 200 - ENGINE_LEFT, `${ENGINE_LEFT} 0 ${200 - ENGINE_LEFT} 80`);
  return { svg: parts, chimney: [ex + (STACK_TOP[0] - ENGINE_LEFT) * SCALE, WHEELS_Y - 70 * SCALE + STACK_TOP[1] * SCALE] }; // (where its smoke comes from)
}

// Life on the engine (in its own coordinates): the driver leaning out of the cab, his forearm over the sill; the
// fireman's face lit by the fire; the headlamp lit; flags on its buffer beam; steam spurting from the cylinders'
// drain cocks.
function touches() {
  // (a man in the cab is seen through its window: cut off by it, and its frame drawn again over him)
  const inCab = (k, man) => seenThrough(`hero-cab-pane-${k}`, cabPane(CAB_PANES[k]), man) + framed(cabPane(CAB_PANES[k]));
  const fireman = inCab(0, head(86.4, 20.1, 2.4, { skin: '#e0a070', nose: 0.95, chin: 1.1 }) + dressed(86.4, 20.1, 2.4, 25.6, '#4a3a2e') + HATS.cap(86.4, 20.1, 2.4, '#4a3a2e'));
  // (the driver's body likewise; his head is out of the window, and his near arm: the elbow and forearm on the sill)
  const driver = inCab(1, dressed(95.4, 19.4, 2.6, 25.6, '#3a4a5a', { tie: '#a33a2a' }))
    + limb([[92.9, 21.9], [93, 24.2], fistWrist(97.3, 24.3, 90, 0.72)], [1, 0.85, 0.75], '#3a4a5a', 0.28) + fist(97.3, 24.3, 90, 0.72)
    + head(95.4, 19.4, 2.6, { nose: 1.2, droop: 0.3 }) + moustache(95.4, 19.4, 2.6, { walrus: true }) + HATS.cap(95.4, 19.4, 2.6);
  const lamp = `<path d="M184.5 19.4 L236 10 L236 33 L184.5 22.4 Z" fill="url(#hero-beam)"/><circle cx="183.8" cy="20.8" r="6.4" fill="url(#hero-lamp)"/>`;
  const wisps = [['f', 172], ['b', 180]].flatMap(([way, x]) => [0, 0.43, 0.86].map(delay =>
    `<circle class="hero-wisp ${way}" cx="${x}" cy="56" r="2.4" fill="url(#hero-puff-light)" style="animation-delay:${delay + (way === 'b' ? 0.2 : 0)}s"/>`)).join('');
  // It is the line's opening day: two flags on the buffer beam, streaming back on the breeze (the far one first)
  // (each on its staff, leaning out over the pilot: a swallow-tailed flag of two bands, waving)
  const TOP_EDGE = 'M0 0 C-3 -1.7 -6 1.5 -9 0 L-11.6 -0.7 L-8.8 3.6', BOTTOM_EDGE = 'L-11.6 7.9 L-9 7.2 C-6 8.7 -3 5.5 0 7.2 Z';
  const flag = ([x0, y0], [x1, y1], delay) =>
    `<path d="M${x0} ${y0} L${x1} ${y1}" fill="none" stroke="#3a2e24" stroke-width="0.9" stroke-linecap="round"/><circle cx="${x1}" cy="${y1}" r="0.8" fill="${BRASS}" ${ink(0.3)}/>`
    + `<g transform="translate(${fine(x1 - 0.4)} ${fine(y1 + 1)})"><g class="hero-flag" style="animation-delay:${delay}s">`
    + `<path d="${TOP_EDGE} ${BOTTOM_EDGE}" fill="#f6efd8" ${ink(0.45)}/><path d="${TOP_EDGE} C-6 5.1 -3 1.9 0 3.6 Z" fill="#a8402c" ${ink(0.3)}/></g></g>`;
  const flags = flag([185.2, 44], [197.4, 23.6], -0.6) + flag([186.4, 44.6], [198.8, 33.6], 0);
  return fireman + driver + lamp + flags + wisps;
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

// A post-and-rail fence along the far side of the line, at the back of its verge (railways were fenced from the start).
const FENCE_FOOT = RAIL_Y - 11, FENCE_TOP = FENCE_FOOT - 19;
function fence() {
  const rail = y => `<path d="M0 ${y} H${W} v1.6 H0 Z" fill="#e6dcc0" ${ink(0.35)}/>`;
  let posts = '';
  for (let x = 6; x < W; x += 15) posts += `<path d="M${x - 1} ${FENCE_FOOT} V${FENCE_TOP} q1 -1 2 0 V${FENCE_FOOT} Z" fill="#9a8c6e" ${ink(0.4)}/>`;
  // where the path from the town meets it, a gate: more bars and a brace between two taller posts
  const [left, right] = [516, 531], bar = y => `<path d="M${left + 1} ${y} H${right - 1}" stroke="#e6dcc0" stroke-width="1" /><path d="M${left + 1} ${y - 0.5} H${right - 1} M${left + 1} ${y + 0.5} H${right - 1}" stroke="${LINE}" stroke-width="0.25"/>`;
  const gate = [6.4, 14, 17.4].map(down => bar(FENCE_TOP + down)).join('')
    + `<path d="M${left + 1.2} ${FENCE_FOOT - 1.2} L${right - 1.2} ${FENCE_TOP + 3.2}" stroke="#cfc3a2" stroke-width="1" /><path d="M${left + 1.2} ${FENCE_FOOT - 1.7} L${right - 1.2} ${FENCE_TOP + 2.7} M${left + 1.2} ${FENCE_FOOT - 0.7} L${right - 1.2} ${FENCE_TOP + 3.7}" stroke="${LINE}" stroke-width="0.25"/>`
    + [left, right].map(x => `<path d="M${x - 1.3} ${FENCE_FOOT} V${FENCE_TOP - 2.4} q1.3 -1.3 2.6 0 V${FENCE_FOOT} Z" fill="#9a8c6e" ${ink(0.4)}/>`).join('');
  return rail(FENCE_TOP + 2.5) + rail(FENCE_TOP + 10) + posts + gate;
}

// The path from the town down the hill and across the meadow to the line: narrow far off, wide where it reaches us.
function path() {
  const [p0, p1, p2, p3] = [[500, 119], [468, 140], [548, 172], [523, FENCE_FOOT]];
  const at = t => [0, 1].map(k => (1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t ** 2 * p2[k] + t ** 3 * p3[k]);
  const steps = Array.from({ length: 25 }, (_, k) => k / 24), half = t => 0.5 + 4.6 * t ** 2.2;
  const side = sign => steps.map(t => { const [x, y] = at(t); return [x + sign * half(t), y]; });
  return `<path d="${polyline(side(-1))} ${polyline(side(1).reverse()).replace(/^M/, 'L')} Z" fill="#f1e7c8" opacity="0.8"/>`;
}

// the low sun glinting on the rail ahead of the train
const glints = from => [[8, 9], [26, 14], [52, 6], [70, 12], [96, 8], [118, 13], [142, 7]]
  .map(([dx, w]) => `M${num(from + dx)} ${RAIL_Y + 0.4} h${w}`).join(' ');

// The train stands, its fire up: smoke rising from the chimney, puff after puff (soft at its edge), each one swelling
// and thinning as it climbs and drifts back on a light breeze. Every puff takes the same path, a little differently (its own drift,
// rise and size), and starts at its own moment, so the column is always full.
const SMOKE_PUFFS = 22, SMOKE_SECONDS = 10;
function smoke([x, y]) {
  const rng = makeRng('smoke');
  return Array.from({ length: SMOKE_PUFFS }, (_, k) => {
    const dx = -(36 + rng() * 44), dy = -(104 + rng() * 40), size = 2.8 + rng() * 1.4;
    const delay = -(k * SMOKE_SECONDS / SMOKE_PUFFS + rng() * 0.3);
    const [cx, cy] = [num(x + (rng() - 0.5) * 2), num(y - 2)];
    // (a puff: its shaded side, away from the sun, under its lit one)
    return `<g class="hero-smoke" style="--dx:${num(dx)}px;--dy:${num(dy)}px;--s:${num(size)};animation-delay:${delay.toFixed(2)}s">`
      + `<circle cx="${num(cx - 0.9)}" cy="${num(cy + 1)}" r="5" fill="url(#hero-puff-shade)"/><circle cx="${num(cx + 0.5)}" cy="${num(cy - 0.6)}" r="4.5" fill="url(#hero-puff-light)"/></g>`;
  }).join('');
}
const SMOKE_STYLE = `.hero-smoke{transform-box:fill-box;transform-origin:center;opacity:0;animation:hero-smoke ${SMOKE_SECONDS}s linear infinite}`
  + '@keyframes hero-smoke{0%{transform:translate(0,0) scale(.45);opacity:0}5%{opacity:.95}'
  + '45%{transform:translate(calc(var(--dx)*.32),calc(var(--dy)*.48)) scale(calc(var(--s)*.6));opacity:.85}'
  + '100%{transform:translate(var(--dx),var(--dy)) scale(var(--s));opacity:0}}';

// the line itself: ballast on top of the embankment, the sleepers' ends, the rail
function track() {
  const rng = makeRng('ballast');
  let stones = '';
  for (let k = 0; k < 220; k++) stones += `<circle cx="${num(rng() * W)}" cy="${num(RAIL_Y + 2 + rng() * 6)}" r="${num(0.5 + rng() * 0.7)}" fill="${rng() < 0.5 ? '#7d7266' : '#b3a898'}"/>`;
  let sleepers = '';
  for (let x = 2; x < W; x += 8.5) sleepers += `<rect x="${x}" y="${RAIL_Y + 1.6}" width="4.6" height="2.2" fill="#5a4636"/>`;
  return `<path d="M0 ${RAIL_Y - 1} H${W} V${RAIL_Y + 9} H0 Z" fill="#9b9082"/>${stones}${sleepers}`;
}
// the near rail, in front of the train's wheels: its head (lit along the top, in fine ink lines like the train), and
// the shadow of the head on its web below
const nearRail = () => `<rect x="0" y="${fine(RAIL_Y + RAIL_HEAD)}" width="${W}" height="1.2" fill="#3a3430" opacity="0.6"/>`
  + `<rect x="0" y="${RAIL_Y}" width="${W}" height="${RAIL_HEAD}" fill="#8b8f93"/><path d="M0 ${fine(RAIL_Y + 0.35)} H${W}" stroke="#d4d2cc" stroke-width="0.4"/>`
  + `<path d="M0 ${RAIL_Y} H${W} M0 ${fine(RAIL_Y + RAIL_HEAD)} H${W}" fill="none" stroke="${LINE}" stroke-width="0.3"/>`;

// Flowers on the near bank, close enough to tell apart: daisies and poppies on their stems.
function wildflowers() {
  const rng = makeRng('flowers');
  const spots = [[14, 30], [60, 110], [128, 160], [176, 262], [474, 548]]; // (where the bank shows: not under the magnate)
  return Array.from({ length: 22 }, (_, k) => {
    const [from, to] = spots[k % spots.length], x = W - (from + rng() * (to - from)), y = RAIL_Y + 16 + rng() * (H - RAIL_Y - 19), tall = 4.6 + rng() * 2.6, lean = (rng() - 0.5) * 2.4;
    const stem = `<path d="M${num(x)} ${num(y)} q${num(lean * 0.2)} ${num(-tall * 0.6)} ${num(lean)} ${num(-tall)}" fill="none" stroke="#4a6e2c" stroke-width="0.6" stroke-linecap="round"/>`;
    const [cx, cy] = [x + lean, y - tall];
    const bloom = k % 3 === 1
      ? [45, 135, 225, 315].map(turn => `<circle cx="${num(cx + Math.cos(turn * Math.PI / 180) * 1.05)}" cy="${num(cy + Math.sin(turn * Math.PI / 180) * 1.05)}" r="1.2" fill="#9a3526"/>`).join('')
        + `<circle cx="${num(cx)}" cy="${num(cy)}" r="0.6" fill="#f0d890"/>` // a poppy
      : [0, 72, 144, 216, 288].map(turn => `<circle cx="${num(cx + Math.cos(turn * Math.PI / 180) * 1.25)}" cy="${num(cy + Math.sin(turn * Math.PI / 180) * 1.25)}" r="0.85" fill="#fffaf0"/>`).join('')
        + `<circle cx="${num(cx)}" cy="${num(cy)}" r="0.75" fill="#d9a83a"/>`; // a daisy
    return stem + bloom;
  }).join('');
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
    .map(([x, w, h], i) => house(x, rightHill(x + w / 2) + 1.5, w, h, rng, { smoking: i === 1 || i === 3 })).join('');
  const hillTrees = [[14, 3], [126, 2.8], [142, 3.2], [372, 2.8], [548, 2.8]]
    .map(([x, size]) => tree(x, (x < 300 ? leftHill(x) : rightHill(x)) + 15, size, rng)).join('');
  // a wood on the crest behind the coach, against the sky (the back row first)
  const wood = [[62, 3], [72, 3], [82, 3], [91, 3], [57, 7], [67, 6.5], [77, 7], [87, 6.5], [96, 7.5]].map(([x, down], i) => tree(x, leftHill(x) + down, 3.6 + (i % 3) * 0.5, rng)).join('');
  const meadowTrees = [[458, 2.3, 6], [544, 2.5, 8]].map(([x, size, down]) => tree(x, valley(x) + down, size, rng)).join(''); // (far across the meadow)
  const poplars = [548, 553].map((x, i) => poplar(x, rightHill(x) + 3, 3.4 - i * 0.5)).join(''); // (by the town; none behind the engine's chimney: they would be its horns)
  // two flocks of birds, gliding a little to and fro; each bird beats its wings at its own pace and in its own time.
  // A beat, as birds fly: from wings raised high in a V, the downstroke (quick, the wings stretched out) sweeps them
  // down below the body, which lifts a little; the upstroke (slower) brings them up again bent at the wrist, the tips
  // trailing, in the familiar "m". (The shape itself changes, so the line keeps its weight.)
  // A pose, at a moment in the beat (0 to 1): where the wrists and the tips are below the body (up is less), and how
  // far the body is lifted, in wing lengths. The stroke runs down over the first two fifths of the beat and up over
  // the rest, never quite stopping (half steady, half eased), the wing straight on the way down and bent at the wrist,
  // the tips trailing, on the way up.
  const pose = moment => {
    const down = moment < 0.4, part = down ? moment / 0.4 : (moment - 0.4) / 0.6;
    const swept = (part + (1 - Math.cos(Math.PI * part)) / 2) / 2, stroke = down ? swept : 1 - swept; // (0: wings up, 1: wings down)
    const tip = -1.25 + 2 * stroke, bend = down ? 0 : 0.7 * Math.sin(Math.PI * part);
    return [tip / 2 - bend, tip, down ? -0.15 * Math.sin(Math.PI * part) : 0];
  };
  const POSES = Array.from({ length: 25 }, (_, k) => pose(k / 24 % 1)); // (the last as the first: round again)
  const wings = (x, y, wing, [wrist, tip, lift]) => {
    const body = y + lift * wing, side = dx => `Q${fine(x + 2 * wing + dx * wing)} ${fine(body + wrist * wing)} ${fine(x + 2 * wing + dx * 2 * wing)} ${fine(body + tip * wing)}`;
    return `M${fine(x)} ${fine(body + tip * wing)} Q${fine(x + wing)} ${fine(body + wrist * wing)} ${fine(x + 2 * wing)} ${fine(body)} ${side(1)}`;
  };
  // (each bird tilted its own way, as birds bank and turn: `tilt` degrees about its body; and slowly banking either side
  // of it, in a smooth swing with a little unevenness in it, each at its own pace)
  const banking = (tilt, cx, cy, k) => Array.from({ length: 25 }, (_, step) => {
    const turn = 2 * Math.PI * step / 24;
    return `${fine(tilt + 5 * Math.sin(turn) + 2 * Math.sin(2 * turn + k))} ${fine(cx)} ${cy}`;
  }).join(';');
  const flock = (members, drift, first) => `<g class="hero-flock" style="animation-delay:${drift}s">` + members.map(([x, y, wing, tilt], k) => {
    const pace = fine(2.4 + ((first + k) % 4) * 0.27), start = fine(-(first + k) * 0.87); // (slowly: a beat every few seconds)
    const bank = `<animateTransform attributeName="transform" type="rotate" values="${banking(tilt, x + 2 * wing, y, first + k)}" dur="${fine(7.3 + ((first + k) * 0.83) % 3.7)}s" begin="${fine(-(first + k) * 1.9)}s" repeatCount="indefinite"/>`;
    return `<g transform="rotate(${tilt} ${fine(x + 2 * wing)} ${y})">${bank}<path data-bird="" d="${wings(x, y, wing, pose(0.7))}"><animate attributeName="d" values="${POSES.map(at => wings(x, y, wing, at)).join(';')}" dur="${pace}s" begin="${start}s" repeatCount="indefinite"/></path></g>`;
  }).join('') + '</g>';
  const birds = flock([[144, 39, 3, -11], [160, 31, 3, 6], [175, 42, 3, -3]], 0, 0) + flock([[508, 41, 2.2, 9], [521, 33, 2.2, -7], [534, 43, 2, 13]], -3, 3);
  const tufts = Array.from({ length: 34 }, () => { const x = rng() * W, y = RAIL_Y + 14 + rng() * (H - RAIL_Y - 16); return `M${num(x)} ${num(y)} q-0.4 -1.6 -1.4 -2.6 M${num(x)} ${num(y)} q0.2 -1.8 0.9 -3`; }).join(' ');
  const flowers = Array.from({ length: 26 }, () => `<circle cx="${num(rng() * W)}" cy="${num(RAIL_Y + 13 + rng() * (H - RAIL_Y - 15))}" r="1.1" fill="${['#f4ecd2', '#e8c44e', '#c8553d'][Math.floor(rng() * 3)]}"/>`).join('');
  const clouds = [[92, 46, 1], [300, 30, 0.75]].map(([x, y, s]) => {
    const billows = [[-18, -2, 8], [-6, -8, 11], [9, -11, 12], [24, -6, 9], [35, -1, 6]];
    return `<ellipse cx="${num(x + 8 * s)}" cy="${num(y + 2 * s)}" rx="${num(34 * s)}" ry="${num(6 * s)}" fill="#e7dfcf" opacity="0.8"/>`
      + billows.map(([dx, dy, r]) => `<circle cx="${num(x + dx * s)}" cy="${num(y + dy * s)}" r="${num(r * s)}" fill="#fffaf0"/>`).join('')
      + `<ellipse cx="${num(x + 8 * s)}" cy="${num(y - 1 * s)}" rx="${num(32 * s)}" ry="${num(5 * s)}" fill="#fffaf0"/>`;
  }).join('');

  return sepia(`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Opening day on the line: a railroad magnate in a top hat laughs at us, a carnation in his buttonhole, one hand on his lapel and the other holding up two fat bundles of bank notes, in front of his steam train, flags on its engine and smoke rising from its chimney; townspeople cheer at the fence with their dog, in a valley in the morning with a town on one hill and a windmill on the other" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="hero-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc2d6"/><stop offset="0.55" stop-color="#d6e4de"/><stop offset="1" stop-color="#f6e7c2"/></linearGradient>
      <radialGradient id="hero-sun" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff8dc"/><stop offset="0.25" stop-color="#fdf0c8" stop-opacity="0.9"/><stop offset="1" stop-color="#f6e7c2" stop-opacity="0"/></radialGradient>
      <linearGradient id="hero-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8cdc0"/><stop offset="1" stop-color="#cdd9c6"/></linearGradient>
      <linearGradient id="hero-near" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fb894"/><stop offset="1" stop-color="#b3c59f"/></linearGradient>
      <linearGradient id="hero-meadow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a7ba68"/><stop offset="1" stop-color="#86a550"/></linearGradient>
      <linearGradient id="hero-bank" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7f9f4c"/><stop offset="1" stop-color="#557a33"/></linearGradient>
      <radialGradient id="hero-vignette" cx="0.5" cy="0.45" r="0.75"><stop offset="0.6" stop-color="#2b2116" stop-opacity="0"/><stop offset="1" stop-color="#2b2116" stop-opacity="0.2"/></radialGradient>
      <pattern id="hero-hatch" width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0 V4.5" stroke="${INK}" stroke-width="0.6" opacity="0.32"/></pattern>
      <pattern id="hero-hatch-fine" width="3.6" height="3.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-25)"><path d="M0 0 V3.6" stroke="${INK}" stroke-width="0.5" opacity="0.22"/></pattern>
      <pattern id="hero-grain" width="97" height="61" patternUnits="userSpaceOnUse">${grain()}</pattern>
      ${[['shade', '#a89d8a'], ['light', '#fdf9ee']].map(([name, colour]) => `<radialGradient id="hero-puff-${name}"><stop offset="0" stop-color="${colour}"/><stop offset="0.62" stop-color="${colour}" stop-opacity="0.92"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient>`).join('')}
      <radialGradient id="hero-lamp"><stop offset="0" stop-color="#fffbe6"/><stop offset="0.3" stop-color="#fff3c4" stop-opacity="0.8"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></radialGradient>
      <linearGradient id="hero-beam"><stop offset="0" stop-color="#fff6d6" stop-opacity="0.55"/><stop offset="1" stop-color="#fff6d6" stop-opacity="0"/></linearGradient>
      <style>${SMOKE_STYLE}.hero-flag{transform-box:fill-box;transform-origin:100% 10%;animation:hero-flag 1.7s ease-in-out infinite alternate}@keyframes hero-flag{from{transform:skewY(-5deg)}to{transform:skewY(6deg)}}.hero-sails{transform-box:fill-box;transform-origin:center;animation:hero-sails 36s linear infinite}@keyframes hero-sails{to{transform:rotate(360deg)}}.hero-wave{transform-box:fill-box;transform-origin:0% 100%;animation:hero-wave 0.9s ease-in-out infinite alternate}@keyframes hero-wave{from{transform:rotate(-9deg)}to{transform:rotate(10deg)}}.hero-show{transform-box:fill-box;transform-origin:50% 50%;animation:hero-show 1.1s ease-in-out infinite alternate}@keyframes hero-show{from{transform:rotate(-3deg)}to{transform:rotate(4deg)}}.hero-tache{transform-box:fill-box;transform-origin:100% 25%;animation:hero-tache 0.42s ease-in-out infinite alternate}@keyframes hero-tache{0%{transform:rotate(1deg)}60%{transform:rotate(-5deg)}100%{transform:rotate(-2deg) scaleX(1.04)}}.hero-flock{animation:hero-flock 7s ease-in-out infinite alternate}@keyframes hero-flock{from{transform:translate(0,0)}to{transform:translate(4px,-1.5px)}}.hero-tail{transform-box:fill-box;transform-origin:100% 100%;animation:hero-tail 0.35s ease-in-out infinite alternate}@keyframes hero-tail{from{transform:rotate(-14deg)}to{transform:rotate(16deg)}}.hero-wisp{transform-box:fill-box;transform-origin:center;opacity:0;animation:2.6s ease-out infinite}.hero-wisp.f{animation-name:hero-wisp-f}.hero-wisp.b{animation-name:hero-wisp-b}@keyframes hero-wisp-f{0%{transform:translate(0,0) scale(.4);opacity:0}12%{opacity:.85}100%{transform:translate(17px,7px) scale(2.8);opacity:0}}@keyframes hero-wisp-b{0%{transform:translate(0,0) scale(.4);opacity:0}12%{opacity:.8}100%{transform:translate(-14px,7px) scale(2.5);opacity:0}}</style>
      <clipPath id="hero-frame"><rect width="${W}" height="${H}" rx="8"/></clipPath>
    </defs>
    <g clip-path="url(#hero-frame)"><g transform="matrix(-1 0 0 1 ${W} 0)">
      <rect width="${W}" height="${H}" fill="url(#hero-sky)"/>
      <circle cx="${SUN_X}" cy="62" r="100" fill="url(#hero-sun)"/>
      ${clouds}
      <g fill="none" stroke="${INK}" stroke-width="0.9" opacity="0.55">${birds}</g>
      <path d="${land(farRidge, 0, W)}" fill="url(#hero-far)"/>
      <path d="${land(nearRidge, 0, W)}" fill="url(#hero-near)"/><path d="${land(nearRidge, 0, W)}" fill="url(#hero-hatch-fine)"/>
      <path d="${land(leftHill, 0, 300)}" fill="${GRASS[1]}"/>${fields(leftHill, 0, 300, rng)}
      <path d="${land(leftHill, 0, 300)}" fill="url(#hero-hatch)" opacity="0.55"/>
 ${wood}${windmill(34, leftHill(34) + 2.5)}
      <path d="${land(rightHill, 300, W)}" fill="${GRASS[1]}"/>${fields(rightHill, 300, W, rng)}
      <path d="${land(rightHill, 300, W)}" fill="url(#hero-hatch)" opacity="0.55"/>
      ${poplars}${church(489, rightHill(503) + 1.5)}${town}${hillTrees}
      <path d="${land(valley, 0, W)}" fill="url(#hero-meadow)"/>
      ${path()}${meadowTrees}
      <rect y="${100 + DY}" width="${W}" height="${RAIL_Y - 100 - DY}" fill="url(#hero-grain)"/>
      <path d="M0 ${RAIL_Y - 12} Q${W / 2} ${RAIL_Y - 16} ${W} ${RAIL_Y - 12} V${RAIL_Y} H0 Z" fill="#8fab56"/>
      ${onlooker('woman', 13.5, FENCE_FOOT - 2)}${onlooker('man', 30.5, FENCE_FOOT - 2)}
      ${fence()}${onlooker('boy', 45.5, FENCE_TOP + 2.5)}
      ${signal(478, RAIL_Y - 8)}
      ${onlooker('girl', 58.5, RAIL_Y - 5)}${onlooker('dog', 68.5, RAIL_Y - 4.5)}
      ${track()}
      ${smoke(rail.chimney)}${hazed(rail.svg)}${nearRail()}<path d="${glints(455)}" stroke="#fffdf0" stroke-width="0.9" stroke-linecap="round" opacity="0.9"/>
      <path d="M0 ${RAIL_Y + 9} H${W} V${H} H0 Z" fill="url(#hero-bank)"/>
      <rect y="${RAIL_Y + 9}" width="${W}" height="${H - RAIL_Y - 9}" fill="url(#hero-grain)"/>
      <rect y="${RAIL_Y + 9}" width="${W}" height="${H - RAIL_Y - 9}" fill="url(#hero-hatch)"/>
      <path d="${tufts}" stroke="#4a6e2c" stroke-width="0.7" stroke-linecap="round" opacity="0.45"/>${flowers}${wildflowers()}
    </g>
    <g transform="translate(352 ${H + 44}) scale(1.28)">${magnate()}</g>
    <rect width="${W}" height="${H}" fill="url(#hero-vignette)"/></g>
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="8" fill="none" stroke="${INK}" stroke-width="1.5"/>
  </svg>`);
}
