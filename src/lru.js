// A least-recently-used cache, used by PixiJS for its text measurements in place of the tiny-lru package (build.mjs
// points PixiJS's import of it here). A Map keeps its keys in the order they were put in: a get or set takes the key out
// and puts it back last, so the first key is always the least recently used, and goes first when the cache is full.
// Everything is synchronous: no call can come in between another's steps.
class LRU {
  constructor(max) { this.max = max; this.items = new Map(); }
  get size() { return this.items.size; }
  has(key) { return this.items.has(key); }
  get(key) {
    if (!this.items.has(key)) return undefined;
    const value = this.items.get(key);
    this.items.delete(key); this.items.set(key, value);
    return value;
  }
  set(key, value) {
    this.items.delete(key);
    this.items.set(key, value);
    if (this.max > 0 && this.items.size > this.max) this.items.delete(this.items.keys().next().value);
    return this;
  }
  delete(key) { this.items.delete(key); return this; }
  clear() { this.items.clear(); return this; }
}

// a cache of at most `max` entries (0: no limit)
export function lru(max = 1000) {
  if (typeof max !== 'number' || Number.isNaN(max) || max < 0) throw new TypeError('Invalid max value');
  return new LRU(max);
}
