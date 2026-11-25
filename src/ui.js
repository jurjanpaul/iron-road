import { findBuildPath, hasTrack } from './track.js';
import { catchment, CARGO, INDUSTRY, LEVEL_OUTPUT, millCapacity } from './economy.js';
import {
  placeStation, layTrack, layStep, tearUp, STATION_TYPES, MONTHS, advance, upgradeStation, nextStationType,
  loadByType, rivalOf, competitorAreaAt, buyImprovement, IMPROVEMENTS, trainMaintenance, trackCost, trainById, retireTrain,
  daysPerSecond, GAME_SPEEDS, mainStation,
} from './game.js';
import { trainArt } from './render/carart.js';
import { T } from './world.js';
import { pickAt } from './pick.js';
import { focusOf } from './focus.js';
import { saveGame } from './save.js';
import { warBan, banEnds } from './rivals.js';
import { controller } from './stocks.js';
import { STORE, savesHTML, wireSaves as wireSaveList } from './saves-ui.js';
import { S } from './render/scene.js';
import { $, hex, money, esc, setCurrency, fillSheet, dialogNote, companyLink } from './ui/common.js';
import { bottomSheet } from './ui/bottom-sheet.js';
import { createMinimap } from './ui/minimap.js';
import { createNews } from './ui/news.js';
import { openFinances as showFinances } from './ui/finances.js';
import { openTrainDialog as showTrainDialog } from './ui/train-dialog.js';

