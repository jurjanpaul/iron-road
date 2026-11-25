// One chart for the Stock market: each railroad's total share value since the start of the game.
// Each line wears its company's hue (as on the map), in shades validated for the cream paper.
import { marketHistory } from './stocks.js';
import { MONTHS } from './game.js';
import { companyLink } from './ui/common.js';

// map colour → chart shade (deeper, more saturated: readable on paper, told apart under colour blindness)
const SHADES = { 0xc9a24a: '#a0700f', 0x2f5fa8: '#2563c2', 0x8a3a8a: '#a1348f', 0x2f8a6a: '#0f9460' };
const PLAYER = 0xc9a24a;
const H = 230, L = 48, T = 12, B = 26; // plot margins: room for axis labels (right: for the end labels)

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const short = v => (v >= 1e9 ? `${+(v / 1e9).toFixed(1)}B` : v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}K` : `${Math.round(v)}`);
// a round axis maximum, four steps of 1, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 × 10^n
function niceMax(v) {
  const step = v / 4, p = 10 ** Math.floor(Math.log10(step || 1));
  const n = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(k => k * p >= step) * p;
  return n * 4;
}

// width: the room it has, in CSS pixels, so its text is drawn at full size on any screen
export function shareChartHTML(game, currency = '$', width = 520) {
  const W = Math.max(280, Math.round(width)), R = W < 420 ? 76 : 92;
  const series = marketHistory(game).map(s => {
    const r = s.owner === 0 ? null : game.rivals[s.owner - 1];
    return { ...s, color: SHADES[r ? r.color : PLAYER] ?? '#555', active: !r || r.active };
  });
  if (!series.length || Math.max(...series.map(s => s.values.length)) < 2) return '<p class="muted chart-empty">The chart of share values starts after the first month.</p>';
  const start = Math.min(...series.map(s => s.from)), end = Math.max(...series.map(s => s.from + s.values.length - 1));
  const top = niceMax(Math.max(...series.flatMap(s => s.values)));
  const x = m => L + ((m - start) / Math.max(1, end - start)) * (W - L - R);
  const y = v => T + (1 - v / top) * (H - T - B);
  const year = m => Math.floor(m / 12);
  // year ticks, at most about seven
  const years = year(end) - year(start);
  const every = [1, 2, 5, 10, 20, 25, 50].find(k => years / k <= 7) ?? 100;
  const ticks = [];
  for (let yy = Math.ceil(year(start) / every) * every; yy * 12 <= end; yy += every) if (yy * 12 >= start) ticks.push(yy * 12);
  const grid = [1, 2, 3, 4].map(i => (top * i) / 4);
  const path = s => s.values.map((v, i) => `${i ? 'L' : 'M'}${x(s.from + i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  // names at the line ends, nudged apart so they never overlap
  const ends = series.map(s => ({ s, y: y(s.values.at(-1)), x: x(s.from + s.values.length - 1) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 13);
  const firstWord = n => n.split(/\s|&/)[0];
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Total share value per railroad since ${year(start)}">
    ${grid.map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${currency}${short(v)}</text>`).join('')}
    <line class="base" x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}"/>
    ${ticks.map(m => `<text class="axis" x="${x(m)}" y="${H - 8}" text-anchor="middle">${year(m)}</text>`).join('')}
    ${series.map(s => `<path class="series" d="${path(s)}" stroke="${s.color}"/>`).join('')}
    ${ends.map(e => `<circle cx="${e.x}" cy="${y(e.s.values.at(-1))}" r="3" fill="${e.s.color}" stroke="#f4ecd7" stroke-width="1.5"/><text class="end" x="${e.x + 6}" y="${e.y + 4}">${esc(firstWord(e.s.name))}${e.s.active ? '' : ' †'}</text>`).join('')}
    <line class="cross" x1="0" x2="0" y1="${T}" y2="${H - B}" visibility="hidden"/>
    <g class="dots"></g>
    <rect class="hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/>
  </svg>`;
  const legend = series.map(s => `<span class="legend-item"><i style="background:${s.color}"></i>${companyLink(game, s.owner, s.name)}${s.active ? '' : ' <small>(taken over)</small>'}</span>`).join('');
  const data = JSON.stringify({ start, end, top, L, R, T, B, W, H, series: series.map(s => ({ name: s.name, color: s.color, from: s.from, values: s.values.map(Math.round) })) });
  return `<figure class="share-chart" data-chart='${esc(data)}'>
    <figcaption><b>Total share value</b> <small>price × shares, month by month</small></figcaption>
    <div class="legend">${legend}</div>
    <div class="plot">${svg}</div><div class="readout" aria-live="polite"></div></figure>`;
}

// The hover read-out: a crosshair, a dot on each line, and each railroad's value that month.
export function wireShareChart(root, currency = '$') {
  const fig = root.querySelector('.share-chart');
  if (!fig) return;
  const d = JSON.parse(fig.dataset.chart);
  const svg = fig.querySelector('svg'), out = fig.querySelector('.readout'), cross = svg.querySelector('.cross'), dots = svg.querySelector('.dots');
  const money = v => `${currency}${Math.round(v).toLocaleString('en-US')}`;
  // the values for one month, below the plot (never covering a line); the latest month by default
  const read = m => {
    const at = d.series.map(s => ({ s, v: s.values[m - s.from] })).filter(a => a.v != null).sort((a, b) => b.v - a.v);
    out.innerHTML = `<b>${MONTHS[((m % 12) + 12) % 12]} ${Math.floor(m / 12)}</b>${at.map(a => `<span><i style="background:${a.s.color}"></i>${esc(a.s.name)} <em>${money(a.v)}</em></span>`).join('')}`;
    return at;
  };
  const show = e => {
    const box = svg.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * d.W;
    const m = Math.min(d.end, Math.max(d.start, Math.round(d.start + ((px - d.L) / (d.W - d.L - d.R)) * Math.max(1, d.end - d.start))));
    const mx = d.L + ((m - d.start) / Math.max(1, d.end - d.start)) * (d.W - d.L - d.R);
    const at = read(m);
    cross.setAttribute('x1', mx); cross.setAttribute('x2', mx); cross.setAttribute('visibility', 'visible');
    dots.innerHTML = at.map(a => `<circle cx="${mx}" cy="${d.T + (1 - a.v / d.top) * (d.H - d.T - d.B)}" r="4" fill="${a.s.color}" stroke="#f4ecd7" stroke-width="2"/>`).join('');
  };
  const hide = () => { read(d.end); cross.setAttribute('visibility', 'hidden'); dots.innerHTML = ''; };
  hide();
  const hit = svg.querySelector('.hit');
  hit.addEventListener('pointermove', show);
  hit.addEventListener('pointerdown', show);
  hit.addEventListener('pointerleave', hide);
}
