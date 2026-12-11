// The shape of track inside one tile: its pieces, and the direction a station there lies in.
// Pure game logic, shared by the game rules and the renderer.
import { DIRS, opposite, turnOk } from './dirs.js';

// Track pieces inside one tile, derived from its connection bits.
//  line  : straight edge(a) -> edge(b) (a and b opposite)
//  curve : quadratic edge(a) -> centre -> edge(b) (a turn of at most 90°)
//  stub  : centre -> edge(a) (dead end or sharp junction leg)
export function tilePieces(bits) {
  const dirs = [];
  for (let d = 0; d < 8; d++) if (bits & (1 << d)) dirs.push(d);
  const pieces = [], used = new Set();
  for (let i = 0; i < dirs.length; i++) for (let j = i + 1; j < dirs.length; j++) {
    const a = dirs[i], b = dirs[j];
    if (opposite(a) === b) pieces.push({ kind: 'line', a, b });
    else if (turnOk(opposite(a), b)) pieces.push({ kind: 'curve', a, b });
    else continue;
    used.add(a); used.add(b);
  }
  for (const d of dirs) if (!used.has(d)) pieces.push({ kind: 'stub', a: d });
  return pieces;
}

// The angle (radians, screen y down, in (-90°, 90°]) a station building takes so it lies
// along the track through its square: a straight line if there is one, else the average
// heading through a bend, else a dead end's direction; horizontal with no track.
export function stationAngle(bits) {
  const pieces = tilePieces(bits);
  const piece = pieces.find(piece => piece.kind === 'line') ?? pieces.find(piece => piece.kind === 'curve') ?? pieces[0];
  if (!piece) return 0;
  const unit = d => { const [x, y] = DIRS[d]; const len = Math.hypot(x, y); return [x / len, y / len]; };
  let [x, y] = unit(piece.kind === 'stub' ? piece.a : piece.b);
  if (piece.kind === 'curve') { const [ix, iy] = unit(opposite(piece.a)); x += ix; y += iy; }
  let angle = Math.atan2(y, x);
  if (angle <= -Math.PI / 2 + 1e-9) angle += Math.PI;
  if (angle > Math.PI / 2 + 1e-9) angle -= Math.PI;
  return angle;
}
