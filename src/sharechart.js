// One chart for the Stock market: each railroad's total share value since the start of the game.
// Each line wears its company's hue (as on the map), in shades validated for the cream paper.
import { marketHistory } from './stocks.js';
import { rivalOf } from './game.js';
import { sayDate, say, sayHTML } from './lang/index.js';
import { esc, formatMoney } from './format.js';
import { YOU } from './world.js';

// map colour → chart shade (deeper, more saturated: readable on paper, told apart under colour blindness)
const SHADES = { 0xc9a24a: '#a0700f', 0x2f5fa8: '#2563c2', 0x8a3a8a: '#a1348f', 0x2f8a6a: '#0f9460' };
const PLAYER = 0xc9a24a;
const H = 230, T = 12, B = 26; // plot margins (left: for the axis's amounts; right: for the end labels)

// a round axis maximum, four steps of 1, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 × 10^n
function niceMax(value) {
  const step = value / 4, pow = 10 ** Math.floor(Math.log10(step || 1));
  const nice = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(mult => mult * pow >= step) * pow;
  return nice * 4;
}

// The names at the line ends ({ x, y, name }), apart: each nudged down from under those above it that it would touch, but
// none below the axis (`floor`): there they are nudged up. One whose line ended elsewhere stays there.
const NAME_HEIGHT = 13, LETTER = 5.5; // (about: a name's height, and the width of a letter)
export function namesApart(ends, floor) {
  const names = ends.map(end => ({ ...end, right: end.x + (end.name.length + 3) * LETTER })).sort((a, b) => a.y - b.y); // (+ 3: its dot, and a † after it)
  const touch = (a, b) => a !== b && a.x < b.right && b.x < a.right;
  names.forEach((name, i) => { for (const above of names.slice(0, i)) if (touch(name, above)) name.y = Math.max(name.y, above.y + NAME_HEIGHT); });
  for (const [i, name] of [...names.entries()].reverse()) name.y = Math.min(name.y, floor, ...names.slice(i + 1).filter(below => touch(name, below)).map(below => below.y - NAME_HEIGHT));
  return names;
}

// width: the room it has, in CSS pixels, so its text is drawn at full size on any screen
export function shareChartHTML(game, currency = '$', width = 520) {
  const series = marketHistory(game).map(line => {
    const rival = line.owner === YOU ? null : rivalOf(game, line.owner);
    return { ...line, color: SHADES[rival ? rival.color : PLAYER] ?? '#555', active: !rival || rival.active, dissolved: !!rival?.dissolved };
  });
  if (!series.length || Math.max(...series.map(line => line.values.length)) < 2) return `<p class="muted chart-empty">${sayHTML('chart.empty')}</p>`;
  const start = Math.min(...series.map(line => line.from)), end = Math.max(...series.map(line => line.from + line.values.length - 1));
  const top = niceMax(Math.max(...series.flatMap(line => line.values)));
  const short = value => say('chart.short', { value, currency }), grid = [1, 2, 3, 4].map(i => (top * i) / 4);
  const W = Math.max(280, Math.round(width)), R = W < 420 ? 76 : 92, L = Math.max(48, 6 * Math.max(...grid.map(value => short(value).length)) + 8);
  const x = month => L + ((month - start) / Math.max(1, end - start)) * (W - L - R);
  const y = value => T + (1 - value / top) * (H - T - B);
  const year = month => Math.floor(month / 12);
  // year ticks, at most about seven
  const years = year(end) - year(start);
  const every = [1, 2, 5, 10, 20, 25, 50].find(step => years / step <= 7) ?? 100;
  const ticks = [];
  for (let yy = Math.ceil(year(start) / every) * every; yy * 12 <= end; yy += every) if (yy * 12 >= start) ticks.push(yy * 12);
  const path = line => line.values.map((value, i) => `${i ? 'L' : 'M'}${x(line.from + i).toFixed(1)} ${y(value).toFixed(1)}`).join('');
  // a name at each line's end
  const firstWord = name => name.split(/\s|&/)[0];
  const ends = namesApart(series.map(line => ({ line, name: firstWord(line.name), y: y(line.values.at(-1)), x: x(line.from + line.values.length - 1) })), y(0));
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${sayHTML('chart.label', { year: year(start) })}">
    ${grid.map(value => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(value)}" y2="${y(value)}"/><text class="axis" x="${L - 6}" y="${y(value) + 4}" text-anchor="end">${esc(short(value))}</text>`).join('')}
    <line class="base" x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}"/>
    ${ticks.map(month => `<text class="axis" x="${x(month)}" y="${H - 8}" text-anchor="middle">${year(month)}</text>`).join('')}
    ${series.map(line => `<path class="series" d="${path(line)}" stroke="${line.color}"/>`).join('')}
    ${ends.map(end => `<circle cx="${end.x}" cy="${y(end.line.values.at(-1))}" r="3" fill="${end.line.color}" stroke="#f4ecd7" stroke-width="1.5"/><text class="end" x="${end.x + 6}" y="${end.y + 4}">${esc(end.name)}${end.line.active ? '' : ' †'}</text>`).join('')}
    <line class="cross" x1="0" x2="0" y1="${T}" y2="${H - B}" visibility="hidden"/>
    <g class="dots"></g>
    <rect class="hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/>
  </svg>`;
  const legend = series.map(line => `<span class="legend-item"><i style="background:${line.color}"></i>${esc(line.name)}${line.active ? '' : line.dissolved ? ` <small>${sayHTML('chart.dissolved')}</small>` : ` <small>${sayHTML('chart.takenOver')}</small>`}</span>`).join('');
  const data = JSON.stringify({ start, end, top, L, R, T, B, W, H, series: series.map(line => ({ name: line.name, color: line.color, from: line.from, values: line.values.map(Math.round) })) });
  return `<figure class="share-chart" data-chart='${esc(data)}'>
    <figcaption><b>${sayHTML('chart.title')}</b> <small>${sayHTML('chart.about')}</small></figcaption>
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
