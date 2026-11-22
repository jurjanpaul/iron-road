import Alea from 'alea';

export function makeRng(seed) {
  const r = new Alea(String(seed));
  const rng = () => r();
  rng.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  rng.pick = arr => arr[Math.floor(r() * arr.length)];
  return rng;
}

// Small, fast generator seeded from a string and integers: the same tile always
// paints the same trees and houses, whichever piece of the map is being baked.
function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function tileRng(seed, x, y, salt = 0) {
  let a = (hashString(String(seed)) ^ Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 2246822519)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A tiny generator whose whole state is one number kept in the game (g.rngState),
// so saved games continue with exactly the same luck.
export function seedState(seed) { return hashString(String(seed)) || 1; }
export function nextRandom(g) {
  g.rngState = (g.rngState + 0x6d2b79f5) >>> 0;
  let t = g.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
