// Runs the browser tests in test/e2e against the built page (npm run e2e builds it first), as many at a time
// as there are processors (E2E_JOBS to choose), the slowest first so they don't hold up the end.
// Optional arguments pick tests by name: `npm run e2e -- news save`. Screenshot scripts live in test/visual.
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';

const picks = process.argv.slice(2);
const tests = readdirSync('test/e2e').filter(f => f.endsWith('.mjs')).map(f => f.slice(0, -4))
  .filter(n => !picks.length || picks.some(p => n.includes(p))).sort();

function run(name) {
  return new Promise(done => {
    const started = Date.now();
    const child = spawn(process.execPath, [`test/e2e/${name}.mjs`], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    child.on('close', code => done({ name, code, out, secs: Math.round((Date.now() - started) / 1000) }));
  });
}

// how long each test took last time (test/.e2e-times.json, not committed), to start the slow ones first
const TIMES = 'test/.e2e-times.json';
let times = {};
try { times = JSON.parse(readFileSync(TIMES, 'utf8')); } catch {}
tests.sort((a, b) => (times[b] ?? 60) - (times[a] ?? 60));

const failed = [], started = Date.now();
const jobs = Math.max(1, +process.env.E2E_JOBS || availableParallelism());
const queue = [...tests];
await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => {
  for (let name; (name = queue.shift()); ) {
    const r = await run(name);
    times[name] = r.secs;
    console.log(`${r.code === 0 ? 'ok  ' : 'FAIL'} ${name} (${r.secs}s)`);
    if (r.code !== 0) { failed.push(name); console.log(r.out.trim().split('\n').slice(-25).map(l => `     ${l}`).join('\n')); }
  }
}));
try { writeFileSync(TIMES, JSON.stringify(times, null, 1)); } catch {}
console.log(`(${Math.round((Date.now() - started) / 1000)}s in all, ${jobs} at a time)`);
console.log(failed.length ? `\n${failed.length} of ${tests.length} failed: ${failed.join(', ')}` : `\nall ${tests.length} passed`);
process.exit(failed.length ? 1 : 0);
