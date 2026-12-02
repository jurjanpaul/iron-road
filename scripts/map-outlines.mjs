// Draws each map's outline for the start page, from the game's own land: generates the map, shrinks its land and
// water to about 120 squares across, and writes the land as one SVG path (rows of runs) to src/maps/outlines.js.
// Run after a map's coastline changes: node scripts/map-outlines.mjs
import { writeFileSync } from 'node:fs';
import { createGame } from '../src/game.js';
import { SCENARIOS } from '../src/rules.js';
import { isWater } from '../src/world.js';

const CELLS = 120; // across the longer side
const out = {};
for (const id of Object.keys(SCENARIOS)) {
  const { world } = createGame({ map: id }); // (no seed: the real map)
  const { w, h, terrain } = world;
  const k = Math.max(w, h) / CELLS, cw = Math.round(w / k), ch = Math.round(h / k);
  // a cell is land when most of the squares it covers are
  const land = (cx, cy) => {
    let n = 0, l = 0;
    for (let y = Math.floor(cy * k); y < Math.min(h, Math.floor((cy + 1) * k)); y++)
      for (let x = Math.floor(cx * k); x < Math.min(w, Math.floor((cx + 1) * k)); x++) { n++; if (!isWater(terrain[y * w + x])) l++; }
    return n && l * 2 >= n;
  };
  let d = '';
  for (let y = 0; y < ch; y++) {
    let x = 0;
    while (x < cw) {
      if (!land(x, y)) { x++; continue; }
      const x0 = x; while (x < cw && land(x, y)) x++;
      d += `M${x0} ${y}h${x - x0}v1h${x0 - x}z`;
    }
  }
  out[id] = { w: cw, h: ch, d };
  console.log(id, `${cw}×${ch}`, `${(d.length / 1024).toFixed(1)} KB`);
}
writeFileSync(new URL('../src/maps/outlines.js', import.meta.url),
  `// Each map's outline (its land), for the start page: made by scripts/map-outlines.mjs from the game's own map.\nexport const OUTLINES = ${JSON.stringify(out)};\n`);
