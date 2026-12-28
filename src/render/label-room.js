// Room for the names on the map. In order of rank: each { x, y (the middle of its foot), width, size (of its letters) }.
// For each, how far up it goes: 0 in its own place; null when it would run through one shown before it, or, with
// `stack`, as many lines up as it takes to be clear of them. Without, just touching is no matter: a name's box is then
// taken a little smaller than its letters.
export function roomForNames(names, { stack = false } = {}) {
  const shown = [], trim = stack ? 0.2 : 0.35; // (of a letter's size, at each side; 0.2 is its dark edge)
  return names.map(({ x, y, width, size }) => {
    const halfWidth = width / 2 - size * trim;
    for (let up = 0; ; up += size) {
      const box = { left: x - halfWidth, right: x + halfWidth, top: y - up - size * 0.85, bottom: y - up };
      if (!shown.some(other => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) { shown.push(box); return up; }
      if (!stack) return null;
    }
  });
}
