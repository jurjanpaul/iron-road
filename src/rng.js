import Alea from 'alea';

export function makeRng(seed) {
  const alea = new Alea(String(seed));
  const rng = () => alea();
  rng.int = (lo, hi) => lo + Math.floor(alea() * (hi - lo + 1));
  rng.pick = arr => arr[Math.floor(alea() * arr.length)];
  return rng;
}

// Small, fast generator seeded from a string and integers: the same tile always
// paints the same trees and houses, whichever piece of the map is being baked.
function hashString(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) hash = Math.imul(hash ^ str.charCodeAt(i), 16777619);
  return hash >>> 0;
}

export function tileRng(seed, x, y, salt = 0) {
  let state = (hashString(String(seed)) ^ Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 2246822519)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mix = state;
    mix = Math.imul(mix ^ (mix >>> 15), mix | 1);
    mix ^= mix + Math.imul(mix ^ (mix >>> 7), mix | 61);
    return ((mix ^ (mix >>> 14)) >>> 0) / 4294967296;
  };
}

// A tiny generator whose whole state is one number kept in the game (game.rngState),
// so saved games continue with exactly the same luck.
export function seedState(seed) { return hashString(String(seed)) || 1; }
export function nextRandom(game) {
  game.rngState = (game.rngState + 0x6d2b79f5) >>> 0;
  let mix = game.rngState;
  mix = Math.imul(mix ^ (mix >>> 15), mix | 1);
  mix ^= mix + Math.imul(mix ^ (mix >>> 7), mix | 61);
  return ((mix ^ (mix >>> 14)) >>> 0) / 4294967296;
}
