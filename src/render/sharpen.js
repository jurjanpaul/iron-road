// Sharp pieces for a landscape drawn coarsely to fit a phone's memory (see bakeScale in chunks.js): the
// pieces in view are painted again at full resolution, on top of the coarse ones, once the view is close
// enough for the coarse picture to look blurry. At most SHARP_MAX of them are kept (~50 MB); beyond that
// the least recently seen are freed at once. (The decisions here; the painting and showing in scene.js.)
export const SHARP_MAX = 12;

// Is the coarse picture blurry? When one drawn pixel covers more than ~1.15 screen pixels.
export const needsSharp = ({ z, dpr, k }) => k < 1 && z * dpr > k * 1.15;

// The pieces overlapping a view (in world pixels), the one under its middle first.
export function inView(chunks, view, S) {
  const cx = view.x + view.w / 2, cy = view.y + view.h / 2;
  const overlaps = chunk => chunk.tx * S < view.x + view.w && (chunk.tx + chunk.tw) * S > view.x && chunk.ty * S < view.y + view.h && (chunk.ty + chunk.th) * S > view.y;
  const dist = chunk => Math.hypot((chunk.tx + chunk.tw / 2) * S - cx, (chunk.ty + chunk.th / 2) * S - cy);
  return chunks.filter(overlaps).sort((a, b) => dist(a) - dist(b));
}

// What to do next, given the wanted pieces (nearest first) and the sharp ones there are (id → last seen):
// which one to paint (null: none) and which to free. Marks the wanted ones that are there as just seen.
export function planSharp({ wanted, have, now, max = SHARP_MAX }) {
  const keep = wanted.slice(0, max);
  for (const id of keep) if (have.has(id)) have.set(id, now);
  const next = keep.find(id => !have.has(id)) ?? null;
  const room = max - (next === null ? 0 : 1);
  const evict = [...have.keys()].filter(id => !keep.includes(id)).sort((a, b) => have.get(a) - have.get(b)).slice(0, Math.max(0, have.size - room));
  return { next, evict };
}
