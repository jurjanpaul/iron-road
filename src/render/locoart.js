// Stylised side views of the period locomotives, for the train dialog.
// Each engine is drawn from a few facts about the real thing: its wheel arrangement and wheel
// sizes, chimney, domes, firebox, cab (if any), cowcatcher, tender and livery.

const RAIL = 70; // top of the rail
const f = n => (Math.round(n * 10) / 10).toString();

// radii in px (≈ 4.5 px per foot of diameter / 2)
export const LOCO_LOOKS = {
  // B&O's vertical-boilered "grasshopper" engines (1832): walking beams, no cab
  grasshopper: { special: 'grasshopper', drvR: 7, colors: { boiler: '#5b4a3a', band: '#c9a24a', wheel: '#7a3a2a', frame: '#3a2a22', tender: '#6b4a2a' }, tender: { axles: 2, load: 'coal', w: 30 } },
  // Norris 4-2-0 (1837): bogie, one driver ahead of a tall domed "haystack" firebox, diamond stack
  norris: { leadR: 6.5, bogie: true, drvR: 10, firebox: 'haystack', stack: 'diamond', domes: [], cab: 'none', board: true, pilot: true, lamp: true, colors: { boiler: '#5b6f78', band: '#c9a24a', wheel: '#a33a2a', frame: '#2a2622', cab: '#7a3a2a', tender: '#7a3a2a' }, tender: { axles: 2, load: 'wood', w: 36 } },
  // the classic American 4-4-0 (1850s): balloon stack, headlamp, bell, two domes, wooden cab
  american: { leadR: 6.5, bogie: true, drvR: 11.5, firebox: 'round', stack: 'balloon', domes: [0.35, 0.7], bell: 0.52, cab: 'wood', pilot: true, lamp: true, cyl: true, colors: { boiler: '#4f6a76', band: '#d4ad52', wheel: '#a33a2a', frame: '#2a2622', cab: '#8a3a26', tender: '#2f5a3e' }, tender: { axles: 4, load: 'wood', w: 46 } },
  // Mogul 2-6-0 (1860s): pony truck, three smaller coupled drivers
  mogul: { leadR: 6.5, drvR: 10, firebox: 'round', stack: 'balloon', domes: [0.3, 0.68], bell: 0.5, cab: 'wood', pilot: true, lamp: true, cyl: true, colors: { boiler: '#3f5a66', band: '#d4ad52', wheel: '#8a2f24', frame: '#2a2622', cab: '#6b2f22', tender: '#3a3a3a' }, tender: { axles: 4, load: 'wood', w: 46 } },
  // Ten-Wheeler 4-6-0: bogie and three drivers, diamond stack, coal by now
  tenwheeler: { leadR: 6.5, bogie: true, drvR: 10.5, firebox: 'round', stack: 'diamond', domes: [0.3, 0.66], bell: 0.48, cab: 'wood', pilot: true, lamp: true, cyl: true, colors: { boiler: '#3a4c56', band: '#c9a24a', wheel: '#6e2a20', frame: '#222', cab: '#5a2a20', tender: '#2a2a2a' }, tender: { axles: 4, load: 'coal', w: 46 } },
  // Consolidation 2-8-0 (1866): eight small drivers, straight stack, a heavy coal burner in black
  consolidation: { leadR: 6, drvR: 8.5, firebox: 'round', stack: 'straight', domes: [0.3, 0.62], bell: 0.46, cab: 'wood', pilot: true, lamp: true, cyl: true, colors: { boiler: '#2b2d2f', band: '#9a8a6a', wheel: '#2b2d2f', frame: '#1d1d1d', cab: '#2b2d2f', tender: '#2b2d2f' }, tender: { axles: 4, load: 'coal', w: 44 } },

  // Locomotion No. 1 0-4-0 (1825): a long boiler lagged in wooden staves, two vertical cylinders half sunk in it, with
  // crossheads above them driving down to the wheels; the first coupling rods; a tall chimney; a water-barrel tender
  locomotion: { special: 'locomotion', drvR: 9, stack: 'tall', domes: [], cab: 'none', beams: true, colors: { boiler: '#7a5634', band: '#3a2a1e', wheel: '#2a2622', frame: '#5a3e24', tender: '#6b4a2a' }, tender: { axles: 2, load: 'barrel', w: 34 } },
  // Stephenson's Planet 2-2-0 (1830): driving wheels at the back, tall chimney, open footplate
  planet: { leadR: 7, drvR: 11, firebox: 'haystack', stack: 'tall', domes: [], cab: 'none', colors: { boiler: '#3f5f3a', band: '#c9a24a', wheel: '#3f5f3a', frame: '#2a2a2a', tender: '#3f5f3a' }, tender: { axles: 2, load: 'coal', w: 32 } },
  // Patentee 2-2-2 (1834): a single driver in the middle, haystack firebox
  patentee: { leadR: 7, drvR: 12.5, trailR: 7, firebox: 'haystack', stack: 'tall', domes: [], cab: 'none', colors: { boiler: '#2f5a3e', band: '#c9a24a', wheel: '#2f5a3e', frame: '#2a2a2a', tender: '#2f5a3e' }, tender: { axles: 2, load: 'coal', w: 34 } },
  // GWR Iron Duke 4-2-2 (1847): broad-gauge 8-foot single, raised firebox, no cab at all
  ironduke: { leadR: 6.5, drvR: 18, trailR: 6.5, firebox: 'gothic', stack: 'copper', domes: [0.5], cab: 'none', splasher: 'plain', colors: { boiler: '#2e5a34', band: '#d8b04a', wheel: '#2e5a34', frame: '#5a3a26', tender: '#2e5a34' }, tender: { axles: 3, load: 'coal', w: 42 } },
  // Ramsbottom's DX Goods 0-6-0 (1858): six coupled wheels, domeless, a spectacle plate, LNWR black
  dxgoods: { drvR: 11.5, firebox: 'round', stack: 'tall', domes: [], valves: true, cab: 'none', board: true, colors: { boiler: '#1f2022', band: '#9a3a2a', wheel: '#1f2022', frame: '#1a1a1a', tender: '#1f2022' }, tender: { axles: 3, load: 'coal', w: 42 } },
  // Stirling's GNR single 4-2-2 (1870): 8-foot driver under a slotted splasher, domeless, outside cylinders
  stirling: { leadR: 6, bogie: true, drvR: 18, trailR: 6.5, firebox: 'round', stack: 'copper', domes: [], valves: true, cab: 'iron', cyl: true, splasher: 'slotted', colors: { boiler: '#4f7a3a', band: '#1a2a18', wheel: '#4f7a3a', frame: '#5a2a1e', cab: '#4f7a3a', tender: '#4f7a3a' }, tender: { axles: 3, load: 'coal', w: 42 } },
  // Stroudley's Gladstone 0-4-2 (1882): big coupled wheels in front, LB&SCR "improved engine green" (ochre)
  gladstone: { drvR: 14.5, trailR: 7.5, firebox: 'round', stack: 'copper', domes: [0.5], cab: 'iron', splasher: 'plain', colors: { boiler: '#c99a3a', band: '#2e4a2a', wheel: '#c99a3a', frame: '#6a2a1e', cab: '#c99a3a', tender: '#c99a3a' }, tender: { axles: 3, load: 'coal', w: 42 } },
  // Europe, from 1900: Prussian S 3, the Nord de Glehn Atlantic, Prussian P 8 and G 8.1, Bavarian S 3/6, the Reichsbahn's 01 (steam)
  s3: { leadR: 6, bogie: true, drvR: 14, firebox: 'round', stack: 'straight', domes: [0.35, 0.7], cab: 'iron', cyl: true, colors: { boiler: '#2f4a3a', band: '#c9a24a', wheel: '#9a2f24', frame: '#1d1d1d', cab: '#2f4a3a', tender: '#2f4a3a' }, tender: { axles: 3, load: 'coal', w: 40 } },
  deglehn: { leadR: 6, bogie: true, drvR: 14, trailR: 7, firebox: 'round', stack: 'straight', domes: [0.55], cab: 'iron', cyl: true, colors: { boiler: '#5a4a2f', band: '#d8b04a', wheel: '#5a4a2f', frame: '#1d1d1d', cab: '#5a4a2f', tender: '#5a4a2f' }, tender: { axles: 4, load: 'coal', w: 44 } },
  p8: { leadR: 6, bogie: true, drvR: 12, firebox: 'round', stack: 'straight', domes: [0.3, 0.6], cab: 'iron', cyl: true, colors: { boiler: '#1f2a24', band: '#9a3a2a', wheel: '#9a2f24', frame: '#1a1a1a', cab: '#1f2a24', tender: '#1f2a24' }, tender: { axles: 3, load: 'coal', w: 42 } },
  s36: { leadR: 6, bogie: true, drvR: 13, trailR: 6.5, firebox: 'round', stack: 'straight', domes: [0.35, 0.62], cab: 'iron', cyl: true, colors: { boiler: '#2e4f3a', band: '#d8b04a', wheel: '#2e4f3a', frame: '#5a2a1e', cab: '#2e4f3a', tender: '#2e4f3a' }, tender: { axles: 3, load: 'coal', w: 34 } },
  g81: { drvR: 9.5, firebox: 'round', stack: 'straight', domes: [0.3, 0.6], cab: 'iron', cyl: true, colors: { boiler: '#1c1d1f', band: '#7a2a20', wheel: '#9a2f24', frame: '#151515', cab: '#1c1d1f', tender: '#1c1d1f' }, tender: { axles: 3, load: 'coal', w: 42 } },
  br01: { leadR: 6, bogie: true, drvR: 13, trailR: 7, firebox: 'round', stack: 'straight', domes: [0.3, 0.55], cab: 'iron', cyl: true, colors: { boiler: '#17181a', band: '#9a2a20', wheel: '#a82a20', frame: '#a82a20', cab: '#17181a', tender: '#17181a' }, tender: { axles: 3, load: 'coal', w: 34 } },
  // ...and the streamliners, electrics and diesels: a body on bogies (see modern())
  br05: { special: 'modern', shape: 'streamliner', bogies: [2, 3, 2], body: '#8a2a24', stripe: '#e8dcc0', roof: '#2a2a2c' },
  crocodile: { special: 'modern', shape: 'crocodile', bogies: [3, 3], body: '#4f6b3a', stripe: '#2f3f24', roof: '#3a3a3a', pantograph: true },
  hamburger: { special: 'modern', shape: 'railcar', bogies: [2, 2, 2], body: '#4a3a6e', stripe: '#e8dcc0', roof: '#3a3a44' },
  cc7100: { special: 'modern', shape: 'box', bogies: [3, 3], body: '#2f5a7a', stripe: '#c9c9c9', roof: '#5a6a72', pantograph: true },
  v200: { special: 'modern', shape: 'round', bogies: [2, 2], body: '#8a2a24', stripe: '#d9d4c4', roof: '#2a2a2c' },
  br103: { special: 'modern', shape: 'round', bogies: [3, 3], body: '#9a2a24', stripe: '#e8dcc0', roof: '#5a5a5e', pantograph: true },
  tgv: { special: 'modern', shape: 'tgv', bogies: [2, 2], body: '#e8873a', stripe: '#e8e4dc', roof: '#8a8e94', pantograph: true },

};

