// Runs the browser tests in test/e2e one after another against the built page (npm run e2e builds it first).
// Optional arguments pick tests by name: `npm run e2e -- news save`. Screenshot scripts live in test/visual.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';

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

const failed = [];
for (const name of tests) {
  const r = await run(name);
  console.log(`${r.code === 0 ? 'ok  ' : 'FAIL'} ${name} (${r.secs}s)`);
  if (r.code !== 0) { failed.push(name); console.log(r.out.trim().split('\n').slice(-25).map(l => `     ${l}`).join('\n')); }
}
console.log(failed.length ? `\n${failed.length} of ${tests.length} failed: ${failed.join(', ')}` : `\nall ${tests.length} passed`);
process.exit(failed.length ? 1 : 0);
