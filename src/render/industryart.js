// The industries of each region as painted on the landscape, from above, one square each (coal mines, farms and steel
// mills too: paintIndustries): forests and sheep pastures, hop gardens with their oast house, salt pans, grain under a mill,
// dairy pasture, peat cuttings, vineyards, oil derricks; and the mills that make one thing of another, each with its
// own shape: the long many-windowed textile mill, the brewery's kiln, the copper still, the refinery's tanks.
import { house } from './house.js';
import { tileRng } from '../rng.js';
import { tileIndexOf } from '../grid.js';

const shadow = (ctx, x, y, w, h) => { ctx.fillStyle = 'rgba(30,25,15,0.3)'; ctx.fillRect(x - w / 2 + 2, y - h / 2 + 2, w, h); };
function chimney(ctx, x, y, r = 2.4) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(x + 2, y + 2, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6a3a2a'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1b1715'; ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
}
function tank(ctx, x, y, r, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(x + 1.5, y + 1.5, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.45, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
}
function patch(ctx, x, y, w, h, color, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = color; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.restore();
}
function rows(ctx, x, y, w, h, color, gap, width = 0.8, dash = null) {
  ctx.strokeStyle = color; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash);
  for (let r = y - h / 2 + gap / 2; r < y + h / 2; r += gap) { ctx.beginPath(); ctx.moveTo(x - w / 2, r); ctx.lineTo(x + w / 2, r); ctx.stroke(); }
  ctx.setLineDash([]);
}
const dot = (ctx, x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
function barrels(ctx, x, y, count, color = '#7a4a24') {
  for (let k = 0; k < count; k++) { dot(ctx, x + (k % 3) * 3.2, y + Math.floor(k / 3) * 3.2, 1.4, color); dot(ctx, x + (k % 3) * 3.2, y + Math.floor(k / 3) * 3.2, 0.6, '#3a2412'); }
}
// a mill's long roof with rows of skylights
function mill(ctx, x, y, w, h, roof, windows = 0) {
  house(ctx, x, y, w, h, roof, true);
  ctx.fillStyle = 'rgba(255,236,190,0.55)';
  for (let k = 0; k < windows; k++) ctx.fillRect(x - w / 2 + 2 + k * ((w - 4) / windows), y - h / 2 + 1, Math.max(1, (w - 4) / windows - 1.4), 1.2);
}

const PAINT = {
  forest(ctx, cx, cy, S, rng) {
    ctx.fillStyle = 'rgba(30,50,25,0.35)'; ctx.beginPath(); ctx.arc(cx, cy, S * 0.46, 0, Math.PI * 2); ctx.fill();
    for (let k = 0; k < 9; k++) {
      const x = cx + (rng() - 0.5) * S * 0.75, y = cy + (rng() - 0.6) * S * 0.6, r = S * (0.09 + rng() * 0.04);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.moveTo(x + 2, y - r * 1.4 + 2); ctx.lineTo(x + r + 2, y + r + 2); ctx.lineTo(x - r + 2, y + r + 2); ctx.fill();
      ctx.fillStyle = ['#1f4a2a', '#2a5a30', '#244f2c'][k % 3]; ctx.beginPath(); ctx.moveTo(x, y - r * 1.4); ctx.lineTo(x + r, y + r); ctx.lineTo(x - r, y + r); ctx.fill();
    }
    // a pile of felled logs
    for (let k = 0; k < 4; k++) { patch(ctx, cx + S * 0.12, cy + S * 0.3 - k * 1.8, S * 0.36, 1.6, '#8a6236'); dot(ctx, cx + S * 0.3, cy + S * 0.3 - k * 1.8, 0.9, '#c49a62'); }
  },
  port(ctx, cx, cy, S) {
    patch(ctx, cx, cy + S * 0.05, S * 0.92, S * 0.6, '#8f8676'); // the quay
    rows(ctx, cx, cy + S * 0.05, S * 0.92, S * 0.6, 'rgba(60,50,40,0.25)', 3, 0.5);
    mill(ctx, cx - S * 0.14, cy - S * 0.05, S * 0.5, S * 0.22, '#7a4a34', 5); // the warehouse
    // cotton bales on the quay
    for (let k = 0; k < 6; k++) patch(ctx, cx - S * 0.3 + (k % 3) * 4.2, cy + S * 0.22 + Math.floor(k / 3) * 3.6, 3.4, 2.8, '#ece6d6');
    // a crane over the water's edge
    ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(cx + S * 0.24, cy + S * 0.2); ctx.lineTo(cx + S * 0.38, cy - S * 0.32); ctx.stroke();
    ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(cx + S * 0.38, cy - S * 0.32); ctx.lineTo(cx + S * 0.38, cy - S * 0.08); ctx.stroke();
    patch(ctx, cx + S * 0.24, cy + S * 0.22, 4, 4, '#55565a');
  },
  sheepfarm(ctx, cx, cy, S, rng) {
    patch(ctx, cx, cy, S * 0.9, S * 0.86, '#86a35a');
    ctx.strokeStyle = '#8e8a7c'; ctx.lineWidth = 1.2; // dry-stone walls
    ctx.strokeRect(cx - S * 0.44, cy - S * 0.42, S * 0.88, S * 0.84);
    ctx.beginPath(); ctx.moveTo(cx - S * 0.44, cy + S * 0.05); ctx.lineTo(cx + S * 0.1, cy - S * 0.1); ctx.lineTo(cx + S * 0.44, cy + S * 0.02); ctx.stroke();
    for (let k = 0; k < 11; k++) { const x = cx + (rng() - 0.5) * S * 0.75, y = cy + (rng() - 0.5) * S * 0.7; dot(ctx, x + 0.6, y + 0.6, 1.4, 'rgba(0,0,0,0.25)'); dot(ctx, x, y, 1.4, '#f4f0e4'); dot(ctx, x + 1.1, y - 0.2, 0.6, '#2a2620'); }
    house(ctx, cx - S * 0.26, cy - S * 0.26, S * 0.18, S * 0.12, '#5b6470', true);
  },
  hopgarden(ctx, cx, cy, S) {
    patch(ctx, cx, cy, S * 0.9, S * 0.86, '#a9945e');
    for (let r = -0.36; r <= 0.36; r += 0.12) { // poles and bines
      ctx.strokeStyle = '#3f6a26'; ctx.lineWidth = 2; ctx.setLineDash([2.2, 1.4]);
      ctx.beginPath(); ctx.moveTo(cx - S * 0.42, cy + r * S); ctx.lineTo(cx + S * 0.1, cy + r * S); ctx.stroke();
    }
    ctx.setLineDash([]);
    // the oast house: a round kiln with its white cowl, and the barn beside it
    house(ctx, cx + S * 0.3, cy + S * 0.12, S * 0.18, S * 0.36, '#8c3b2e', false);
    dot(ctx, cx + S * 0.3 + 1.5, cy - S * 0.2 + 1.5, S * 0.12, 'rgba(0,0,0,0.3)');
    dot(ctx, cx + S * 0.3, cy - S * 0.2, S * 0.12, '#8c3b2e');
    dot(ctx, cx + S * 0.3, cy - S * 0.2, S * 0.05, '#f2efe6');
  },
  saltworks(ctx, cx, cy, S) {
    for (const [ox, oy] of [[-0.22, -0.2], [0.02, -0.2], [-0.22, 0.04], [0.02, 0.04]]) { patch(ctx, cx + ox * S, cy + oy * S, S * 0.2, S * 0.2, '#dfe3e4'); ctx.strokeStyle = '#9aa3a8'; ctx.lineWidth = 0.6; ctx.strokeRect(cx + ox * S - S * 0.1, cy + oy * S - S * 0.1, S * 0.2, S * 0.2); }
    mill(ctx, cx + S * 0.28, cy - S * 0.05, S * 0.2, S * 0.5, '#6e4a3c');
    chimney(ctx, cx + S * 0.28, cy - S * 0.3, 2);
    for (let k = 0; k < 3; k++) { ctx.fillStyle = '#f2f2ee'; ctx.beginPath(); ctx.moveTo(cx - S * 0.3 + k * 6, cy + S * 0.36); ctx.lineTo(cx - S * 0.27 + k * 6, cy + S * 0.26); ctx.lineTo(cx - S * 0.24 + k * 6, cy + S * 0.36); ctx.fill(); }
  },
  grainfarm(ctx, cx, cy, S, rng) {
    const golds = ['#d9c56c', '#e2c75e', '#cdb35a', '#d6bb66'];
    for (let k = 0; k < 4; k++) {
      const ox = (k % 2 ? 0.24 : -0.24) * S, oy = (k < 2 ? -0.24 : 0.24) * S;
      patch(ctx, cx + ox, cy + oy, S * 0.44, S * 0.44, golds[k], (rng() - 0.5) * 0.15);
      rows(ctx, cx + ox, cy + oy, S * 0.4, S * 0.4, 'rgba(120,90,30,0.3)', 2.5, 0.6);
    }
    // a windmill: its tower and four sails
    dot(ctx, cx + 1.5, cy + 1.5, S * 0.1, 'rgba(0,0,0,0.3)');
    dot(ctx, cx, cy, S * 0.1, '#5a4636');
    ctx.strokeStyle = '#2a2420'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(cx - S * 0.26, cy - S * 0.26); ctx.lineTo(cx + S * 0.26, cy + S * 0.26); ctx.moveTo(cx + S * 0.26, cy - S * 0.26); ctx.lineTo(cx - S * 0.26, cy + S * 0.26); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,230,200,0.6)'; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(cx - S * 0.24, cy - S * 0.2); ctx.lineTo(cx + S * 0.24, cy + S * 0.28); ctx.moveTo(cx + S * 0.28, cy - S * 0.22); ctx.lineTo(cx - S * 0.2, cy + S * 0.26); ctx.stroke();
  },
  dairy(ctx, cx, cy, S, rng) {
    patch(ctx, cx, cy, S * 0.9, S * 0.86, '#6f9c48');
    ctx.strokeStyle = 'rgba(60,110,140,0.8)'; ctx.lineWidth = 1.1; // ditches between the meadows
    for (const r of [-0.15, 0.15]) { ctx.beginPath(); ctx.moveTo(cx - S * 0.44, cy + r * S); ctx.lineTo(cx + S * 0.44, cy + r * S); ctx.stroke(); }
    for (let k = 0; k < 7; k++) { const x = cx + (rng() - 0.5) * S * 0.75, y = cy + (rng() - 0.5) * S * 0.7; patch(ctx, x + 0.6, y + 0.6, 3.2, 1.8, 'rgba(0,0,0,0.25)'); patch(ctx, x, y, 3.2, 1.8, '#f2efe6'); patch(ctx, x - 0.6, y, 1.2, 1.8, '#1e1c1a'); }
    house(ctx, cx + S * 0.24, cy - S * 0.28, S * 0.3, S * 0.14, '#3f4a44', true); // the farmhouse, its long barn behind
  },
  peatbog(ctx, cx, cy, S) {
    patch(ctx, cx, cy, S * 0.92, S * 0.88, '#5c4a34');
    rows(ctx, cx, cy, S * 0.9, S * 0.86, '#3a2c1e', 4, 1.6);
    for (let k = 0; k < 12; k++) patch(ctx, cx - S * 0.32 + (k % 4) * 4.4, cy + S * 0.1 + Math.floor(k / 4) * 3.4, 3, 2.2, '#2e2216'); // stacks drying
    ctx.strokeStyle = 'rgba(90,130,150,0.8)'; ctx.lineWidth = 1.4; // the cut canal
    ctx.beginPath(); ctx.moveTo(cx - S * 0.46, cy - S * 0.22); ctx.lineTo(cx + S * 0.46, cy - S * 0.22); ctx.stroke();
  },
  vineyard(ctx, cx, cy, S) {
    patch(ctx, cx, cy, S * 0.9, S * 0.86, '#c7ad7c');
    for (let r = -0.38; r <= 0.38; r += 0.095) { ctx.strokeStyle = '#4f6e2a'; ctx.lineWidth = 1.7; ctx.setLineDash([1.6, 1]); ctx.beginPath(); ctx.moveTo(cx - S * 0.44, cy + r * S + (r * 3)); ctx.lineTo(cx + S * 0.2, cy + r * S - (r * 3)); ctx.stroke(); }
    ctx.setLineDash([]);
    house(ctx, cx + S * 0.32, cy, S * 0.16, S * 0.22, '#a4472f', false);
  },
  oilwell(ctx, cx, cy, S) {
    patch(ctx, cx, cy, S * 0.9, S * 0.86, 'rgba(70,55,40,0.55)');
    for (const [ox, oy] of [[-0.22, -0.2], [0.2, -0.12], [-0.08, 0.22]]) { // derricks: wooden towers
      const x = cx + ox * S, y = cy + oy * S, r = S * 0.11;
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(x - r + 1.5, y - r + 1.5, r * 2, r * 2);
      ctx.strokeStyle = '#8a6236'; ctx.lineWidth = 1.1; ctx.strokeRect(x - r, y - r, r * 2, r * 2);
      ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.stroke();
      dot(ctx, x, y, 1.2, '#2a2420');
    }
    tank(ctx, cx + S * 0.25, cy + S * 0.25, S * 0.1, '#3a3530');
    dot(ctx, cx - S * 0.3, cy + S * 0.3, S * 0.07, 'rgba(10,8,6,0.7)'); // a spill
  },
  chemicalworks(ctx, cx, cy, S) {
    patch(ctx, cx, cy, S * 0.9, S * 0.8, 'rgba(120,130,80,0.35)');
    mill(ctx, cx - S * 0.12, cy + S * 0.1, S * 0.56, S * 0.24, '#5b6470', 4);
    tank(ctx, cx + S * 0.28, cy + S * 0.2, S * 0.1, '#7f9a8a');
    tank(ctx, cx + S * 0.28, cy - S * 0.08, S * 0.08, '#7f9a8a');
    chimney(ctx, cx - S * 0.25, cy - S * 0.24, 3);
    chimney(ctx, cx + 0.02 * S, cy - S * 0.22, 2.2);
  },
  factory(ctx, cx, cy, S) {
    patch(ctx, cx, cy, S * 0.9, S * 0.8, 'rgba(60,55,50,0.4)');
    // the sawtooth roof of a machine shop
    shadow(ctx, cx, cy + S * 0.06, S * 0.7, S * 0.42);
    for (let k = 0; k < 5; k++) { const x = cx - S * 0.35 + k * S * 0.14; patch(ctx, x + S * 0.07, cy + S * 0.06, S * 0.14, S * 0.42, k % 2 ? '#6e4a3c' : '#7d5546'); patch(ctx, x + S * 0.125, cy + S * 0.06, 1.1, S * 0.42, 'rgba(200,220,230,0.6)'); }
    chimney(ctx, cx + S * 0.3, cy - S * 0.26, 2.8);
    chimney(ctx, cx - S * 0.28, cy - S * 0.26, 2.2);
  },
  stockyard(ctx, cx, cy, S, rng) {
    patch(ctx, cx, cy, S * 0.9, S * 0.86, '#9a8460');
    ctx.strokeStyle = '#5a4026'; ctx.lineWidth = 0.9; // the pens
    for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(cx + k * S * 0.12, cy - S * 0.1); ctx.lineTo(cx + k * S * 0.12, cy + S * 0.42); ctx.stroke(); }
    for (const r of [-0.1, 0.16, 0.42]) { ctx.beginPath(); ctx.moveTo(cx - S * 0.24, cy + r * S); ctx.lineTo(cx + S * 0.24, cy + r * S); ctx.stroke(); }
    for (let k = 0; k < 9; k++) dot(ctx, cx + (rng() - 0.5) * S * 0.44, cy + S * 0.16 + (rng() - 0.5) * S * 0.46, 1.3, ['#6a4422', '#2a1e14', '#c8874a'][k % 3]);
    mill(ctx, cx, cy - S * 0.27, S * 0.76, S * 0.2, '#8c3b2e', 6); // the packing house
  },
  papermill(ctx, cx, cy, S) {
    patch(ctx, cx - S * 0.36, cy, S * 0.12, S * 0.9, 'rgba(70,120,150,0.85)'); // the mill race
    mill(ctx, cx + S * 0.04, cy - S * 0.08, S * 0.6, S * 0.28, '#5b6470', 6);
    chimney(ctx, cx + S * 0.28, cy - S * 0.3, 2.4);
    for (let k = 0; k < 4; k++) { patch(ctx, cx + S * 0.05, cy + S * 0.24 + k * 1.8 - 2, S * 0.5, 1.5, '#8a6236'); dot(ctx, cx + S * 0.3, cy + S * 0.24 + k * 1.8 - 2, 0.8, '#c49a62'); }
  },
  textilemill(ctx, cx, cy, S) {
    patch(ctx, cx, cy, S * 0.92, S * 0.8, 'rgba(70,55,45,0.35)');
    // the long, many-storeyed mill, rows of windows down its length, its engine house and tall chimney
    house(ctx, cx - S * 0.06, cy + S * 0.02, S * 0.74, S * 0.3, '#8a3f2c', true);
    ctx.fillStyle = 'rgba(255,230,170,0.75)';
    for (let k = 0; k < 9; k++) { ctx.fillRect(cx - S * 0.41 + k * S * 0.08, cy - S * 0.11, 1.4, 1.6); ctx.fillRect(cx - S * 0.41 + k * S * 0.08, cy + S * 0.14, 1.4, 1.6); }
    house(ctx, cx + S * 0.3, cy - S * 0.2, S * 0.18, S * 0.16, '#6e4a3c', true);
    chimney(ctx, cx + S * 0.34, cy + S * 0.3, 3);
  },
  refinery(ctx, cx, cy, S) {
    patch(ctx, cx, cy, S * 0.9, S * 0.84, 'rgba(60,55,50,0.45)');
    for (const [ox, oy, r] of [[-0.24, -0.22, 0.13], [0.06, -0.24, 0.11], [-0.24, 0.12, 0.11], [0.28, -0.2, 0.08]]) tank(ctx, cx + ox * S, cy + oy * S, r * S, '#c8c2b4');
    mill(ctx, cx + S * 0.14, cy + S * 0.2, S * 0.4, S * 0.18, '#5a4a3c', 3); // the stills
    chimney(ctx, cx + S * 0.34, cy + S * 0.02, 2);
    ctx.strokeStyle = '#4a4440'; ctx.lineWidth = 0.8; // pipes
    ctx.beginPath(); ctx.moveTo(cx - S * 0.12, cy - S * 0.22); ctx.lineTo(cx - S * 0.05, cy - S * 0.22); ctx.moveTo(cx - S * 0.24, cy - S * 0.08); ctx.lineTo(cx - S * 0.24, cy - S * 0.02); ctx.stroke();
  },
  brewery(ctx, cx, cy, S) {
    patch(ctx, cx, cy, S * 0.9, S * 0.8, 'rgba(90,60,40,0.3)');
    house(ctx, cx - S * 0.1, cy + S * 0.04, S * 0.56, S * 0.3, '#8c3b2e', true);
    // the malt kiln, its pyramid roof and louvre
    shadow(ctx, cx + S * 0.27, cy - S * 0.2, S * 0.24, S * 0.24);
    ctx.fillStyle = '#6e4a3c'; ctx.fillRect(cx + S * 0.15, cy - S * 0.32, S * 0.24, S * 0.24);
    ctx.strokeStyle = 'rgba(30,20,10,0.6)'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(cx + S * 0.15, cy - S * 0.32); ctx.lineTo(cx + S * 0.39, cy - S * 0.08); ctx.moveTo(cx + S * 0.39, cy - S * 0.32); ctx.lineTo(cx + S * 0.15, cy - S * 0.08); ctx.stroke();
    patch(ctx, cx + S * 0.27, cy - S * 0.2, 3, 3, '#e0d8c4');
    barrels(ctx, cx + S * 0.12, cy + S * 0.28, 6);
    chimney(ctx, cx - S * 0.3, cy - S * 0.24, 2.2);
  },
  distillery(ctx, cx, cy, S) {
    patch(ctx, cx, cy, S * 0.9, S * 0.8, 'rgba(80,70,60,0.3)');
    house(ctx, cx - S * 0.12, cy - S * 0.04, S * 0.5, S * 0.36, '#5b6470', true);
    for (const [ox, oy] of [[0.24, -0.2], [0.24, 0.06]]) { dot(ctx, cx + ox * S + 1.5, cy + oy * S + 1.5, S * 0.09, 'rgba(0,0,0,0.3)'); dot(ctx, cx + ox * S, cy + oy * S, S * 0.09, '#b06a34'); dot(ctx, cx + ox * S - 1, cy + oy * S - 1, S * 0.035, '#e0a46a'); } // copper stills
    barrels(ctx, cx - S * 0.3, cy + S * 0.24, 6, '#6a4a2a');
    chimney(ctx, cx + S * 0.34, cy + S * 0.3, 2.4);
  },
  fertiliserworks(ctx, cx, cy, S) {
    patch(ctx, cx, cy, S * 0.9, S * 0.8, 'rgba(110,100,60,0.35)');
    // the acid chamber and the long store, its heaps of superphosphate outside
    house(ctx, cx - S * 0.14, cy - S * 0.12, S * 0.56, S * 0.26, '#5b6470', true);
    house(ctx, cx + S * 0.26, cy - S * 0.06, S * 0.18, S * 0.42, '#7a5a3a', true);
    for (const [ox, oy, r] of [[-0.3, 0.28, 0.1], [-0.08, 0.3, 0.08], [0.1, 0.28, 0.07]]) {
      dot(ctx, cx + ox * S + 1, cy + oy * S + 1, r * S, 'rgba(0,0,0,0.3)');
      dot(ctx, cx + ox * S, cy + oy * S, r * S, '#c8b878');
      dot(ctx, cx + ox * S - 1, cy + oy * S - 1, r * S * 0.45, '#ddd0a0');
    }
    chimney(ctx, cx - S * 0.34, cy - S * 0.3, 2.6);
  },
  winery(ctx, cx, cy, S) {
    patch(ctx, cx, cy, S * 0.9, S * 0.86, '#c7ad7c');
    for (let r = 0.16; r <= 0.4; r += 0.08) { ctx.strokeStyle = '#4f6e2a'; ctx.lineWidth = 1.6; ctx.setLineDash([1.6, 1]); ctx.beginPath(); ctx.moveTo(cx - S * 0.44, cy + r * S); ctx.lineTo(cx + S * 0.44, cy + r * S); ctx.stroke(); }
    ctx.setLineDash([]);
    // the château and its cellar wing
    house(ctx, cx - S * 0.08, cy - S * 0.16, S * 0.46, S * 0.24, '#5b6470', true);
    house(ctx, cx + S * 0.26, cy - S * 0.1, S * 0.16, S * 0.36, '#a4472f', false);
    barrels(ctx, cx - S * 0.36, cy + S * 0.02, 3, '#6a3a2a');
  },
};