function wheel(cls, cx, r, color, motion) {
  const cy = RAIL - r;
  let s = `<circle class="wheel ${cls}" cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${color}" stroke="#141210" stroke-width="1.6"/>`;
  let inner = '';
  const spokes = r > 12 ? 14 : r > 9 ? 10 : 8;
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2;
    inner += `<line x1="${f(cx)}" y1="${f(cy)}" x2="${f(cx + Math.cos(a) * (r - 1.5))}" y2="${f(cy + Math.sin(a) * (r - 1.5))}" stroke="#141210" stroke-width="0.7" opacity="0.7"/>`;
  }
  inner += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(Math.max(1.6, r * 0.22))}" fill="#c9a24a" stroke="#141210" stroke-width="0.6"/>`;
  if (!motion) return s + inner;
  if (cls === 'drv') inner += `<circle cx="${f(cx)}" cy="${f(cy + motion.crank(r))}" r="1.5" fill="#c0c4c8" stroke="#141210" stroke-width="0.5"/>`; // crank pin
  return s + spin(cx, cy, r, motion, inner);
}

// Motion (the title screen's engine): wheels turning at the same speed along the rail, rods driven by the
// crank pins, and puffs of steam from the chimney (CSS animations).
const SPEED = 80; // along the rail, per second
const turn = (r) => (2 * Math.PI * r) / SPEED; // seconds per turn of a wheel of radius r
const spin = (cx, cy, r, motion, inner) => `<g style="${motion.anim('lw-spin', turn(r), cx, cy)}">${inner}</g>`;
const anim = (name, dur, ox = 0, oy = 0, delay = 0) => `transform-box:view-box;transform-origin:${f(ox)}px ${f(oy)}px;animation:${name} ${dur.toFixed(3)}s linear ${delay.toFixed(3)}s infinite`;
// keyframes from samples of a transform over one turn of the drivers (from the crank pin at the bottom, turning
// forwards: clockwise for an engine facing right)
function keyframes(name, at, n = 36) {
  let s = `@keyframes ${name}{`;
  for (let k = 0; k <= n; k++) { const th = Math.PI / 2 + (k / n) * 2 * Math.PI; s += `${f((k / n) * 100)}%{transform:${at(th)}}`; }
  return s + '}';
}

