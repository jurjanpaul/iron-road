// What the tool in hand shows on the map: the square under the pointer, a station's catchment (where it would go,
// or the one selected), a surveyed route with its cost, and the railhead where Lay Track goes on from.
import { Graphics, Text } from 'pixi.js';
import { cash } from '../format.js';
import { say } from '../lang/index.js';
import { routePolyline } from './geometry.js';
import { walk, strokePaths } from './paths.js';
import { FONT_BODY } from './text.js';
import { S } from './units.js';

export function createOverlay({ game, layers }) {
  const overlay = new Graphics();
  layers.overlay.addChild(overlay);
  const previewGfx = new Graphics();
  layers.fx.addChild(previewGfx);
  const costTag = new Text({ text: '', style: { fontFamily: FONT_BODY, fontWeight: '600', fontSize: 15, fill: 0xfdf6e3, stroke: { color: 0x1c1710, width: 4 } }, resolution: 3 });
  costTag.anchor.set(0, 1);
  layers.fx.addChild(costTag);
  const railhead = new Graphics();
  layers.fx.addChild(railhead);

  let hoverTile = null, catchmentFor = null, preview = null, railheadTile = null, selectedStation = null;

  function redrawOverlay() {
    overlay.clear();
    const box = (x, y, r, color, alpha) => {
      overlay.roundRect((x - r) * S, (y - r) * S, (2 * r + 1) * S, (2 * r + 1) * S, 10).fill({ color, alpha }).stroke({ width: 2, color, alpha: Math.min(1, alpha * 5) });
    };
    if (selectedStation) box(selectedStation.x, selectedStation.y, selectedStation.radius, 0xf0c75e, 0.12);
    if (catchmentFor) box(catchmentFor.x, catchmentFor.y, catchmentFor.r, catchmentFor.ok ? 0xf0c75e : 0xd9534f, 0.16);
    if (hoverTile) overlay.roundRect(hoverTile.x * S + 1, hoverTile.y * S + 1, S - 2, S - 2, 5).stroke({ width: 1.5, color: 0xffffff, alpha: 0.7 });
  }

  function redrawPreview() {
    previewGfx.clear(); costTag.text = '';
    if (!preview) return;
    const color = preview.affordable ? 0xf0c75e : 0xd9534f;
    // runs along existing track are shown faintly; the new track to build boldly
    const { tiles } = preview.path, fresh = preview.fresh ?? tiles.map(() => true);
    let from = 0;
    for (let i = 1; i <= fresh.length; i++) {
      if (i < fresh.length && fresh[i] === fresh[from]) continue;
      const pts = routePolyline(tiles.slice(from, i + 1), S).pts;
      if (fresh[from]) {
        strokePaths(previewGfx, [pts], { width: 9, color: 0x1c1710, alpha: 0.45 });
        walk(pts, 9, (x, y, angle) => { previewGfx.moveTo(x - Math.cos(angle) * 2.5, y - Math.sin(angle) * 2.5).lineTo(x + Math.cos(angle) * 2.5, y + Math.sin(angle) * 2.5); });
        previewGfx.stroke({ width: 5, color, cap: 'round' });
      } else strokePaths(previewGfx, [pts], { width: 4, color, alpha: 0.45 });
      from = i;
    }
    // squares the route was steered through (waypoints): a ring each
    for (const waypoint of preview.via ?? []) previewGfx.circle((waypoint.x + 0.5) * S, (waypoint.y + 0.5) * S, S * 0.32).stroke({ width: 3, color });
    const [ex, ey] = preview.path.tiles.at(-1);
    costTag.text = preview.path.cost ? cash(game, preview.cost ?? preview.path.cost) : say('tools.existingLine');
    costTag.style.fill = preview.affordable ? 0xfdf6e3 : 0xffb0a8;
    costTag.position.set((ex + 0.8) * S, (ey + 0.1) * S);
  }

  // each frame: the railhead's ring pulses
  let pulse = 0;
  function step(dtReal) {
    pulse += dtReal;
    railhead.clear();
    if (railheadTile) {
      const radius = S * (0.42 + 0.08 * Math.sin(pulse * 5));
      railhead.circle((railheadTile.x + 0.5) * S, (railheadTile.y + 0.5) * S, radius).stroke({ width: 3, color: 0xf0c75e, alpha: 0.95 });
      railhead.circle((railheadTile.x + 0.5) * S, (railheadTile.y + 0.5) * S, radius + 4).stroke({ width: 1.5, color: 0x1c1710, alpha: 0.5 });
    }
  }

  return {
    step,
    setHover(tile) { hoverTile = tile; redrawOverlay(); },
    setCatchment(area) { catchmentFor = area; redrawOverlay(); },
    setSelectedStation(station) { selectedStation = station; redrawOverlay(); },
    setPreview(next) { preview = next; redrawPreview(); },
    setRailhead(tile) { railheadTile = tile; },
    preview: () => preview, catchment: () => catchmentFor, railhead: () => railheadTile, hover: () => hoverTile, // (for tests)
  };
}
