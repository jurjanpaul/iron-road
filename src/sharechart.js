// One chart for the Stock market: each railroad's total share value since the start of the game.
// Each line wears its company's hue (as on the map), in shades validated for the cream paper.
import { marketHistory } from './stocks.js';
import { rivalOf } from './game.js';
import { sayDate } from './lang/index.js';
import { esc, formatMoney } from './format.js';
import { YOU } from './world.js';

// map colour → chart shade (deeper, more saturated: readable on paper, told apart under colour blindness)
const SHADES = { 0xc9a24a: '#a0700f', 0x2f5fa8: '#2563c2', 0x8a3a8a: '#a1348f', 0x2f8a6a: '#0f9460' };
const PLAYER = 0xc9a24a;
const H = 230, L = 48, T = 12, B = 26; // plot margins: room for axis labels (right: for the end labels)

const short = value => (value >= 1e9 ? `${+(value / 1e9).toFixed(1)}B` : value >= 1e6 ? `${+(value / 1e6).toFixed(1)}M` : value >= 1e3 ? `${Math.round(value / 1e3)}K` : `${Math.round(value)}`);
// a round axis maximum, four steps of 1, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 × 10^n
function niceMax(value) {
  const step = value / 4, pow = 10 ** Math.floor(Math.log10(step || 1));
  const nice = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(mult => mult * pow >= step) * pow;
  return nice * 4;
}

// width: the room it has, in CSS pixels, so its text is drawn at full size on any screen
export function shareChartHTML(game, currency = '$', width = 520) {
  const W = Math.max(280, Math.round(width)), R = W < 420 ? 76 : 92;
  const series = marketHistory(game).map(line => {
    const rival = line.owner === YOU ? null : rivalOf(game, line.owner);
    return { ...line, color: SHADES[rival ? rival.color : PLAYER] ?? '#555', active: !rival || rival.active, dissolved: !!rival?.dissolved };
  });
  if (!series.length || Math.max(...series.map(line => line.values.length)) < 2) return '<p class="muted chart-empty">The chart of share values starts after the first month.</p>';
  const start = Math.min(...series.map(line => line.from)), end = Math.max(...series.map(line => line.from + line.values.length - 1));
  const top = niceMax(Math.max(...series.flatMap(line => line.values)));
  const x = month => L + ((month - start) / Math.max(1, end - start)) * (W - L - R);
  const y = value => T + (1 - value / top) * (H - T - B);
  const year = month => Math.floor(month / 12);
  // year ticks, at most about seven
  const years = year(end) - year(start);
  const every = [1, 2, 5, 10, 20, 25, 50].find(step => years / step <= 7) ?? 100;
  const ticks = [];
  for (let yy = Math.ceil(year(start) / every) * every; yy * 12 <= end; yy += every) if (yy * 12 >= start) ticks.push(yy * 12);
  const grid = [1, 2, 3, 4].map(i => (top * i) / 4);
  const path = line => line.values.map((value, i) => `${i ? 'L' : 'M'}${x(line.from + i).toFixed(1)} ${y(value).toFixed(1)}`).join('');
  // names at the line ends, nudged apart so they never overlap
  const ends = series.map(line => ({ line, y: y(line.values.at(-1)), x: x(line.from + line.values.length - 1) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 13);
  const firstWord = name => name.split(/\s|&/)[0];
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Total share value per railroad since ${year(start)}">
    ${grid.map(value => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(value)}" y2="${y(value)}"/><text class="axis" x="${L - 6}" y="${y(value) + 4}" text-anchor="end">${currency}${short(value)}</text>`).join('')}
    <line class="base" x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}"/>
    ${ticks.map(month => `<text class="axis" x="${x(month)}" y="${H - 8}" text-anchor="middle">${year(month)}</text>`).join('')}
    ${series.map(line => `<path class="series" d="${path(line)}" stroke="${line.color}"/>`).join('')}
    ${ends.map(end => `<circle cx="${end.x}" cy="${y(end.line.values.at(-1))}" r="3" fill="${end.line.color}" stroke="#f4ecd7" stroke-width="1.5"/><text class="end" x="${end.x + 6}" y="${end.y + 4}">${esc(firstWord(end.line.name))}${end.line.active ? '' : ' †'}</text>`).join('')}
    <line class="cross" x1="0" x2="0" y1="${T}" y2="${H - B}" visibility="hidden"/>
    <g class="dots"></g>
    <rect class="hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/>
  </svg>`;
  const legend = series.map(line => `<span class="legend-item"><i style="background:${line.color}"></i>${esc(line.name)}${line.active ? '' : line.dissolved ? ' <small>(dissolved)</small>' : ' <small>(taken over)</small>'}</span>`).join('');
  const data = JSON.stringify({ start, end, top, L, R, T, B, W, H, series: series.map(line => ({ name: line.name, color: line.color, from: line.from, values: line.values.map(Math.round) })) });
  return `<figure class="share-chart" data-chart='${esc(data)}'>
    <figcaption><b>Total share value</b> <small>price × shares, month by month</small></figcaption>
    <div class="legend">${legend}</div>
    <div class="plot">${svg}</div><div class="readout" aria-live="polite"></div></figure>`;
}

// The hover read-out: a crosshair, a dot on each line, and each railroad's value that month.
export function wireShareChart(root, currency = '$') {
  const fig = root.querySelector('.share-chart');
  if (!fig) return;
  const data = JSON.parse(fig.dataset.chart);
  const svg = fig.querySelector('svg'), out = fig.querySelector('.readout'), cross = svg.querySelector('.cross'), dots = svg.querySelector('.dots');
  const money = value => formatMoney(value, currency);
  // the values for one month, below the plot (never covering a line); the latest month by default
  const read = month => {
    const points = data.series.map(line => ({ line, value: line.values[month - line.from] })).filter(point => point.value != null).sort((a, b) => b.value - a.value);
    out.innerHTML = `<b>${sayDate({ month: ((month % 12) + 12) % 12, year: Math.floor(month / 12) })}</b>${points.map(point => `<span><i style="background:${point.line.color}"></i>${esc(point.line.name)} <em>${money(point.value)}</em></span>`).join('')}`;
    return points;
  };
  const show = event => {
    const box = svg.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * data.W;
    const month = Math.min(data.end, Math.max(data.start, Math.round(data.start + ((px - data.L) / (data.W - data.L - data.R)) * Math.max(1, data.end - data.start))));
    const mx = data.L + ((month - data.start) / Math.max(1, data.end - data.start)) * (data.W - data.L - data.R);
    const points = read(month);
    cross.setAttribute('x1', mx); cross.setAttribute('x2', mx); cross.setAttribute('visibility', 'visible');
    dots.innerHTML = points.map(point => `<circle cx="${mx}" cy="${data.T + (1 - point.value / data.top) * (data.H - data.T - data.B)}" r="4" fill="${point.line.color}" stroke="#f4ecd7" stroke-width="2"/>`).join('');
  };
  const hide = () => { read(data.end); cross.setAttribute('visibility', 'hidden'); dots.innerHTML = ''; };
  hide();
  const hit = svg.querySelector('.hit');
  hit.addEventListener('pointermove', show);
  hit.addEventListener('pointerdown', show);
  hit.addEventListener('pointerleave', hide);
}