function tenderWheel(cx, r, motion) {
  const cy = RAIL - r, rim = `<circle class="twheel" cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="#2a2622" stroke="#141210" stroke-width="1.4"/>`, hub = `<circle cx="${f(cx)}" cy="${f(cy)}" r="1.4" fill="#c9a24a"/>`;
  if (!motion) return rim + hub;
  let spokes = ''; // (only when turning, to show it)
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; spokes += `<line x1="${f(cx)}" y1="${f(cy)}" x2="${f(cx + Math.cos(a) * (r - 1))}" y2="${f(cy + Math.sin(a) * (r - 1))}" stroke="#141210" stroke-width="0.6" opacity="0.8"/>`; }
  return rim + spin(cx, cy, r, motion, spokes + hub);
}

function tender(x1, look, motion) {
  const { axles, load, w } = look.tender, c = look.colors;
  const x0 = x1 - w, r = axles === 4 ? 4.5 : 5.5, top = RAIL - (load === 'barrel' ? 22 : 30), bottom = RAIL - 2 * r - 2; // (a barrel rides on a low wagon)
  let s = '';
  const xs = axles === 4 ? [x0 + 6, x0 + 15, x1 - 15, x1 - 6] : axles === 3 ? [x0 + 7, (x0 + x1) / 2, x1 - 7] : [x0 + 8, x1 - 8];
  for (const x of xs) s += tenderWheel(x, r, motion);
  s += `<rect x="${f(x0)}" y="${f(bottom - 1)}" width="${f(w)}" height="3" fill="#1a1816"/>`;
  if (load === 'barrel') { // a water barrel lying lengthwise on a low wagon
    const bt = top - 13, bx0 = x0 + 1.5, bx1 = x1 - 1.5;
    s += `<rect x="${f(bx0)}" y="${f(bt)}" width="${f(bx1 - bx0)}" height="14" rx="6" fill="#8a6038" stroke="#3a2412" stroke-width="1"/>`;
    s += `<rect x="${f(bx0 + 3)}" y="${f(bt + 3)}" width="${f(bx1 - bx0 - 6)}" height="1.6" fill="#fff" opacity="0.12"/>`;
    for (const t of [0.12, 0.38, 0.62, 0.88]) s += `<rect x="${f(bx0 + (bx1 - bx0) * t - 0.9)}" y="${f(bt + 0.5)}" width="1.8" height="13" fill="#2a2622"/>`;
  } else if (load === 'wood') for (let k = 0; k < Math.floor((w - 8) / 5); k++) s += `<rect x="${f(x0 + 4 + k * 5)}" y="${f(top - 6 + (k % 2) * 1.5)}" width="5.5" height="6" rx="2.5" fill="#8a6038" stroke="#4a2e18" stroke-width="0.7"/>`;
  else s += `<path d="M${f(x0 + 4)} ${f(top)} Q${f(x0 + w * 0.3)} ${f(top - 7)} ${f(x0 + w * 0.5)} ${f(top - 3)} Q${f(x0 + w * 0.7)} ${f(top - 8)} ${f(x1 - 4)} ${f(top)} Z" fill="#1c1c1e"/>`;
  s += `<rect x="${f(x0)}" y="${f(top)}" width="${f(w)}" height="${f(bottom - top)}" rx="2" fill="${c.tender}" stroke="#141210" stroke-width="1.2"/>`;
  s += `<rect x="${f(x0 + 2.5)}" y="${f(top + 3)}" width="${f(w - 5)}" height="${f(bottom - top - 6)}" rx="1.5" fill="none" stroke="${c.band}" stroke-width="0.9" opacity="0.8"/>`;
  s += `<rect x="${f(x0 - 1)}" y="${f(top - 1.5)}" width="${f(w + 2)}" height="2.2" fill="#1a1816"/>`;
  return s;
}

function stack(kind, x, base, c) {
  switch (kind) {
    case 'balloon': return `<path d="M${f(x - 3)} ${base} L${f(x - 2.5)} ${base - 10} L${f(x - 8)} ${base - 22} Q${f(x)} ${base - 27} ${f(x + 8)} ${base - 22} L${f(x + 2.5)} ${base - 10} L${f(x + 3)} ${base} Z" fill="#2a2622" stroke="#141210" stroke-width="1"/><rect x="${f(x - 8.5)}" y="${base - 24}" width="17" height="2.5" rx="1" fill="${c.band}"/>`;
    case 'diamond': return `<path d="M${f(x - 2.8)} ${base} L${f(x - 2.8)} ${base - 10} L${f(x - 7)} ${base - 17} L${f(x - 2.5)} ${base - 24} L${f(x + 2.5)} ${base - 24} L${f(x + 7)} ${base - 17} L${f(x + 2.8)} ${base - 10} L${f(x + 2.8)} ${base} Z" fill="#2a2622" stroke="#141210" stroke-width="1"/>`;
    case 'straight': return `<rect x="${f(x - 3.5)}" y="${base - 16}" width="7" height="16" fill="#2a2622" stroke="#141210" stroke-width="1"/><rect x="${f(x - 4.5)}" y="${base - 18}" width="9" height="3" rx="1" fill="#2a2622" stroke="#141210" stroke-width="0.8"/>`;
    case 'copper': return `<rect x="${f(x - 3.2)}" y="${base - 15}" width="6.4" height="15" fill="#1f1f1f" stroke="#141210" stroke-width="1"/><path d="M${f(x - 3.4)} ${base - 15} L${f(x - 5)} ${base - 20} L${f(x + 5)} ${base - 20} L${f(x + 3.4)} ${base - 15} Z" fill="#b8673a" stroke="#6a3418" stroke-width="0.8"/>`;
    default: return `<rect x="${f(x - 2.4)}" y="${base - 26}" width="4.8" height="26" fill="#1f1f1f" stroke="#141210" stroke-width="1"/><path d="M${f(x - 2.6)} ${base - 26} L${f(x - 4.2)} ${base - 29} L${f(x + 4.2)} ${base - 29} L${f(x + 2.6)} ${base - 26} Z" fill="#1f1f1f"/>`; // tall
  }
}

