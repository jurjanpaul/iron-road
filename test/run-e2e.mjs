// Runs the browser tests in test/e2e against the built page (npm run e2e builds it first), as many at a time
// as there are processors (E2E_JOBS to choose), the slowest first so they don't hold up the end.
// Optional arguments pick tests by name: `npm run e2e -- news save`; or `--changed` (npm run e2e:changed): the
// tests for the files changed since the last commit (see test/e2e-areas.mjs). Screenshot scripts: test/visual.
import { spawn, execSync } from 'node:child_process';
import { testsFor, ALL } from './e2e-areas.mjs';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';

const args = process.argv.slice(2), changedOnly = args.includes('--changed'), picks = args.filter(arg => arg !== '--changed');
const everyTest = readdirSync('test/e2e').filter(file => file.endsWith('.mjs')).map(file => file.slice(0, -4)).sort();
let tests = everyTest.filter(name => !picks.length || picks.some(pick => name.includes(pick)));
if (changedOnly) {
  // changed since the last commit, and new files not yet added
  const git = cmd => execSync(cmd, { encoding: 'utf8' }).split('\n').filter(Boolean);
  const changed = [...new Set([...git('git diff --name-only HEAD'), ...git('git ls-files --others --exclude-standard')])];
  const pick = testsFor(changed, everyTest);
  tests = pick.tests === ALL ? everyTest : pick.tests;
  console.log(pick.tests === ALL ? `all tests: ${Object.keys(pick.why)[0]} changed` : tests.length
    ? Object.entries(pick.why).map(([test, files]) => `${test}: ${files.join(', ')}`).join('\n') : 'no browser test covers these changes');
  if (!tests.length) process.exit(0);
}

function run(name) {
  return new Promise(done => {
    const started = Date.now();
    const child = spawn(process.execPath, [`test/e2e/${name}.mjs`], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', chunk => { out += chunk; });
    child.stderr.on('data', chunk => { out += chunk; });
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
    const result = await run(name);
    times[name] = result.secs;
    console.log(`${result.code === 0 ? 'ok  ' : 'FAIL'} ${name} (${result.secs}s)`);
    if (result.code !== 0) { failed.push(name); console.log(result.out.trim().split('\n').slice(-25).map(line => `     ${line}`).join('\n')); }
  }
}));
try { writeFileSync(TIMES, JSON.stringify(times, null, 1)); } catch {}
console.log(`(${Math.round((Date.now() - started) / 1000)}s in all, ${jobs} at a time)`);
console.log(failed.length ? `\n${failed.length} of ${tests.length} failed: ${failed.join(', ')}` : `\nall ${tests.length} passed`);
process.exit(failed.length ? 1 : 0);
