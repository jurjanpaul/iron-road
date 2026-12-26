// The English of the game, kept in files beside this one: what is said now must be, word for word, what is kept.
// English changed on purpose: npm run english writes the files anew; look at the difference before it is committed.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

export function sameEnglish(name, lines) {
  const file = new URL(`./${name}.txt`, import.meta.url);
  if (process.env.UPDATE_ENGLISH) { writeFileSync(file, lines.join('\n') + '\n'); return; }
  const kept = existsSync(file) ? readFileSync(file, 'utf8').split('\n').slice(0, -1) : [];
  if (kept.join('\n') === lines.join('\n')) return;
  assert.fail(`the English has changed (test/english/${name}.txt; meant? npm run english):\n${difference(kept, lines).slice(0, 40).join('\n')}`);
}

// what is gone (−) and new (+), under the screen (##) it is on
export function difference(before, after) {
  const sections = lines => { const out = new Map([['', []]]); let at = ''; for (const line of lines) { if (line.startsWith('## ')) out.set((at = line), []); else out.get(at).push(line); } return out; };
  const [was, is] = [sections(before), sections(after)], out = [];
  for (const name of new Set([...was.keys(), ...is.keys()])) {
    const [old, now] = [was.get(name) ?? [], is.get(name) ?? []], left = [...now], gone = [];
    for (const line of old) { const k = left.indexOf(line); if (k < 0) gone.push(`− ${line}`); else left.splice(k, 1); }
    const changed = [...gone, ...left.map(line => `+ ${line}`)];
    if (!was.has(name)) changed.unshift('+ (a new screen)');
    if (!is.has(name)) changed.unshift('− (this screen is gone)');
    if (!changed.length && old.join('\n') !== now.join('\n')) changed.push('(the same lines in another order)');
    if (changed.length) out.push(name || '(texts)', ...changed);
  }
  return out;
}