// the frame plates an engine stands on, seen between and behind its wheels (from the running board down to about
// the small wheels' axles)
function framePlate(x0, x1, y0, y1) {
  let s = `<rect class="frame-plate" x="${f(x0)}" y="${f(y0)}" width="${f(x1 - x0)}" height="${f(y1 - y0)}" fill="#24211e" stroke="#141210" stroke-width="0.8"/>`;
  s += `<rect x="${f(x0)}" y="${f(y0)}" width="${f(x1 - x0)}" height="1.2" fill="#4a4540"/>`;
  return s;
}

function grasshopper(look) {
  const c = look.colors, plate = RAIL - 17;
  let s = '';
  s += framePlate(130, 176, plate + 4, RAIL - look.drvR + 1);
  s += wheel('drv', 140, look.drvR, c.wheel) + wheel('drv', 166, look.drvR, c.wheel);
  s += `<rect x="128" y="${plate}" width="50" height="5" fill="${c.frame}" stroke="#141210" stroke-width="1"/>`;
  // the upright boiler with its stack
  s += `<rect class="vboiler" x="145" y="14" width="16" height="${plate - 14}" rx="5" fill="${c.boiler}" stroke="#141210" stroke-width="1.2"/>`;
  for (const y of [22, 34, 46]) s += `<rect x="145" y="${y}" width="16" height="1.6" fill="${c.band}"/>`;
  s += `<rect x="150.5" y="2" width="5" height="13" fill="#1f1f1f" stroke="#141210" stroke-width="0.8"/>`;
  // the "grasshopper legs": vertical cylinders driving walking beams down to the cranks
  for (const [cx, wx] of [[134, 140], [172, 166]]) {
    s += `<rect x="${cx - 3}" y="30" width="6" height="${plate - 30}" fill="#3a3a3a" stroke="#141210" stroke-width="0.8"/>`;
    s += `<line x1="${cx}" y1="26" x2="153" y2="12" stroke="#2a2622" stroke-width="2.2"/><line x1="${cx}" y1="26" x2="${cx}" y2="30" stroke="#2a2622" stroke-width="2"/>`;
    s += `<line x1="${cx}" y1="27" x2="${wx + 3}" y2="${RAIL - look.drvR - 3}" stroke="#4a3a2a" stroke-width="1.8"/>`;
  }
  s += `<line x1="128" y1="${plate - 9}" x2="128" y2="${plate}" stroke="#2a2622" stroke-width="1.2"/><line x1="128" y1="${plate - 9}" x2="140" y2="${plate - 9}" stroke="#2a2622" stroke-width="1.2"/>`;
  return tender(124, look) + s;
}

// Locomotion No. 1: drawn on its own, like the Grasshopper (cylinders on top, no smokebox, no cab)
function locomotion(look) {
  const c = look.colors, r = look.drvR, axle = RAIL - r, plate = RAIL - 2 * r - 2, w0 = 148, w1 = 170;
  const bTop = plate - 18, bx0 = 132, bx1 = 182;
  let s = '';
  s += `<rect x="${bx0 - 2}" y="${f(plate)}" width="${bx1 - bx0 + 6}" height="4" fill="${c.frame}" stroke="#141210" stroke-width="1"/>`; // timber frame
  s += framePlate(bx0, bx1, plate + 3, RAIL - 6);
  s += wheel('drv', w0, r, c.wheel) + wheel('drv', w1, r, c.wheel);
  s += `<line x1="${f(w0 + r * 0.45)}" y1="${f(axle)}" x2="${f(w1 + r * 0.45)}" y2="${f(axle)}" stroke="#c0c4c8" stroke-width="2" stroke-linecap="round"/>`; // the coupling rod, crank pin to crank pin
  // the boiler, lagged in wooden staves held by iron hoops, the fire at its back end
  s += `<rect x="${bx0}" y="${f(bTop)}" width="${bx1 - bx0}" height="18" rx="7" fill="${c.boiler}" stroke="#141210" stroke-width="1"/>`;
  for (let y = bTop + 4; y < plate - 2; y += 4) s += `<line x1="${bx0 + 3}" y1="${f(y)}" x2="${bx1 - 3}" y2="${f(y)}" stroke="#4a3220" stroke-width="0.6" opacity="0.7"/>`;
  for (const x of [bx0 + 8, (bx0 + bx1) / 2, bx1 - 8]) s += `<rect x="${f(x - 0.9)}" y="${f(bTop)}" width="1.8" height="18" fill="${c.band}"/>`;
  s += `<rect x="${bx0 - 1}" y="${f(bTop + 3)}" width="3" height="12" rx="1" fill="#2a2622"/>`; // the fire door end
  s += stack('tall', bx1 - 6, Math.round(bTop + 1), c); // the chimney at the front, tall
  // two upright cylinders half sunk in the boiler, each with a crosshead above and a rod down to its wheel's crank
  for (const x of [w0 + 2, w1 - 2]) {
    s += `<line x1="${x}" y1="${f(bTop - 12)}" x2="${x}" y2="${f(bTop - 5)}" stroke="#c0c4c8" stroke-width="1.6"/>`; // piston rod
    s += `<rect x="${x - 4}" y="${f(bTop - 6)}" width="8" height="10" rx="1" fill="#3a3a3a" stroke="#141210" stroke-width="0.9"/>`;
    s += `<rect x="${x - 7}" y="${f(bTop - 14)}" width="14" height="2.6" rx="1" fill="#2a2622"/>`; // the crosshead
  }
  // from each crosshead's end down to its wheel's crank pin
  for (const [x, w] of [[w0 + 2, w0], [w1 - 2, w1]]) s += `<line x1="${x + 6}" y1="${f(bTop - 12.5)}" x2="${f(w + r * 0.45)}" y2="${f(axle)}" stroke="#c0c4c8" stroke-width="1.8" stroke-linecap="round"/><circle cx="${f(w + r * 0.45)}" cy="${f(axle)}" r="1.4" fill="#c0c4c8" stroke="#141210" stroke-width="0.5"/>`;
  // the open footplate at the back, with a rail for the driver
  s += `<rect x="${bx0 - 10}" y="${f(plate)}" width="9" height="3" fill="${c.frame}" stroke="#141210" stroke-width="0.8"/>`;
  s += `<line x1="${bx0 - 9}" y1="${f(plate - 11)}" x2="${bx0 - 9}" y2="${f(plate)}" stroke="#2a2622" stroke-width="1.2"/>`;
  return tender(bx0 - 11, look) + s;
}

