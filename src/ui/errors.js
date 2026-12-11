// When something goes wrong: an error in a frame (the game's step, the map's drawing, the screen) or anywhere else on
// the page is caught, so the game never freezes for good. The game pauses, and the error becomes a news item, "Something
// went wrong" (kind 'error'); opened, a pop-up says so in plain words, with a button that copies the details (the error,
// where, how often, and the game around it) as JSON for whoever looks into it. The details are not shown on screen.
// The same error over and over (every frame, say) is one report, counted.
import { announce, fmtDate, routeOf } from '../game.js';

/* global __BUILD__ */
const BUILD = typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev'; // (the commit it was built from: build.mjs)
const REPORT_FORM = 'https://forms.gle/h3Bxnx5jJvw8CukX9'; // (JP's Google Form for problem reports)

export function createErrors({ game, st: uiState, setSpeed, openModal, signal }) {
  const reports = new Map(); // error (message, first line of its stack) → its news item

  // what the game looks like now, for the details
  function context() {
    const sheet = document.querySelector('#modal:not([hidden]) .sheet');
    return {
      date: fmtDate(game), day: +game.day.toFixed(2), map: game.world.region ?? 'generated', scenario: game.scenario?.id,
      company: game.company, cash: Math.round(game.cash), speed: uiState.speedIdx,
      dialog: sheet ? (sheet.querySelector('h1, h2, .head-content')?.textContent.trim().slice(0, 60) || sheet.className) : null,
      selected: uiState.selected ?? null,
      trains: game.trains.map(train => ({
        id: train.id, state: train.state, vanished: !!train.vanished, at: train.at ?? null, route: routeOf(train), stopIdx: train.stopIdx ?? null, nextIdx: train.nextIdx ?? null, goTo: train.goTo ?? null,
        seg: train.seg ?? null, segPos: train.segPos != null ? +train.segPos.toFixed(3) : null, pathLength: train.path?.length ?? null,
        path: train.path ? train.path.slice(Math.max(0, (train.seg ?? 0) - 2), (train.seg ?? 0) + 4) : null,
      })),
      rateWars: game.rateWars.map(war => ({ stations: war.stations, owners: war.owners, months: war.months })),
    };
  }

  function report(where, err) {
    const error = err instanceof Error ? err : new Error(String(err?.message ?? err));
    const key = `${error.message}\n${(error.stack ?? '').split('\n')[1] ?? ''}`, now = new Date().toISOString();
    console.error('[game error]', where, error); // (and for tests watching the console)
    const seen = reports.get(key);
    if (seen) { seen.details.count++; seen.details.last = now; return; }
    setSpeed(0); // (paused: the player decides whether to play on)
    announce(game, 'Something went wrong', 'The game ran into a problem. It is paused; open this for what to do.', 'error');
    const item = game.news.at(-1);
    item.details = {
      message: error.message, where, stack: error.stack ?? null, count: 1, first: now, last: now, build: BUILD,
      browser: navigator.userAgent, screen: `${innerWidth}×${innerHeight}@${devicePixelRatio}`, game: context(),
    };
    reports.set(key, item);
  }
  // fn, with any error it throws reported (where: 'game step', 'drawing', 'screen'…)
  function guard(where, fn) {
    try { return fn(); } catch (e) { report(where, e); }
  }
  window.addEventListener('error', event => report('page', event.error ?? event.message), { signal });
  window.addEventListener('unhandledrejection', event => report('page (async)', event.reason), { signal });

  // the pop-up, for a news item of kind 'error'
  function openError(item) {
    const body = openModal(`<div class="error-sheet"><h2 class="headline">Something went wrong</h2>
      <p class="dek">The game ran into a problem it didn't expect. It is paused; you can play on, but if things look odd, save under a new name and reload.</p>
      <p>Copy the error details, then paste them into the report form.</p>
      <p class="copy-note" hidden></p>
      <div class="fin-actions"><button class="btn" data-copy-error>Copy error details</button><a class="btn" data-report-error href="${REPORT_FORM}" target="_blank" rel="noopener">Report it</a><button class="btn ghost" data-close>Close</button></div></div>`, 'paper', { help: 'news' });
    body.querySelector('[data-copy-error]').onclick = async () => {
      const ok = await copy(JSON.stringify(item.details ?? { message: item.headline, date: item.date }, null, 2));
      const note = body.querySelector('.copy-note');
      note.hidden = false;
      note.textContent = ok ? 'Copied: now Report it, and paste them into the form.' : 'Couldn’t copy them in this browser.';
    };
  }
  return { report, guard, openError };
}

// text to the clipboard: the clipboard's own way, else the older one (a hidden text box, selected and copied)
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* (refused: the older way) */ }
  const box = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
  box.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  document.body.append(box);
  box.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  box.remove();
  return ok;
}
