// The title screen's picture: an early steam train crossing a stone viaduct at sunrise, drawn as an
// engraving in the paper's inks. Plain SVG; no images to load.
const INK = '#2b2116', SEPIA = '#7a5a2a', WASH = '#c9a96a', PAPER = '#efe3c4';

// a row of arches for the viaduct: piers from x0 to x1, deck at y
function viaduct(x0, x1, y, bottom, span) {
  let arches = '', hatch = '';
  for (let x = x0; x < x1; x += span) {
    const pier = 9, left = x + pier, right = Math.min(x + span, x1);
    if (right - left > 12) arches += `M${left} ${bottom} V${y + 30} A${(right - left) / 2} ${(right - left) / 2} 0 0 1 ${right} ${y + 30} V${bottom} Z `;
    for (let k = 0; k < 4; k++) hatch += `M${x + 2 + k * 2} ${y + 6} V${bottom} `;
  }
  return `<path d="M${x0 - 6} ${y} H${x1 + 6} V${y + 6} H${x0 - 6} Z" fill="${INK}"/>
    <path d="M${x0} ${y + 6} H${x1} V${bottom} H${x0} Z ${arches}" fill="${SEPIA}" fill-rule="evenodd" opacity="0.92"/>
    <path d="${hatch}" stroke="${INK}" stroke-width="0.6" opacity="0.5"/>
    <path d="M${x0} ${y + 16} H${x1}" stroke="${INK}" stroke-width="0.7" opacity="0.6"/>`;
}

// a spoked wheel
const wheel = (cx, cy, radius) => {
  let spokes = '';
  for (let a = 0; a < 8; a++) { const angle = (a * Math.PI) / 4; spokes += `M${cx} ${cy} L${(cx + Math.cos(angle) * radius).toFixed(1)} ${(cy + Math.sin(angle) * radius).toFixed(1)} `; }
  return `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/><path d="${spokes}" stroke="${INK}" stroke-width="0.8"/><circle cx="${cx}" cy="${cy}" r="1.6" fill="${INK}"/>`;
};

// the train, standing on its rails at y (rail level), engine's front at x
function train(x, y) {
  const carriage = (cx, label) => `<g>
      <path d="M${cx} ${y - 30} h46 v20 h-46 Z" fill="${WASH}" stroke="${INK}" stroke-width="1.2"/>
      <path d="M${cx - 2} ${y - 30} q25 -9 50 0" fill="${SEPIA}" stroke="${INK}" stroke-width="1.2"/>
      ${[0, 1, 2].map(k => `<rect x="${cx + 5 + k * 14}" y="${y - 26}" width="9" height="8" fill="${PAPER}" stroke="${INK}" stroke-width="0.8"/>`).join('')}
      <path d="M${cx + 3} ${y - 14} h40" stroke="${INK}" stroke-width="0.6"/>${label}
      ${wheel(cx + 10, y - 6, 6)}${wheel(cx + 36, y - 6, 6)}</g>`;
  return `<g>
    <!-- engine: chimney, boiler, dome, the big driving wheel, the footplate -->
    <path d="M${x + 6} ${y - 50} h10 l-2 6 v18 h-6 v-18 Z" fill="${INK}"/>
    <rect x="${x + 2}" y="${y - 30}" width="44" height="16" rx="7" fill="${SEPIA}" stroke="${INK}" stroke-width="1.4"/>
    <path d="M${x + 6} ${y - 25} h36 M${x + 6} ${y - 19} h36" stroke="${INK}" stroke-width="0.5" opacity="0.6"/>
    <path d="M${x + 26} ${y - 30} q4 -9 8 0" fill="${WASH}" stroke="${INK}" stroke-width="1.2"/>
    <path d="M${x + 44} ${y - 40} h16 v28 h-16 Z" fill="${WASH}" stroke="${INK}" stroke-width="1.4"/>
    <path d="M${x + 42} ${y - 42} h20" stroke="${INK}" stroke-width="2.5"/>
    <rect x="${x + 48}" y="${y - 36}" width="8" height="8" fill="${PAPER}" stroke="${INK}" stroke-width="0.8"/>
    <path d="M${x - 4} ${y - 12} h66 M${x - 6} ${y - 4} l6 -8" stroke="${INK}" stroke-width="2"/>
    ${wheel(x + 12, y - 7, 7)}${wheel(x + 36, y - 11, 11)}
    <path d="M${x + 12} ${y - 7} L${x + 36} ${y - 11}" stroke="${INK}" stroke-width="1.6"/>
    <!-- tender -->
    <path d="M${x + 66} ${y - 28} h30 v16 h-30 Z" fill="${SEPIA}" stroke="${INK}" stroke-width="1.2"/>
    <path d="M${x + 68} ${y - 28} l4 -5 h20 l4 5" fill="${INK}"/>
    ${wheel(x + 74, y - 6, 6)}${wheel(x + 89, y - 6, 6)}
    ${carriage(x + 101, '')}${carriage(x + 151, '')}
    <path d="M${x + 62} ${y - 9} h4 M${x + 96} ${y - 9} h5 M${x + 147} ${y - 9} h4" stroke="${INK}" stroke-width="1.5"/>
  </g>`;
}