// { moving: true } sets a steam engine's wheels, rods and steam going (for the title screen); { rail: false } leaves
// out the rail it stands on (the title's rule is its rail)
export function locoArt(loco, { moving = false, rail = true } = {}) {
  const look = LOCO_LOOKS[loco.id];
  const body = look.special === 'grasshopper' ? grasshopper(look) : look.special === 'locomotion' ? locomotion(look) : look.special === 'modern' ? modern(look) : engine(loco, look, moving);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 80" role="img" aria-label="${loco.name}, ${loco.wheels}"${moving ? ' class="moving" overflow="visible"' : ''}>`
    + (rail ? `<rect x="0" y="${RAIL}" width="200" height="2.4" fill="#8b8f93"/><rect x="0" y="${RAIL + 2.4}" width="200" height="2" fill="#3a3430" opacity="0.6"/>` : '')
    + body + '</svg>';
}

// a steam engine's wheels, front to back, and where its frame ends at the back (the tender behind that)
function layout(loco, look) {
  const [nLead, nDrv, nTrail] = loco.wheels.split('-').map(n => +n / 2);
  const wheels = [];
  let x = FRONT - (look.pilot ? 13 : 5);
  const place = (cls, n, r, gap) => { for (let k = 0; k < n; k++) { x -= r; wheels.push({ cls, x, r }); x -= r + gap; } x += gap; };
  if (nLead) { place('lead', nLead, look.leadR, look.bogie ? 1.5 : 5); x -= 6; }
  place('drv', nDrv, look.drvR, 3);
  if (nTrail) { x -= 5; place('trail', nTrail, look.trailR, 3); }
  return { wheels, rear: x - (look.cab === 'wood' || look.cab === 'iron' ? 9 : 4) };
}
const FRONT = 184;

// Where the picture starts on the left (the back of the tender), so wagons can be coupled on behind it.
export function locoLeft(loco) {
  const look = LOCO_LOOKS[loco.id];
  if (look.special === 'modern') return 5;
  const tenderEnd = look.special === 'grasshopper' ? 124 : look.special === 'locomotion' ? 121 : layout(loco, look).rear - 2;
  return tenderEnd - look.tender.w - 1;
}