// drawn, not typed: iOS shows the ❚❚ and ▶ characters as emoji
const icon = d => `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
const SPEED_ICONS = [icon('M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z'), icon('M4 2.2 13.5 8 4 13.8z'), icon('M1 2.5 8 8 1 13.5zM8 2.5 15 8 8 13.5z')];
const TERRAIN_NAME = { [T.OCEAN]: 'Ocean', [T.LAKE]: 'Lake', [T.CLEAR]: 'Farmland', [T.WOODS]: 'Woods', [T.HILLS]: 'Hills', [T.MOUNTAINS]: 'Mountains' };
const LEVEL_NAME = ['', 'small', 'growing', 'large', 'booming'];
const NUMPAD = { Numpad8: 0, Numpad9: 1, Numpad6: 2, Numpad3: 3, Numpad2: 4, Numpad1: 5, Numpad4: 6, Numpad7: 7 };

const ICON = {
  inspect: '<svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="6"/><path d="M14.5 14.5 20 20"/></svg>',
  track: '<svg viewBox="0 0 24 24"><path d="M8 3 6 21M16 3l2 18M6 6h12M5.6 10h12.8M5.2 14h13.6M4.8 18h14.4"/></svg>',
  depot: '<svg viewBox="0 0 24 24"><path d="M3 10 12 4l9 6M5 9v10h14V9M3 19h18M9 19v-5h6v5M8 11h2M14 11h2"/></svg>',
  terminal: '<svg viewBox="0 0 24 24"><path d="M2 11h20M4 11v9h16v-9M12 3a4 4 0 0 1 4 4v4H8V7a4 4 0 0 1 4-4ZM12 5v2M8 20v-5M12 20v-5M16 20v-5"/></svg>',
  remove: '<svg viewBox="0 0 24 24"><path d="M5 19 14 10M12 4l8 8M14 4c3 0 6 3 6 6"/></svg>',
  train: '<svg viewBox="0 0 24 24"><path d="M3 16h15l3-3v-3h-5V6H7v4H3zM9 6V4M5 19a1.5 1.5 0 1 0 0-.1M11 19a1.5 1.5 0 1 0 0-.1M17 19a1.5 1.5 0 1 0 0-.1M16 10V8"/></svg>',
};
const TOOLS = [
  ['inspect', 'Survey', 'I'], ['track', 'Lay Track', 'T'], ['depot', 'Station', 'S'],
  ['remove', 'Remove Track', 'R'], ['train', 'Buy Train', 'B'],
];


export function createUI({ game, scene, terrain, onNewMap, onLoad }) {
  setCurrency(game.scenario.currency);
  const ac = new AbortController();
  const sig = { signal: ac.signal };
  const st = { tool: 'inspect', railhead: null, pending: null, speedIdx: 1, selected: null, modalOpen: false, lastTile: null, seenNews: game.news.length, refresh: 0, dirty: true };
  // what the dialogs in ./ui/ need from the panel (all function declarations, so usable from here on)
  const ui = { game, openModal, closeModal, toast, renderLedger, select, setTool, linkPlaces };
  const { openNewsLog, gazette, annualReport, addTicker } = createNews(ui);
  const openFinances = tab => showFinances(ui, tab);
  const openTrainDialog = existing => showTrainDialog(ui, existing);

  // ---------- toolbar ----------
  const toolsEl = $('#tools');
  toolsEl.innerHTML = TOOLS.map(([id, label, key]) =>
    `<button class="tool" data-tool="${id}" title="${label} (${key})">${ICON[id]}<span>${label}</span><kbd>${key}</kbd></button>`).join('');
  toolsEl.addEventListener('click', e => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); }, sig);

  $('#speed').innerHTML = ['Pause', 'Play', 'Fast'].map((n, i) =>
    `<button data-speed="${i}" title="${n}" aria-label="${n}">${SPEED_ICONS[i]}</button>`).join('');
  $('#speed').addEventListener('click', e => { const b = e.target.closest('[data-speed]'); if (b) setSpeed(+b.dataset.speed); }, sig);
  $('#zoom-in').onclick = () => scene.zoomBy(1.4);
  $('#zoom-out').onclick = () => scene.zoomBy(1 / 1.4);
  $('#finance-btn').onclick = () => openFinances();
  const sheet = bottomSheet(ac.signal);
  $('#modal').addEventListener('click', e => {
    const link = e.target.closest('.news-log [data-report]');
    if (!link) return;
    const rep = game.reports.find(r => String(r.year) === link.dataset.report);
    if (rep) annualReport(rep, { back: openNewsLog });
  }, sig);
  $('#date').onclick = openNewsLog;
  $('#news-btn').onclick = openNewsLog;
  $('#trains-btn').onclick = () => openTrainList();
  $('#focus').onclick = () => {
    sheet.open(); $('#side .scroll').scrollTop = 0;
    const t = st.selected?.kind === 'train' && trainById(game, st.selected.id);
    if (t) follow(t); // a train in focus: follow it (again)
  };
  $('#drawer-toggle').onclick = () => sheet.toggle();

  function setSpeed(i) {
    st.speedIdx = i;
    document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.speed === i));
  }
  setSpeed(Math.min(game.view?.speed ?? st.speedIdx, GAME_SPEEDS - 1)); // a loaded game resumes at the speed it was saved at

  function setTool(tool) {
    if (tool === 'train') { openTrainDialog(); return; }
    st.tool = tool; st.pending = null;
    if (tool !== 'track') { st.railhead = null; scene.setRailhead(null); }
    scene.setPreview(null); scene.setCatchment(null);
    document.querySelectorAll('.tool').forEach(b => b.classList.toggle('on', b.dataset.tool === tool));
    document.body.dataset.tool = tool;
    st.dirty = true;
  }

  // ---------- toasts ----------
  let toastTimer;
  function toast(msg, kind = '') {
    const el = $('#toast');
    el.textContent = msg; el.className = `show ${kind}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.className = ''), 2600);
  }

  // ---------- map interaction ----------
  const sameTile = (a, b) => a && b && a.x === b.x && a.y === b.y;

  function previewTrack(t) {
    if (!st.railhead || !t || sameTile(t, st.railhead)) { scene.setPreview(null); st.preview = null; return; }
    // your own track is followed where it helps; new track forks off it smoothly
    const path = findBuildPath(game.world, st.railhead, t, 0, { reuse: true });
    const w = game.world;
    st.preview = path ? {
      path, target: t, cost: trackCost(game, path), affordable: trackCost(game, path) <= game.cash,
      fresh: path.dirs.map((d, i) => { const [x, y] = path.tiles[i]; return !(w.track[y * w.w + x] & (1 << d)); }),
    } : null;
    scene.setPreview(st.preview);
  }

  function stationCheck(t) {
    const { world } = game;
    const i = t.y * world.w + t.x;
    if ([T.OCEAN, T.LAKE].includes(world.terrain[i])) return 'Cannot build on water';
    if (world.industryAt[i] >= 0) return 'An industry occupies this site';
    if (game.stations.length && !hasTrack(world, t.x, t.y)) return 'Stations must be built on your track';
    const theirs = competitorAreaAt(game, t.x, t.y, 0);
    if (theirs) return `Inside the area of ${theirs.name}, a competitor’s station`;
    if (game.stations.some(s => Math.max(Math.abs(s.x - t.x), Math.abs(s.y - t.y)) < 3)) return 'Too close to another station';
    const spec = STATION_TYPES[st.tool] ?? STATION_TYPES.depot;
    if (spec.cost > game.cash) return `Not enough cash: a ${spec.name} costs ${money(spec.cost)}, you have ${money(game.cash)}`;
    return null;
  }

  function hover(t) {
    if (sameTile(t, st.lastTile)) return;
    st.lastTile = t;
    scene.setHover(t);
    if (st.tool === 'track') previewTrack(t);
    if (STATION_TYPES[st.tool] && t) scene.setCatchment({ ...t, r: STATION_TYPES[st.tool].radius, ok: !stationCheck(t) });
    st.dirty = true;
  }

  function click(t, pointerType) {
    st.following = null; // a tap on the map stops following (a tap on the train itself follows it again)
    const touch = pointerType !== 'mouse';
    const confirmFirst = touch && !sameTile(st.pending, t);
    if (st.tool === 'inspect') return inspect(t);
    if (st.tool === 'track') {
      if (!st.railhead) {
        if (hasTrack(game.world, t.x, t.y)) { st.railhead = t; scene.setRailhead(t); st.dirty = true; return; }
        return toast(game.stations.length ? 'Start from one of your stations or your existing line' : 'Build your first station in a town, then lay track from it', 'warn');
      }
      if (sameTile(t, st.railhead)) return;
      previewTrack(t);
      if (!st.preview) return toast('No buildable route there — remember trains need gentle curves to join a line', 'warn');
      if (!st.preview.affordable) return toast(`Not enough cash: this track costs ${money(st.preview.cost)}, you have ${money(game.cash)}`, 'warn');
      if (!st.preview.path.cost) { // all along existing track: just carry on from there
        st.railhead = t; scene.setRailhead(t); st.pending = null; scene.setPreview(null); st.preview = null; st.dirty = true;
        return toast('Already connected: carry on from here');
      }
      if (confirmFirst) { st.pending = t; scene.setHover(t); return toast(`Tap again to build for ${money(trackCost(game, st.preview.path))}`); }
      const r = layTrack(game, st.preview.path);
      if (!r.ok) return toast(r.error, 'warn');
      st.railhead = r.railhead; scene.setRailhead(r.railhead); st.pending = null;
      scene.setPreview(null); scene.redrawTrack();
      toast(r.rateWar ? `Track laid into a competitor’s station — a rate war begins` : `Track laid — ${money(trackCost(game, st.preview.path))}`);
      st.preview = null; st.dirty = true;
      return;
    }
    if (STATION_TYPES[st.tool]) {
      scene.setCatchment({ ...t, r: STATION_TYPES[st.tool].radius, ok: !stationCheck(t) });
      const why = stationCheck(t);
      if (why) { st.lastTile = t; st.pending = null; st.dirty = true; return toast(why, 'warn'); }
      if (confirmFirst) { st.pending = t; st.lastTile = t; st.dirty = true; return toast(`Tap again to build a ${STATION_TYPES[st.tool].name} for ${money(STATION_TYPES[st.tool].cost)}`); }
      const first = game.stations.length === 0;
      const r = placeStation(game, t.x, t.y);
      if (!r.ok) return toast(r.error, 'warn');
      scene.redrawStations(); scene.setCatchment(null);
      toast(`${r.station.name} depot opened`);
      select({ kind: 'station', id: r.station.id });
      // the first station: on to laying track from it; any later one: back to Survey, with the station in focus
      if (first) { setTool('track'); st.railhead = t; scene.setRailhead(t); toast('Now lay track from your new station to the next town'); }
      else setTool('inspect');
      st.pending = null;
      return;
    }
    if (st.tool === 'remove') {
      if (confirmFirst && hasTrack(game.world, t.x, t.y)) { st.pending = t; scene.setHover(t); return toast('Tap again to tear up this track'); }
      const r = tearUp(game, t.x, t.y);
      if (!r.ok) return toast(r.error, 'warn');
      scene.redrawTrack(); st.pending = null;
    }
  }

  const trainAt = (x, y) => game.trains.find(tr => { const h = scene.trainHead(tr.id); return h && Math.floor(h.x / S) === x && Math.floor(h.y / S) === y; })?.id ?? null;
  function inspect(t) {
    const pick = pickAt(game, t.x, t.y, trainAt);
    if (pick.kind === 'industry') { const ind = game.world.industries[pick.id]; return select({ kind: 'tile', x: ind.x, y: ind.y }); }
    select(pick);
  }

  function select(sel) {
    st.selected = sel;
    // a train in focus is always followed (until the map is dragged or clicked); anything else, not
    const train = sel?.kind === 'train' && trainById(game, sel.id);
    if (train) follow(train); else st.following = null;
    scene.setSelectedStation(sel?.kind === 'station' ? game.stations[sel.id] : null);
    st.dirty = true;
    if (st.tool === 'inspect') sheet.open();
    $('#side .scroll').scrollTop = 0; // the focused item's details begin at the top of the panel
  }

  scene.on('hover', hover);
  scene.on('click', click);
  scene.on('rightClick', () => cancel());

  function cancel() {
    st.pending = null; st.railhead = null; st.preview = null;
    scene.setRailhead(null); scene.setPreview(null); scene.setCatchment(null);
    st.dirty = true;
  }

  window.addEventListener('keydown', e => {
    if (e.target.closest('input, textarea') || st.modalOpen) { if (e.key === 'Escape' && st.modalOpen) closeModal(); return; }
    if (e.code in NUMPAD && st.tool === 'track' && st.railhead) {
      const r = layStep(game, st.railhead, NUMPAD[e.code]);
      if (!r.ok) return toast(r.error, 'warn');
      st.railhead = r.railhead; scene.setRailhead(r.railhead); scene.redrawTrack(); previewTrack(null);
      return;
    }
    const k = e.key.toLowerCase();
    const tool = TOOLS.find(([, , key]) => key.toLowerCase() === k);
    if (tool) return setTool(tool[0]);
    if (e.key === ' ') { e.preventDefault(); setSpeed(st.speedIdx === 0 ? (st.lastSpeed ?? 2) : (st.lastSpeed = st.speedIdx, 0)); }
    if (k === 'f') return openFinances();
    if (k === 'g') return openGameMenu();
    if (k === 'd') return setTool('depot');
    if (e.key === 'Escape') cancel();
    if (e.key === '+' || e.key === '=') scene.zoomBy(1.3);
    if (e.key === '-') scene.zoomBy(1 / 1.3);
  }, sig);

  // ---------- side panels ----------
  const chips = (obj, unit = '') => Object.entries(obj).map(([k, v]) =>
    `<span class="chip" style="--c:#${CARGO[k].color.toString(16).padStart(6, '0')}">${CARGO[k].name}${v != null ? ` <b>${v}${unit}</b>` : ''}</span>`).join('') || '<span class="muted">nothing</span>';
  const fmtRate = v => (Math.round(v * 10) / 10).toFixed(1);

  function stationHTML(s) {
    const supply = Object.fromEntries(Object.entries(s.supply).map(([k, v]) => [k, fmtRate(v)]));
    const waiting = Object.entries(s.waiting).filter(([, v]) => v > 0).map(([k, v]) =>
      `<div class="bar"><span>${CARGO[k].name}</span><i style="--w:${Math.min(100, (v / 16) * 100)}%;--c:#${CARGO[k].color.toString(16).padStart(6, '0')}"></i><b>${Math.floor(v)}</b></div>`).join('');
    const calling = game.trains.filter(t => t.stops.includes(s.id));
    const next = nextStationType(s);
    const upCost = next && STATION_TYPES[next].cost - STATION_TYPES[s.type].cost;
    const upgrade = next
      ? `<button class="btn small" data-upgrade="${s.id}" ${upCost > game.cash ? 'disabled' : ''}>Upgrade to ${STATION_TYPES[next].name} · ${money(upCost)}</button>${upCost > game.cash ? '<small class="warn-note">Not enough cash</small>' : ''}<small class="muted"> reaches ${STATION_TYPES[next].radius * 2 + 1}×${STATION_TYPES[next].radius * 2 + 1}</small>`
      : '';
    const war = game.rateWars.find(w => w.stations.includes(s.id));
    if (s.owner) {
      const r = rivalOf(game, s.owner);
      return `<h2>${esc(s.name)}</h2><p class="sub">${STATION_TYPES[s.type].name} of <span class="co" style="--c:${hex(r.color)}"><i class="co-dot"></i>${companyLink(game, s.owner, r.name)}</span> · opened ${s.built}</p>
        ${war ? rateWarHTML(war) : ''}
        <h4>Supplies (carloads / month)</h4><div class="chips">${chips(supply)}</div>
        <h4>Accepts</h4><div class="chips">${chips(Object.fromEntries([...s.demand].map(k => [k, null])))}</div>
        ${controller(r.stock) === '0' ? earnedHTML(s) : ''}
        <p class="muted">${companyLink(game, s.owner, r.name)}'s trains run unseen. ${warBan(game, s, 0) ? `Having lost the rate war over it, you may challenge them here again from ${banEnds(warBan(game, s, 0))}.` : 'Lay your track into this station to challenge them to a rate war for it.'}</p>`;
    }
    return `<h2>${esc(s.name)}</h2><p class="sub">${STATION_TYPES[s.type].name} · opened ${s.built}</p>${upgrade}${war ? rateWarHTML(war) : ''}
      <h4>Supplies (carloads / month)</h4><div class="chips">${chips(supply)}</div>
      <h4>Accepts</h4><div class="chips">${chips(Object.fromEntries([...s.demand].map(k => [k, null])))}</div>
      <h4>Waiting on the platform</h4>${waiting || '<p class="muted">Nothing waiting yet</p>'}
      <h4>Trains calling</h4>${calling.map(t => `<div class="calling"><button class="link" data-train="${t.id}">${esc(t.name)}</button><p class="route-line">${routeLine(t, s.id)}</p></div>`).join('') || '<p class="muted">None — buy a train to serve this station.</p>'}
      ${earnedHTML(s)}
      <h4>Improvements</h4><div class="imps">${Object.entries(IMPROVEMENTS).map(([id, imp]) => s.improvements.includes(id)
        ? `<div class="imp owned" title="${esc(imp.desc)}"><b>✓ ${imp.name}</b><small>${esc(imp.desc)}</small></div>`
        : `<button class="imp" data-imp="${id}" data-st="${s.id}" ${imp.cost > game.cash ? 'disabled' : ''}><b>${imp.name}</b><span>${money(imp.cost)}${imp.cost > game.cash ? ' · not enough cash' : ''}</span><small>${esc(imp.desc)}</small></button>`).join('')}</div>`;
  }

  // what a station has earned its railroad: half of each fare picked up there, half of each delivered (yours,
  // or a railroad you control)
  const earnedHTML = s => `<h4>Earned so far</h4><p class="earned">${money(s.earned ?? 0)}</p>`;

  function rateWarHTML(w) {
    const side = k => { const o = w.owners[k]; return { owner: o, name: o === 0 ? game.company : rivalOf(game, o).name, color: o === 0 ? '#c9a24a' : hex(rivalOf(game, o).color), score: w.score[k] }; };
    const [a, b] = [side(0), side(1)];
    const total = Math.max(1, a.score + b.score);
    return `<div class="war"><h4>Rate war for ${esc(game.world.cities[w.city].name)} <small class="h4note">month ${w.months} of 12</small></h4>
      <div class="war-bar"><i style="--w:${(100 * a.score) / total}%;--c:${a.color}"></i><i style="--w:${(100 * b.score) / total}%;--c:${b.color}"></i></div>
      <div class="war-names"><span>${companyLink(game, a.owner, a.name)} ${a.score.toFixed(0)}</span><span>${b.score.toFixed(0)} ${companyLink(game, b.owner, b.name)}</span></div>
      ${w.owners.includes(0) ? '<p class="muted">Each month, station size, improvements and loads handled at each side’s station score points; the challenger’s trains may call here and their loads count too. If the challenger wins, this station passes to it. The loser’s line into this station is torn up.</p>' : ''}</div>`;
  }

  // ---------- places: stations and towns named by trains and news are links to them ----------
  const placeLink = s => `<a class="place" data-place="s:${s.id}">${esc(s.name)}</a>`;
  // a train's route, stop by stop: Ash → Birch → Cedar; the station in focus (here) is marked, not a link
  const routeLine = (t, here = null) => t.stops.map(id => (id === here ? `<b class="here">${esc(game.stations[id].name)}</b>` : placeLink(game.stations[id]))).join(' <span class="arrow">→</span> ');
  // names in a news text become links: stations (yours and rivals'), else towns; preferCity for news about a town itself
  function linkPlaces(text, { preferCity = false } = {}) {
    const byName = new Map();
    const add = (name, code) => { if (name && (!byName.has(name) || (preferCity ? code[0] === 'c' : code[0] === 's'))) byName.set(name, code); };
    for (const c of game.world.cities) add(c.name, `c:${c.id}`);
    for (const st of game.stations) add(st.name, `s:${st.id}`);
    // railroads' names too (longer than the towns in them, so matched first): rivals' are links while they have
    // stations; yours is matched only so no town inside it becomes a link
    for (const [owner, name] of [[0, game.company], ...game.rivals.map(r => [r.id, r.name])]) byName.set(name, `k:${owner}`);
    const names = [...byName.keys()].sort((a, b) => b.length - a.length).map(n => esc(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const html = esc(text ?? '');
    if (!names.length) return html;
    const re = new RegExp(`(^|[^\\p{L}])(${names.join('|')})(?![\\p{L}])`, 'gu');
    const unesc = h => h.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
    return html.replace(re, (m, pre, name) => {
      const code = byName.get(unesc(name));
      if (code[0] !== 'k') return `${pre}<a class="place" data-place="${code}">${name}</a>`;
      return pre + (+code.slice(2) !== 0 && mainStation(game, +code.slice(2)) ? `<a class="place co-link" data-company="${code.slice(2)}">${name}</a>` : name);
    });
  }
  // make a place the focus, and bring the map to it
  function focusPlace(code) {
    const [kind, id] = code.split(':');
    if (st.modalOpen) closeModal();
    st.following = null;
    setTool('inspect');
    const at = kind === 's' ? game.stations[+id] : game.world.cities[+id];
    if (!at) return;
    select(kind === 's' ? { kind: 'station', id: at.id } : { kind: 'tile', x: at.x, y: at.y });
    scene.centerOn((at.x + 0.5) * S, (at.y + 0.5) * S, Math.max(scene.view.z, 1.2));
  }

  function trainStatus(t) {
    if (t.stops.length < 2) return '<span class="warn">No route: use “Change route &amp; cars”</span>';
    const at = game.stations[t.stops[t.stopIdx]];
    if (t.state === 'shop') return `Leaving the engine shop at ${placeLink(game.stations[t.builtAt])}`;
    if (t.state === 'loading') return `Loading at ${placeLink(at)}`;
    if (t.state === 'stuck') return `<span class="warn">Cannot reach ${placeLink(game.stations[t.stops[(t.stopIdx + 1) % t.stops.length]])}</span>`;
    return `En route to ${placeLink(game.stations[t.stops[t.nextIdx]])}`;
  }

  function loadHTML(t) {
    const l = loadByType(t);
    const row = (label, full, cars, percent, color) =>
      `<div class="load-row"><span>${label}</span><i style="--w:${percent}%;--c:${color}"></i><b>${full}/${cars} · ${percent}%</b></div>`;
    return `<h4>Load <small class="h4note">${l.full} of ${l.cars} wagons full · ${l.percent}%</small></h4>
      ${l.types.map(x => row(CARGO[x.type].name, x.full, x.cars, x.percent, `#${CARGO[x.type].color.toString(16).padStart(6, '0')}`)).join('')}`;
  }

  function trainHTML(t) {
    const consist = t.cars.map((c, k) => `<span class="car ${t.cargo[k] ? 'full' : ''}" style="--c:#${CARGO[c].color.toString(16).padStart(6, '0')}" title="${CARGO[c].name}${t.cargo[k] ? ' (loaded)' : ''}"></span>`).join('');
    const route = t.stops.map((id, k) => `<li class="${k === t.stopIdx ? 'here' : ''}">${placeLink(game.stations[id])}</li>`).join('');
    return `<h2>${esc(t.name)}</h2>${t.stops.length ? `<p class="route-line">${routeLine(t)}</p>` : ''}<p class="sub">${t.loco.wheels} ${esc(t.loco.name)} · ${t.loco.mph} mph</p>
      <div class="consist"><span class="loco"></span>${consist}</div>
      <p>${trainStatus(t)}</p>
      ${loadHTML(t)}
      <h4>Route</h4><ol class="route">${route}</ol>
      <div class="stats"><div><small>This year</small><b>${money(t.revenueYear)}</b></div><div><small>Lifetime</small><b>${money(t.revenueTotal)}</b></div><div><small>Last trip</small><b>${money(t.lastTrip)}</b></div></div>
      ${maintenanceHTML(t)}
      <div class="row"><button class="btn ghost" data-edit="${t.id}">Change route &amp; cars</button></div>
      <button class="btn ghost danger" data-retire="${t.id}">Retire this train</button>`;
  }

  // the original's train income report: what it earns against what it costs to keep
  function maintenanceHTML(t) {
    const cost = trainMaintenance(game, t), age = game.date.year - t.built;
    const shop = t.stops.some(id => game.stations[id].improvements.some(i => IMPROVEMENTS[i].maintains));
    const last = t.lastYear, net = last && last.revenue - last.maint;
    return `<div class="stats"><div><small>Maintenance a year</small><b>${money(-cost)}</b></div><div><small>Last year, after maintenance</small><b class="${net < 0 ? 'loss' : ''}">${last ? money(net) : '—'}</b></div><div><small>Engine age</small><b>${age} yr${age === 1 ? '' : 's'}</b></div></div>
      ${shop ? '' : '<p class="muted small-note">No stop on its route has an engine or maintenance shop: it pays full maintenance and wears out twice as fast.</p>'}`;
  }

  function industryHTML(ind) {
    const spec = INDUSTRY[ind.type];
    const out = Object.entries(spec.supply).map(([k, v]) => `${(v * LEVEL_OUTPUT[ind.level]).toFixed(1)} carloads of ${CARGO[k].name.toLowerCase()} a month`).join(', ');
    const pips = [1, 2, 3, 4].map(k => `<i class="${k <= ind.level ? 'on' : ''}"></i>`).join('');
    const what = { coalmine: `Produces ${out}. Steel mills buy coal.`, farm: `Produces ${out}. Towns and cities buy livestock.`, steelmill: `Turns coal into steel, which cities buy. With a station covering it, it uses up to ${millCapacity(ind).toFixed(1)} loads a month from coal mines in the same area, and every load of coal delivered by train becomes another load of steel.` }[ind.type];
    const grow = spec.demand.length ? 'Deliver 12 loads of coal by train in a year to expand it.' : 'Carry away half its yearly output to expand it; two idle years and it shrinks.';
    return `<p class="level">${pips} <span>${LEVEL_NAME[ind.level]}</span></p><p>${what}</p><p class="muted">${grow} This year so far: ${Math.floor(ind.carried)} loads.</p>`;
  }

  function tileHTML({ x, y }) {
    const { world } = game;
    const i = y * world.w + x;
    const city = world.cityAt[i] >= 0 ? world.cities[world.cityAt[i]] : null;
    const ind = world.industryAt[i] >= 0 ? world.industries[world.industryAt[i]] : null;
    const bits = [TERRAIN_NAME[world.terrain[i]]];
    if (world.river[i]) bits.push('river');
    if (world.track[i]) bits.push('your track');
    return `<h2>${city ? esc(city.name) : ind ? esc(ind.name) : TERRAIN_NAME[world.terrain[i]]}</h2>
      <p class="sub">${bits.join(' · ')}${city ? ` · ${['', 'village', 'town', 'city'][city.size]}` : ''}</p>
      ${ind ? industryHTML(ind) : ''}
      ${city ? `<p>Supplies and accepts passengers and mail${city.size >= 2 ? '; buys livestock' : ''}${city.size >= 3 ? ' and steel' : ''}.</p><p class="muted">Towns grow when your trains carry their passengers and mail. This year so far: ${Math.floor(city.served ?? 0)} loads.</p>` : ''}`;
  }

  function toolHTML() {
    const t = st.tool;
    if (t === 'track') {
      const lines = st.railhead
        ? `<p>Railhead set — <b>click or tap anywhere</b> to survey a route and build it. The surveyor keeps routes short and straight, follows your own line where it helps and forks off it smoothly. For a loop or a line of your own choosing, lay it in short pieces.</p>
           ${st.preview ? `<p class="big">${st.preview.path.cost ? money(trackCost(game, st.preview.path)) : 'Already connected'}</p>` : ''}
           <p class="muted">Numpad 1–9 lays one segment at a time, the classic way. Esc or right-click lifts the railhead.</p>
           <button class="btn ghost" data-cancel>Lift railhead</button>`
        : '<p>Click one of your stations or any of your track to set the <b>railhead</b>.</p>';
      return `<h2>Lay Track</h2>${lines}<p class="muted">Farmland $4k · woods $6k · hills $12k · mountains $25k per mile; bridges $40k. Trains turn at most 45° per mile, so a right angle takes two curves; branches must face the way trains will run.</p>`;
    }
    if (STATION_TYPES[t]) {
      const spec = STATION_TYPES[t];
      let info = '';
      const tile = st.pending ?? st.lastTile;
      if (tile) {
        const c = catchment(game.world, tile.x, tile.y, spec.radius);
        const err = stationCheck(tile);
        const sup = Object.fromEntries(Object.entries(c.supply).map(([k, v]) => [k, fmtRate(v)]));
        info = `${err ? `<p class="warn">${err}</p>` : ''}<h4>Would supply / month</h4><div class="chips">${chips(sup)}</div><h4>Would accept</h4><div class="chips">${chips(Object.fromEntries([...c.demand].map(k => [k, null])))}</div>`;
      }
      return `<h2>New Station · ${money(spec.cost)}</h2><p>Every station opens as a <b>Depot</b> collecting from a ${spec.radius * 2 + 1}×${spec.radius * 2 + 1} area; upgrade it to a Station or Terminal later to reach further. ${game.stations.length ? 'Must be built on your track.' : 'Your first one can go anywhere — pick a busy town.'}</p>${info}`;
    }
    if (t === 'remove') return '<h2>Remove Track</h2><p>Click a piece of track to tear it up. There is no salvage value.</p>';
    return `<h2>Survey</h2><p>Click a town, industry, station or train for details. Drag to pan, scroll or pinch to zoom.</p>
      <p class="muted">Start with a station in a town, lay track to the next town, build a second station there and buy a train.</p>`;
  }

  function renderContext() {
    const sel = st.selected;
    let html;
    if (st.tool !== 'inspect') html = toolHTML();
    else if (sel?.kind === 'station') html = stationHTML(game.stations[sel.id]);
    else if (sel?.kind === 'train' && trainById(game, sel.id)) html = trainHTML(trainById(game, sel.id));
    else if (sel?.kind === 'tile') html = tileHTML(sel);
    else html = toolHTML();
    const el = $('#context');
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
  }

  // The Trains pop-up: every train with its route, what it earns and what it costs; a train's name or a
  // station on its route brings it into focus (and closes the pop-up).
  function openTrainList() {
    const rows = game.trains.map(t => {
      const cost = trainMaintenance(game, t), age = game.date.year - t.built, last = t.lastYear;
      return `<tr data-row><td><button class="link train-name" data-train="${t.id}">${esc(t.name)}</button>
          <div class="train-pic" data-train="${t.id}">${trainArt(t.loco, t.cars, t.cargo)}</div>
          ${t.stops.length ? `<p class="route-line">${routeLine(t)}</p>` : ''}<small>${trainStatus(t)}</small></td>
        <td class="num" data-label="This year">${money(t.revenueYear)}</td><td class="num ${last && last.revenue < last.maint ? 'loss' : ''}" data-label="Upkeep a year">${money(-cost)}</td><td class="num" data-label="Age">${age} yr${age === 1 ? '' : 's'}</td></tr>`;
    }).join('');
    openModal(`<div class="masthead"><span>Rolling stock</span><h1>Trains</h1><span>${MONTHS[game.date.month]} ${game.date.year}</span></div><div class="rule"></div>
      ${rows ? `<table class="report train-list"><thead><tr><th>Train &amp; route</th><th>This year</th><th>Upkeep a year</th><th>Age</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="fin-note"><i>Upkeep in red: last year this train cost more to keep than it earned.</i></p>`
        : '<p class="dek">No trains yet. Connect two stations, then Buy Train.</p>'}
      <button class="btn ghost" data-close>Close</button>`, 'paper trains-sheet');
  }

  function renderLedger() {
    $('#date').textContent = `${MONTHS[game.date.month]} ${game.date.year}`;
    $('#cash').textContent = money(game.cash);
    $('#cash').classList.toggle('neg', game.cash < 0);
    const f = focusOf(game, st.selected, st.tool);
    if ($('#focus-name').textContent !== f.name) $('#focus-name').textContent = f.name;
    if ($('#focus-kind').textContent !== f.kind) $('#focus-kind').textContent = f.kind;
  }

  document.body.addEventListener('click', e => {
    const place = e.target.closest('[data-place]');
    // from a pop-up (the Trains list): close it, then bring the place or train into focus
    const co = e.target.closest('[data-company]'), main = co && mainStation(game, +co.dataset.company);
    if (main) { e.preventDefault(); return focusPlace(`s:${main.id}`); } // a railroad's name: its main station
    if (place) { e.preventDefault(); if (place.closest('#modal')) closeModal(); return focusPlace(place.dataset.place); }
    const tr = e.target.closest('[data-train]');
    if (tr) { if (tr.closest('#modal')) closeModal(); const t = trainById(game, +tr.dataset.train); select({ kind: 'train', id: t.id }); setTool('inspect'); return; }
    const ed = e.target.closest('[data-edit]');
    if (ed) return openTrainDialog(trainById(game, +ed.dataset.edit));
    const rt = e.target.closest('[data-retire]');
    if (rt) return confirmRetire(trainById(game, +rt.dataset.retire));
    const up = e.target.closest('[data-upgrade]');
    if (up) {
      const r = upgradeStation(game, +up.dataset.upgrade);
      if (!r.ok) return toast(r.error, 'warn');
      scene.redrawStations(); scene.setSelectedStation(r.station); st.dirty = true;
      return toast(`${r.station.name} upgraded to a ${STATION_TYPES[r.station.type].name}`);
    }
    const imp = e.target.closest('[data-imp]');
    if (imp) {
      const r = buyImprovement(game, +imp.dataset.st, imp.dataset.imp);
      if (!r.ok) return toast(r.error, 'warn');
      scene.redrawStations(); st.dirty = true;
      return toast(`${IMPROVEMENTS[imp.dataset.imp].name} built at ${game.stations[+imp.dataset.st].name}`);
    }
    if (e.target.closest('[data-cancel]')) cancel();
  }, sig);

  // retiring is for good: ask first
  function confirmRetire(t) {
    const sheet = openModal(`<div class="masthead"><span>Rolling stock</span><h1>Retire?</h1><span>${MONTHS[game.date.month]} ${game.date.year}</span></div><div class="rule"></div>
      <p class="dek">${esc(t.name)} leaves service for good, with whatever it carries. Nothing is paid back for it, and it costs nothing more.</p>
      <div class="fin-actions"><button class="btn" data-confirm-retire>Retire ${esc(t.name)}</button><button class="btn ghost" data-close>Keep it</button></div>`, 'paper');
    sheet.querySelector('[data-confirm-retire]').onclick = () => {
      retireTrain(game, t);
      if (st.following === t.id) st.following = null;
      closeModal(); st.selected = null; st.dirty = true;
      toast(`${t.name} retired`);
    };
  }

  function follow(t) {
    st.following = t.id;
    const h = scene.trainHead(t.id);
    if (h) scene.centerOn(h.x, h.y, Math.max(scene.view.z, 1.6));
  }
  scene.on('panStart', () => (st.following = null)); // dragging the map stops following; zooming does not

  const { render: renderMini } = createMinimap({ game, scene, terrain, signal: ac.signal });


  // ---------- modals ----------
  const modal = $('#modal');
  // Every dialog has a fixed head (its heading, with the × to close it at the top right) over a body that
  // scrolls, ending in a button that closes it too. Callers redraw the returned body with fillSheet.
  function openModal(html, cls = '') {
    modal.innerHTML = `<div class="sheet ${cls}"><div class="sheet-head"><div class="head-content"></div><button class="close-x" data-close aria-label="Close" title="Close">×</button></div><div class="sheet-body"></div></div>`;
    modal.hidden = false; st.modalOpen = true;
    const body = modal.querySelector('.sheet-body');
    fillSheet(body, html);
    return body;
  }
  function closeModal() { modal.hidden = true; modal.innerHTML = ''; st.modalOpen = false; }
  modal.addEventListener('click', e => { if (e.target === modal && !modal.querySelector('.intro')) closeModal(); if (e.target.closest('[data-close]')) closeModal(); }, sig);


  function processNews() {
    while (st.seenNews < game.news.length && !st.modalOpen) {
      const n = game.news[st.seenNews++];
      addTicker(n);
      if (n.kind === 'first') gazette(n);
      else if (n.kind === 'report') annualReport(game.reports.at(-1));
      else if (n.kind === 'warning') toast(n.headline, 'warn');
      else if (n.kind === 'growth') { if (/into a city/.test(n.headline)) gazette(n); else toast(n.headline); }
      else if (n.kind === 'rival' || n.kind === 'ratewar' || n.kind === 'takeover') { gazette(n); scene.redrawTrack(); scene.redrawStations(); st.dirty = true; }
      else if (n.kind === 'economy') gazette(n);
      else if (n.kind === 'over') gameOver(n);
    }
  }
  function gameOver(n) {
    const sheet = openModal(`<div class="masthead"><span>Extra edition</span><h1>${esc(game.scenario.gazette)}</h1><span>${esc(n.date)}</span></div>
      <div class="rule"></div><h2 class="headline">${esc(n.headline)}</h2><p class="dek">${esc(n.body)}</p>
      <div class="fin-actions"><button class="btn" data-new>New game</button><button class="btn ghost" data-saves>Load a saved game</button></div>
      <button class="btn ghost" data-close>Close</button>`, 'paper');
    sheet.querySelector('[data-new]').onclick = () => { closeModal(); onNewMap({ map: game.scenario.id }); };
    sheet.querySelector('[data-saves]').onclick = () => openGameMenu();
  }




  // ---------- saved games ----------
  const wireSaves = root => wireSaveList(root, { onLoad: g => { closeModal(); onLoad(g); }, warn: msg => dialogNote(msg, 'warn') });

  function openGameMenu() {
    const sheet = openModal(`<div class="masthead"><span>${esc(game.scenario.name)}</span><h1>Game</h1><span>${MONTHS[game.date.month]} ${game.date.year}</span></div><div class="rule"></div>
      <div class="save-now"><label>Company <input id="company" value="${esc(game.company)}" maxlength="60" spellcheck="false"></label>
        <button class="btn" data-save ${STORE ? '' : 'disabled'}>Save game</button></div>
      <h3 class="saves-title">Saved games</h3>
      <div class="saves-slot">${savesHTML()}</div>
      <div class="fin-actions"><button class="btn ghost" data-new>New game…</button><button class="btn ghost" data-close>Close</button></div>`, 'paper game-menu');
    $('#company', sheet).addEventListener('input', e => (game.company = e.target.value.trim() || game.company));
    sheet.querySelector('[data-save]').onclick = async () => {
      const v = scene.viewport();
      game.view = { cx: v.x + v.w / 2, cy: v.y + v.h / 2, z: scene.view.z, speed: st.speedIdx };
      const r = await saveGame(STORE, game);
      if (!r.ok) return dialogNote(r.error, 'warn');
      sheet.querySelector('.saves-slot').innerHTML = savesHTML();
      dialogNote(`Saved: ${game.company}, ${r.date}`);
    };
    sheet.querySelector('[data-new]').onclick = () => { closeModal(); onNewMap({ map: game.scenario.id }); };
    wireSaves(sheet);
  }
  $('#game-btn').onclick = () => openGameMenu();



  // ---------- main tick ----------
  function tick(dtReal) {
    const days = st.modalOpen || game.over ? 0 : daysPerSecond(game.scenario, st.speedIdx) * dtReal;
    const earnedBefore = game.trains.map(t => t.lastEarned);
    if (days) advance(game, Math.min(days, 5));
    scene.frame(dtReal, st.modalOpen ? 0 : daysPerSecond(game.scenario, st.speedIdx));
    game.trains.forEach((t, k) => {
      if (t.lastEarned && t.lastEarned !== earnedBefore[k]) {
        const h = scene.trainHead(t.id);
        if (h) scene.floatText(h.x, h.y, `+${money(t.lastEarned.amount)}`);
      }
    });
    if (st.following != null) { const h = scene.trainHead(st.following); if (h) scene.centerOn(h.x, h.y); }
    while (game.growth.length) { const e = game.growth.shift(); scene.growCity(e.cityId, e.tiles); }
    const sig = `${game.trackVersion}/${game.stations.length}/${game.stations.reduce((n, s) => n + s.owner, 0)}/${game.stations.reduce((n, s) => n + s.type.length, 0)}`;
    if (sig !== st.drawn) { st.drawn = sig; scene.redrawTrack(); scene.redrawStations(); }
    processNews();
    st.refresh -= dtReal;
    // the side panel needn't keep up with every frame: twice a second is plenty
    if (st.refresh <= 0 || st.dirty) {
      st.refresh = 0.5; st.dirty = false;
      renderLedger(); renderContext(); renderMini();
    }
  }

  setTool('inspect');
  return { tick, destroy: () => { ac.abort(); closeModal(); } };
}