// smoke from the chimney, trailing back over the train (it runs to the left) as one billowing cloud:
// every puff outlined, then all of them filled over the outlines, so only the cloud's edge shows
function smoke(x, y) {
  const puffs = [[0, 0, 6], [8, -9, 9], [22, -16, 12], [42, -21, 14], [66, -24, 16], [94, -24, 17], [124, -21, 17], [154, -16, 16], [182, -10, 14], [206, -5, 11]];
  const circles = (extra, attrs) => puffs.map(([dx, dy, radius]) => `<circle cx="${x + dx}" cy="${y + dy}" r="${radius + extra}" ${attrs}/>`).join('');
  return `<g opacity="0.95">${circles(1.1, `fill="${INK}"`)}${circles(0, `fill="${PAPER}"`)}
    ${puffs.slice(2).map(([dx, dy, radius]) => `<path d="M${x + dx - radius * 0.5} ${y + dy + radius * 0.45} q${radius * 0.5} ${radius * 0.3} ${radius} 0" stroke="${SEPIA}" stroke-width="0.8" fill="none"/>`).join('')}</g>`;
}

export function introArt() {
  const W = 560, H = 210, deck = 132, rail = deck;
  // sun rays behind the hills
  let rays = '';
  for (let k = 0; k < 24; k++) {
    const angle = Math.PI + (k + 0.5) * (Math.PI / 24);
    const len = k % 2 ? 120 : 170;
    rays += `M${430 + Math.cos(angle) * 36} ${118 + Math.sin(angle) * 36} L${(430 + Math.cos(angle) * len).toFixed(0)} ${(118 + Math.sin(angle) * len).toFixed(0)} `;
  }
  // river ripples under the viaduct
  let ripples = '';
  for (let k = 0; k < 12; k++) { const y = 186 + (k % 4) * 6, x = 20 + ((k * 47) % 500); ripples += `M${x} ${y} q10 -3 20 0 t20 0 `; }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="An early steam train crossing a stone viaduct at sunrise" preserveAspectRatio="xMidYMid slice">
    <defs>
      <pattern id="ia-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0 V5" stroke="${INK}" stroke-width="0.7" opacity="0.45"/></pattern>
      <pattern id="ia-hatch2" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-25)"><path d="M0 0 V4" stroke="${INK}" stroke-width="0.6" opacity="0.35"/></pattern>
      <clipPath id="ia-frame"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath>
    </defs>
    <g clip-path="url(#ia-frame)">
      <rect width="${W}" height="${H}" fill="${PAPER}"/>
      <path d="${rays}" stroke="${WASH}" stroke-width="1.2" opacity="0.8"/>
      <circle cx="430" cy="118" r="30" fill="${WASH}" stroke="${SEPIA}" stroke-width="1.2"/>
      <!-- far hills, then nearer ones -->
      <path d="M0 112 C60 92 110 96 160 106 S260 82 330 98 S450 92 560 104 V${H} H0 Z" fill="${WASH}" opacity="0.7"/>
      <path d="M0 112 C60 92 110 96 160 106 S260 82 330 98 S450 92 560 104 V${H} H0 Z" fill="url(#ia-hatch2)"/>
      <path d="M0 140 C40 122 90 120 140 132 S230 118 290 128 S420 126 480 120 S540 124 560 128 V${H} H0 Z" fill="${SEPIA}" opacity="0.55"/>
      <path d="M0 140 C40 122 90 120 140 132 S230 118 290 128 S420 126 480 120 S540 124 560 128 V${H} H0 Z" fill="url(#ia-hatch)"/>
      <!-- a church spire and a few trees on the far bank -->
      <path d="M470 121 l4 -18 l4 18 Z M466 121 h16 v6 h-16 Z" fill="${INK}" opacity="0.75"/>
      ${[40, 58, 506, 524, 540].map(x => `<path d="M${x} 134 q-7 -2 0 -16 q7 14 0 16 Z M${x} 134 v4" fill="${INK}" stroke="${INK}" stroke-width="1" opacity="0.7"/>`).join('')}
      <!-- the river -->
      <path d="M0 176 H${W} V${H} H0 Z" fill="${WASH}" opacity="0.55"/>
      <path d="${ripples}" stroke="${INK}" stroke-width="0.7" fill="none" opacity="0.55"/>
      <!-- banks -->
      <path d="M0 ${deck} H60 L90 ${H} H0 Z" fill="${SEPIA}"/><path d="M0 ${deck} H60 L90 ${H} H0 Z" fill="url(#ia-hatch)"/>
      <path d="M${W} ${deck} H500 L470 ${H} H${W} Z" fill="${SEPIA}"/><path d="M${W} ${deck} H500 L470 ${H} H${W} Z" fill="url(#ia-hatch)"/>
      ${viaduct(60, 500, deck, 190, 48)}
      <path d="M0 ${rail - 1} H${W}" stroke="${INK}" stroke-width="1.6"/>
      ${smoke(222, 74)}
      ${train(210, rail)}
      <!-- a double rule, as round an engraving -->
      <rect x="1.5" y="1.5" width="${W - 3}" height="${H - 3}" fill="none" stroke="${INK}" stroke-width="3"/>
      <rect x="6" y="6" width="${W - 12}" height="${H - 12}" fill="none" stroke="${INK}" stroke-width="0.8"/>
    </g>
  </svg>`;
}