function engine(loco, look, moving) {
  const c = look.colors;
  const front = FRONT;
  const { wheels, rear } = layout(loco, look);
  const crank = r => r * 0.45;
  let css = '', steam = '';
  const motion = moving && { crank, anim: (name, dur, ox, oy, delay) => anim(name, dur, ox, oy, delay) };
  const plate = RAIL - Math.min(2 * look.drvR, 26) - 4; // running board
  const R = 8.5, bTop = plate - 2 * R; // the boiler sits on the running board
  const cabW = look.cab === 'wood' ? 22 : look.cab === 'iron' ? 18 : 0;
  const fbx1 = rear + Math.max(cabW, 4), fbx0 = fbx1 + 16, smoke = front - 15;
  let s = tender(rear - 2, look, motion);
  s += `<rect x="${f(rear - 3)}" y="${f(plate + 2)}" width="4" height="2" fill="#1a1816"/>`; // drawbar
  s += framePlate(rear + 1, front - 2, plate + 3, RAIL - 8);
  for (const w of wheels) s += wheel(w.cls, w.x, w.r, w.cls === 'drv' ? c.wheel : '#2a2622', motion);
  // coupling rods between drivers, and the main rod from the cylinder
  const drv = wheels.filter(w => w.cls === 'drv');
  const axle = RAIL - drv[0].r, T = turn(drv[0].r), cr = crank(drv[0].r);
  if (drv.length > 1) {
    if (!motion) s += `<line x1="${f(drv.at(-1).x)}" y1="${f(axle + 3)}" x2="${f(drv[0].x)}" y2="${f(axle + 3)}" stroke="#c0c4c8" stroke-width="2.2" stroke-linecap="round"/>`;
    else { // carried round by the crank pins
      css += keyframes('lw-rod', th => `translate(${f(cr * Math.cos(th))}px,${f(cr * Math.sin(th))}px)`);
      s += `<line x1="${f(drv.at(-1).x)}" y1="${f(axle)}" x2="${f(drv[0].x)}" y2="${f(axle)}" stroke="#c0c4c8" stroke-width="2.2" stroke-linecap="round" style="${anim('lw-rod', T)}"/>`;
    }
  }
  if (look.cyl) {
    const cy = plate + 6;
    let main = `<line x1="${f(smoke - 2)}" y1="${f(cy)}" x2="${f(drv[0].x + drv[0].r * 0.45)}" y2="${f(axle + 3)}" stroke="#c0c4c8" stroke-width="2.4" stroke-linecap="round"/>`;
    if (motion) { // the crosshead slides in and out of the cylinder; the main rod joins it to the front driver's crank pin
      const x0 = drv[0].x, dy = cy - axle, L = Math.hypot(smoke - 4 - cr - x0, dy);
      const head = th => { const px = x0 + cr * Math.cos(th), py = axle + cr * Math.sin(th); return { px, py, qx: px + Math.sqrt(L * L - (cy - py) ** 2) }; };
      const rest = head(Math.PI / 2).qx;
      css += keyframes('lw-head', th => `translateX(${f(head(th).qx - rest)}px)`);
      css += keyframes('lw-main', th => { const { px, py, qx } = head(th); return `translate(${f(px)}px,${f(py)}px) rotate(${f(Math.atan2(cy - py, qx - px) * 180 / Math.PI)}deg)`; });
      s += `<g style="${anim('lw-head', T)}"><line x1="${f(rest)}" y1="${f(cy)}" x2="${f(smoke + 10)}" y2="${f(cy)}" stroke="#c0c4c8" stroke-width="1.4"/><rect x="${f(rest - 2.5)}" y="${f(cy - 2)}" width="5" height="4" rx="0.8" fill="#8a8e92" stroke="#141210" stroke-width="0.5"/></g>`;
      main = `<line x1="0" y1="0" x2="${f(L)}" y2="0" stroke="#c0c4c8" stroke-width="2.4" stroke-linecap="round" style="transform-box:view-box;transform-origin:0 0;animation:lw-main ${T.toFixed(3)}s linear infinite"/>`;
    }
    s += `<rect x="${f(smoke - 2)}" y="${f(cy - 5)}" width="16" height="10" rx="2" fill="${c.boiler}" stroke="#141210" stroke-width="1"/><rect x="${f(smoke - 2)}" y="${f(cy - 1)}" width="16" height="1.5" fill="${c.band}"/>`;
    s += main;
  }
  // frame and running board
  s += `<rect x="${f(rear)}" y="${f(plate)}" width="${f(front - rear)}" height="4" fill="${c.frame}" stroke="#141210" stroke-width="1"/>`;
  s += `<rect x="${f(front - 2)}" y="${f(plate - 1)}" width="4" height="9" fill="#7a2a1e" stroke="#141210" stroke-width="0.8"/>`; // buffer beam
  if (!look.pilot) for (const by of [plate + 1.5]) s += `<rect x="${f(front + 2)}" y="${f(by)}" width="4" height="3" fill="#3a3a3a"/>`; // buffers
  // firebox
  const fbTop = look.firebox === 'haystack' ? bTop - 9 : look.firebox === 'gothic' ? bTop - 6 : bTop - 2;
  s += `<rect x="${f(fbx1)}" y="${f(bTop)}" width="${f(fbx0 - fbx1)}" height="${f(plate - bTop + 5)}" fill="${c.boiler}" stroke="#141210" stroke-width="1"/>`;
  if (look.firebox === 'haystack') s += `<path d="M${f(fbx1)} ${f(bTop + 2)} L${f(fbx1)} ${f(bTop - 2)} Q${f((fbx0 + fbx1) / 2)} ${f(fbTop - 5)} ${f(fbx0)} ${f(bTop - 2)} L${f(fbx0)} ${f(bTop + 2)} Z" fill="#c9a24a" stroke="#6a5020" stroke-width="1"/>`;
  else if (look.firebox === 'gothic') s += `<path d="M${f(fbx1)} ${f(bTop + 2)} L${f(fbx1)} ${f(bTop - 1)} L${f((fbx0 + fbx1) / 2)} ${f(fbTop - 3)} L${f(fbx0)} ${f(bTop - 1)} L${f(fbx0)} ${f(bTop + 2)} Z" fill="${c.boiler}" stroke="#141210" stroke-width="1"/>`;
  else s += `<rect x="${f(fbx1)}" y="${f(fbTop)}" width="${f(fbx0 - fbx1)}" height="${f(bTop - fbTop + 3)}" rx="3" fill="${c.boiler}" stroke="#141210" stroke-width="1"/>`;
  if (look.valves) s += `<rect x="${f(fbx1 + 6)}" y="${f(fbTop - 6)}" width="4" height="6" fill="#c9a24a" stroke="#6a5020" stroke-width="0.6"/>`;
  // boiler barrel with bands, and smokebox
  s += `<rect x="${f(fbx0 - 1)}" y="${f(bTop)}" width="${f(smoke - fbx0 + 1)}" height="${f(2 * R)}" fill="${c.boiler}" stroke="#141210" stroke-width="1"/>`;
  s += `<rect x="${f(fbx0)}" y="${f(bTop + 2)}" width="${f(smoke - fbx0)}" height="3" fill="#fff" opacity="0.12"/>`;
  for (let k = 1; k < 4; k++) { const bx = fbx0 + ((smoke - fbx0) * k) / 4; s += `<rect x="${f(bx - 0.8)}" y="${f(bTop)}" width="1.6" height="${f(2 * R)}" fill="${c.band}"/>`; }
  s += `<rect x="${f(smoke)}" y="${f(bTop - 0.5)}" width="${f(front - smoke - 1)}" height="${f(2 * R + 0.5)}" rx="1.5" fill="#2a2a2c" stroke="#141210" stroke-width="1"/>`;
  // splashers over drivers that rise above the running board, in front of the boiler side
  let splash = '';
  for (const w of drv) if (RAIL - 2 * w.r < plate) {
    const rr = w.r + 1.5;
    splash += `<path d="M${f(w.x - rr)} ${f(plate)} A${f(rr)} ${f(rr)} 0 0 1 ${f(w.x + rr)} ${f(plate)} Z" fill="${c.boiler}" stroke="#141210" stroke-width="1"/>`;
    splash += `<path d="M${f(w.x - rr + 1.5)} ${f(plate)} A${f(rr - 1.5)} ${f(rr - 1.5)} 0 0 1 ${f(w.x + rr - 1.5)} ${f(plate)}" fill="none" stroke="${c.band}" stroke-width="1"/>`;
    if (look.splasher === 'slotted') for (let k = 1; k < 8; k++) { const a = Math.PI + (k / 8) * Math.PI; splash += `<line x1="${f(w.x + Math.cos(a) * (rr - 6))}" y1="${f(plate + Math.sin(a) * (rr - 6))}" x2="${f(w.x + Math.cos(a) * (rr - 3))}" y2="${f(plate + Math.sin(a) * (rr - 3))}" stroke="#141210" stroke-width="1.6"/>`; }
  }
  s += splash;
  // domes and bell
  const along = t => fbx0 + (smoke - fbx0) * t;
  for (const t of look.domes) s += `<path d="M${f(along(t) - 5.5)} ${f(bTop + 1)} L${f(along(t) - 4.5)} ${f(bTop - 6)} Q${f(along(t))} ${f(bTop - 11)} ${f(along(t) + 4.5)} ${f(bTop - 6)} L${f(along(t) + 5.5)} ${f(bTop + 1)} Z" fill="#c9a24a" stroke="#6a5020" stroke-width="0.9"/>`;
  if (look.bell) s += `<path d="M${f(along(look.bell) - 3)} ${f(bTop)} Q${f(along(look.bell) - 3)} ${f(bTop - 6)} ${f(along(look.bell))} ${f(bTop - 6.5)} Q${f(along(look.bell) + 3)} ${f(bTop - 6)} ${f(along(look.bell) + 3)} ${f(bTop)} Z" fill="#d8b04a" stroke="#6a5020" stroke-width="0.7"/>`;
  // chimney and headlamp
  const sx = smoke + 6;
  s += stack(look.stack, sx, Math.round(bTop + 1), c);
  if (motion) { // puffs of steam, four to a turn of the drivers, blown back as they rise
    const n = 6, chuff = T / 4, top = Math.round(bTop + 1) - (look.stack === 'tall' ? 29 : look.stack === 'balloon' ? 25 : 20);
    css += `@keyframes lw-puff{0%{transform:translate(0,0) scale(.35);opacity:0}8%{opacity:.9}60%{opacity:.6}100%{transform:translate(-46px,-16px) scale(2.4);opacity:0}}`;
    for (let k = 0; k < n; k++) steam += `<circle class="steam" cx="${f(sx)}" cy="${f(top)}" r="4.5" fill="#d9d3c6" stroke="#9c9381" stroke-width="0.6" style="transform-box:fill-box;transform-origin:center;opacity:0;animation:lw-puff ${(n * chuff).toFixed(3)}s ease-out ${(-k * chuff).toFixed(3)}s infinite"/>`;
  }
  if (look.lamp) s += `<rect x="${f(front - 9)}" y="${f(bTop - 8)}" width="9" height="8" rx="1" fill="#2a2622" stroke="#141210" stroke-width="0.8"/><circle cx="${f(front - 0.8)}" cy="${f(bTop - 4)}" r="2.6" fill="#f3e2a0"/><path d="M${f(front - 10)} ${f(bTop - 8)} L${f(front - 4.5)} ${f(bTop - 11)} L${f(front + 1)} ${f(bTop - 8)} Z" fill="#2a2622"/>`;
  // cowcatcher
  if (look.pilot) s += `<path class="pilot" d="M${f(front)} ${f(plate + 4)} L${f(front + 12)} ${f(RAIL - 0.5)} L${f(front)} ${f(RAIL - 0.5)} Z" fill="#6b4a2a" stroke="#141210" stroke-width="1"/>`
    + [0.25, 0.5, 0.75].map(t => `<line x1="${f(front)}" y1="${f(plate + 4 + (RAIL - plate - 4.5) * t)}" x2="${f(front + 12 * t)}" y2="${f(RAIL - 0.5)}" stroke="#141210" stroke-width="0.6"/>`).join('');
  // cab, or just a weatherboard / spectacle plate
  if (look.cab === 'wood') {
    const top = bTop - 14;
    s += `<rect class="cab" x="${f(rear)}" y="${f(top)}" width="${f(cabW)}" height="${f(plate - top)}" fill="${c.cab}" stroke="#141210" stroke-width="1"/>`;
    s += `<rect x="${f(rear + 4)}" y="${f(top + 4)}" width="${f(cabW / 2 - 5)}" height="8" fill="#f0dca0" stroke="#3a2a1a" stroke-width="0.8"/><rect x="${f(rear + cabW / 2 + 1)}" y="${f(top + 4)}" width="${f(cabW / 2 - 5)}" height="8" fill="#f0dca0" stroke="#3a2a1a" stroke-width="0.8"/>`;
    s += `<path d="M${f(rear - 3)} ${f(top + 1)} Q${f(rear + cabW / 2)} ${f(top - 5)} ${f(rear + cabW + 3)} ${f(top + 1)} Z" fill="#2a2622"/>`;
  } else if (look.cab === 'iron') {
    const top = bTop - 10;
    s += `<path class="cab" d="M${f(rear)} ${f(plate)} L${f(rear)} ${f(top + 9)} Q${f(rear + 4)} ${f(top + 7)} ${f(rear + 6)} ${f(top + 2)} L${f(rear + cabW)} ${f(top + 2)} L${f(rear + cabW)} ${f(plate)} Z" fill="${c.cab}" stroke="#141210" stroke-width="1"/>`;
    s += `<path d="M${f(rear + 2)} ${f(top + 2)} Q${f(rear + cabW / 2)} ${f(top - 2)} ${f(rear + cabW + 2)} ${f(top + 2)} Z" fill="#1f1f1f"/>`;
    s += `<circle cx="${f(rear + cabW - 4)}" cy="${f(top + 8)}" r="2.4" fill="#f0dca0" stroke="#3a2a1a" stroke-width="0.6"/>`;
  } else if (look.board) {
    s += `<rect x="${f(fbx1 - 3)}" y="${f(bTop - 12)}" width="2.5" height="${f(plate - bTop + 12)}" fill="${c.cab ?? c.boiler}" stroke="#141210" stroke-width="0.8"/>`;
  }
  // handrail for the crew on open footplates
  if (!cabW) s += `<line x1="${f(rear + 1)}" y1="${f(plate - 9)}" x2="${f(rear + 1)}" y2="${f(plate)}" stroke="#c9a24a" stroke-width="1"/>`;
  if (motion) s = `<style>@keyframes lw-spin{to{transform:rotate(360deg)}}${css}</style>` + s + steam;
  return s;
}