// Paints this industry if it is one of these; whether it was.
export function paintIndustry(ctx, ind, cx, cy, S, rng) {
  const paint = PAINT[ind.type];
  if (!paint) return false;
  paint(ctx, cx, cy, S, rng);
  return true;
}
export const PAINTED = Object.keys(PAINT);
// Where smoke rises on each works' square (from its centre, in squares): the steel mill's three furnaces, and the
// chimney of each other works, as painted above.
export const CHIMNEYS = {
  steelmill: [[-0.28, -0.2], [-0.08, -0.2], [0.12, -0.2]],
  chemicalworks: [[-0.25, -0.24]], factory: [[0.3, -0.26]], papermill: [[0.28, -0.3]], textilemill: [[0.34, 0.3]],
  refinery: [[0.34, 0.02]], brewery: [[-0.3, -0.24]], distillery: [[0.34, 0.3]], saltworks: [[0.28, -0.3]],
  fertiliserworks: [[-0.34, -0.3]],
};

// Every industry in view (`near`), coal mines, farms and steel mills as here, the rest as paintIndustry paints them.
// (exported for the help's pictures: scripts/cargo-pictures.mjs)
export function paintIndustries(ctx, world, S, near) {
  for (const ind of world.industries) {
    if (!near(ind.x, ind.y) || world.industryAt[tileIndexOf(world, ind)] !== ind.id) continue; // (not yet open: see openIndustries)
    const rng = tileRng(world.seed, ind.x, ind.y, 3);
    const cx = (ind.x + 0.5) * S, cy = (ind.y + 0.5) * S;
    if (ind.type === 'cattlefarm') {
      const crops = ['#d9c56c', '#a9b85e', '#b9985e', '#c9b46a', '#8fa957'];
      for (let k = 0; k < 4; k++) {
        const ox = (k % 2 ? 0.25 : -0.25) * S, oy = (k < 2 ? -0.25 : 0.25) * S;
        ctx.save(); ctx.translate(cx + ox, cy + oy); ctx.rotate((rng() - 0.5) * 0.2);
        ctx.fillStyle = crops[Math.floor(rng() * crops.length)];
        ctx.fillRect(-S * 0.22, -S * 0.22, S * 0.44, S * 0.44);
        ctx.strokeStyle = 'rgba(90,70,40,0.25)'; ctx.lineWidth = 0.7;
        for (let r = -0.18; r <= 0.18; r += 0.06) { ctx.beginPath(); ctx.moveTo(-S * 0.2, r * S); ctx.lineTo(S * 0.2, r * S); ctx.stroke(); }
        ctx.restore();
      }
      house(ctx, cx - S * 0.06, cy + S * 0.02, S * 0.24, S * 0.16, '#9b2f25', true);
      ctx.fillStyle = '#c9c6bf'; ctx.beginPath(); ctx.arc(cx + S * 0.13, cy - S * 0.04, S * 0.06, 0, Math.PI * 2); ctx.fill();
    } else if (ind.type === 'coalmine') {
      const gradient = ctx.createRadialGradient(cx + 2, cy + 2, 1, cx + 2, cy + 2, S * 0.42);
      gradient.addColorStop(0, '#2a2622'); gradient.addColorStop(1, 'rgba(40,36,32,0)');
      ctx.fillStyle = gradient; ctx.beginPath(); ctx.arc(cx + 2, cy + 2, S * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1e1b18'; ctx.beginPath(); ctx.ellipse(cx + S * 0.12, cy + S * 0.12, S * 0.2, S * 0.14, 0.4, 0, Math.PI * 2); ctx.fill();
      house(ctx, cx - S * 0.18, cy + S * 0.05, S * 0.2, S * 0.14, '#5a4a3c', true);
      ctx.strokeStyle = '#7a5532'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx - S * 0.12, cy - S * 0.05); ctx.lineTo(cx, cy - S * 0.3); ctx.lineTo(cx + S * 0.12, cy - S * 0.05); ctx.stroke();
      ctx.fillStyle = '#3a3a3a'; ctx.beginPath(); ctx.arc(cx, cy - S * 0.3, 2.4, 0, Math.PI * 2); ctx.fill();
    } else if (ind.type === 'steelmill') {
      ctx.fillStyle = 'rgba(60,55,50,0.45)'; ctx.fillRect(cx - S * 0.45, cy - S * 0.4, S * 0.9, S * 0.8);
      house(ctx, cx - S * 0.08, cy + S * 0.05, S * 0.62, S * 0.3, '#7d3b2b', true);
      house(ctx, cx + S * 0.2, cy - S * 0.22, S * 0.3, S * 0.16, '#5c5f63', true);
      for (const ox of [-0.28, -0.08, 0.12]) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(cx + ox * S + 2, cy - S * 0.2 + 2, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#4a3a32'; ctx.beginPath(); ctx.arc(cx + ox * S, cy - S * 0.2, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1b1715'; ctx.beginPath(); ctx.arc(cx + ox * S, cy - S * 0.2, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    } else paintIndustry(ctx, ind, cx, cy, S, rng);
  }
}
