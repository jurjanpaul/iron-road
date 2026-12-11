// Drawing along polylines: marks at even steps (sleepers, dashes), parallel lines (rails), stroked paths.


// Walk a polyline at fixed spacing, calling cb(x, y, angle).
export function walk(pts, step, cb, offset = step / 2) {
  let carry = offset;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (!len) continue;
    const a = Math.atan2(y1 - y0, x1 - x0);
    let d = carry;
    while (d <= len) { cb(x0 + ((x1 - x0) * d) / len, y0 + ((y1 - y0) * d) / len, a); d += step; }
    carry = d - len;
  }
}

export function offsetLine(pts, off) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    return [p[0] - Math.sin(ang) * off, p[1] + Math.cos(ang) * off];
  });
}

export function strokePaths(gfx, paths, style) {
  for (const pts of paths) { gfx.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < pts.length; k++) gfx.lineTo(pts[k][0], pts[k][1]); }
  gfx.stroke({ cap: 'round', join: 'round', ...style });
}