// Streamliners, electrics, diesels and railcars: a body on bogies (or a shrouded steam engine), with a
// pantograph on the electrics. Shapes: box, round (rounded cab ends), crocodile (a centre cab between two long
// low hoods, coupling rods outside), railcar (two articulated cars, streamlined ends), streamliner (a steam
// engine under a full casing) and tgv (a power car with a long sloping nose, and the first carriage behind).
function modern(look) {
  const top = RAIL - 40, bottom = RAIL - 13, x0 = 14, x1 = 186;
  let s = '';
  // bogies under the body: k wheels each, spread along it
  const bogie = (cx, n) => {
    const r = 5.5, gap = 13;
    let b = `<rect x="${f(cx - (n * gap) / 2 - 2)}" y="${f(RAIL - 2 * r - 3)}" width="${f(n * gap + 4)}" height="5" rx="1.5" fill="#2a2a2c" stroke="#141210" stroke-width="0.8"/>`;
    for (let k = 0; k < n; k++) b += wheel('drv', cx - ((n - 1) * gap) / 2 + k * gap, r, '#2a2a2c');
    return b;
  };
  const n = look.bogies.length, span = x1 - x0;
  look.bogies.forEach((w, k) => (s += bogie(x0 + span * ((k + 0.5) / n), w)));
  const panto = cx => `<path d="M${f(cx - 10)} ${top - 1} L${f(cx)} ${top - 12} L${f(cx + 10)} ${top - 1} M${f(cx - 10)} ${top - 12} L${f(cx + 10)} ${top - 12}" stroke="#2a2a2c" stroke-width="1.6" fill="none"/>`;
  const win = (x, y, w = 8, h = 7) => `<rect x="${f(x)}" y="${f(y)}" width="${w}" height="${h}" rx="1" fill="#cfe0e8" stroke="#141210" stroke-width="0.8"/>`;
  const stripe = (a, b) => `<rect x="${f(a)}" y="${f(bottom - 8)}" width="${f(b - a)}" height="3" fill="${look.stripe}"/>`;
  switch (look.shape) {
    case 'crocodile': {
      // the long low hoods at each end, the cab in the middle, coupling rods on the outside
      s += `<path d="M${x0} ${bottom} L${x0} ${top + 18} Q${x0 + 4} ${top + 12} ${x0 + 14} ${top + 12} L70 ${top + 12} L70 ${bottom} Z" fill="${look.body}" stroke="#141210" stroke-width="1.2"/>`;
      s += `<path d="M${x1} ${bottom} L${x1} ${top + 18} Q${x1 - 4} ${top + 12} ${x1 - 14} ${top + 12} L130 ${top + 12} L130 ${bottom} Z" fill="${look.body}" stroke="#141210" stroke-width="1.2"/>`;
      for (const x of [30, 45, 155, 170]) s += `<rect x="${x}" y="${top + 15}" width="5" height="9" fill="${look.stripe}" opacity="0.6"/>`;
      s += `<rect x="66" y="${top}" width="68" height="${bottom - top}" rx="3" fill="${look.body}" stroke="#141210" stroke-width="1.2"/>`;
      s += win(72, top + 6) + win(118, top + 6) + `<rect x="92" y="${top + 6}" width="16" height="${bottom - top - 10}" fill="${look.stripe}" stroke="#141210" stroke-width="0.8"/>`;
      s += `<rect x="64" y="${top - 2}" width="72" height="3" fill="${look.roof}"/>` + panto(100);
      s += `<line x1="38" y1="${RAIL - 6}" x2="78" y2="${RAIL - 6}" stroke="#c0c4c8" stroke-width="2"/><line x1="122" y1="${RAIL - 6}" x2="162" y2="${RAIL - 6}" stroke="#c0c4c8" stroke-width="2"/>`;
      break;
    }
    case 'railcar': {
      // two cars on a shared middle bogie, rounded at both ends
      for (const [a, b] of [[x0, 100], [100, x1]]) {
        s += `<rect x="${f(a)}" y="${top}" width="${f(b - a - 1)}" height="${bottom - top}" rx="${a === x0 || b === x1 ? 12 : 2}" fill="${look.body}" stroke="#141210" stroke-width="1.2"/>`;
        for (let x = a + 14; x < b - 14; x += 12) s += win(x, top + 8, 9, 8);
      }
      s += `<rect x="${x0 + 4}" y="${bottom - 9}" width="${x1 - x0 - 8}" height="3" fill="${look.stripe}"/>`;
      s += `<path d="M${x0 + 6} ${top + 2} Q${x0 + 40} ${top - 4} 99 ${top} L101 ${top} Q${x1 - 40} ${top - 4} ${x1 - 6} ${top + 2}" fill="${look.roof}" stroke="#141210" stroke-width="0.8"/>`;
      break;
    }
    case 'streamliner': {
      // a steam engine under a full casing: rounded nose, a skirt down over the wheels
      s += `<path d="M${x0} ${bottom + 4} L${x0} ${top + 4} L${x1 - 30} ${top + 4} Q${x1 + 2} ${top + 6} ${x1} ${bottom + 4} Z" fill="${look.body}" stroke="#141210" stroke-width="1.2"/>`;
      s += `<path d="M${x0} ${bottom - 3} L${x1 - 6} ${bottom - 3}" stroke="${look.stripe}" stroke-width="3"/>`;
      s += win(x0 + 8, top + 9) + win(x0 + 20, top + 9);
      s += `<rect x="${x1 - 38}" y="${top - 1}" width="10" height="6" rx="2" fill="${look.roof}"/>`; // the chimney's slot
      s += `<circle cx="${x1 - 6}" cy="${top + 18}" r="3" fill="#f3e2a0" stroke="#141210" stroke-width="0.8"/>`;
      break;
    }
    case 'tgv': {
      // the power car's long sloping nose, and the first carriage behind it
      s += `<path d="M${x0} ${bottom} L${x0} ${top} L100 ${top} L100 ${bottom} Z" fill="${look.stripe}" stroke="#141210" stroke-width="1.2"/>`;
      for (let x = x0 + 8; x < 92; x += 13) s += win(x, top + 9, 9, 8);
      s += `<path d="M104 ${bottom} L104 ${top} L150 ${top} Q${x1 - 4} ${top + 6} ${x1 + 4} ${bottom} Z" fill="${look.body}" stroke="#141210" stroke-width="1.2"/>`;
      s += `<path d="M150 ${top + 2} Q166 ${top + 7} 174 ${top + 16} L158 ${top + 16} Z" fill="#2a3440" stroke="#141210" stroke-width="0.8"/>`; // windscreen
      s += `<rect x="104" y="${bottom - 9}" width="74" height="3" fill="${look.stripe}"/>` + `<rect x="${x0}" y="${bottom - 9}" width="86" height="3" fill="${look.body}"/>`;
      s += panto(120);
      break;
    }
    default: { // box, round
      const rx = look.shape === 'round' ? 9 : 3;
      s += `<rect x="${x0}" y="${top}" width="${x1 - x0}" height="${bottom - top}" rx="${rx}" fill="${look.body}" stroke="#141210" stroke-width="1.2"/>`;
      s += win(x0 + 5, top + 6, 10, 9) + win(x1 - 15, top + 6, 10, 9);
      for (let x = x0 + 30; x < x1 - 30; x += 16) s += `<rect x="${x}" y="${top + 8}" width="9" height="6" fill="${look.roof}" opacity="0.7"/>`;
      s += stripe(x0 + 2, x1 - 2) + `<rect x="${x0 + 6}" y="${top - 2}" width="${x1 - x0 - 12}" height="3" fill="${look.roof}"/>`;
      if (look.pantograph) s += panto(x0 + 40) + panto(x1 - 40);
    }
  }
  return s;
}
