// Towns, drawn on top of the landscape from a small set of town-square pictures: for each town size, 16 squares of
// houses, plus a few town centres with a church or hall; painted once, at three times full resolution, into one atlas.
// Each square a town covers gets one of them (chosen by its position, so always the same one), on a soft patch of
// trodden ground, with streets as lines to the next squares. A town that grows is simply built again (`build`).
import { Container, Graphics, Sprite, Texture, CanvasSource, Rectangle } from 'pixi.js';
import { makeRng, tileRng } from '../rng.js';
import { house, ROOFS } from './house.js';
import { S } from './units.js';
import { tileIndex } from '../grid.js';

const VARIANTS = 16, CENTRES = 3, RES = 3, CELL = 40; // CELL: a square's picture, with room for houses near its edge
const HOUSES = [0, 4, 5, 7]; // houses on a square, by town size
const SPOTS = [[-0.27, -0.27], [0.27, -0.27], [-0.27, 0.27], [0.27, 0.27], [0, -0.32], [-0.32, 0], [0.32, 0], [0, 0.32]];
const TRODDEN = 0xcdbe96; // the pale ground of a town

// one square's houses (and a town centre's church or hall), centred on (0, 0)
function paintSquare(ctx, size, centre, rng, roof) {
  for (let k = 0; k < HOUSES[size]; k++) {
    const [ox, oy] = SPOTS[k];
    const horiz = rng() < 0.5;
    const hw = S * (horiz ? 0.24 : 0.17) * (0.85 + rng() * 0.3), hh = S * (horiz ? 0.17 : 0.24) * (0.85 + rng() * 0.3);
    house(ctx, ox * S + (rng() - 0.5) * 3, oy * S + (rng() - 0.5) * 3, hw, hh, roof(), horiz);
  }
  if (centre) {
    house(ctx, 0, 0, S * 0.34, S * 0.24, '#7a7f86', true);
    ctx.fillStyle = size === 3 ? '#5f8f80' : '#e9e2d0';
    ctx.beginPath(); ctx.arc(0, 0, S * 0.08, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(30,30,30,0.5)'; ctx.lineWidth = 0.8; ctx.stroke();
  }
}

// the atlas: every design, and a soft round patch (for ground, tinted)
function paintAtlas() {
  const designs = [];
  for (let size = 1; size <= 3; size++) {
    for (let v = 0; v < VARIANTS; v++) designs.push({ key: `${size}/${v}`, size, centre: false, seed: `town-${size}-${v}` });
    if (size >= 2) for (let v = 0; v < CENTRES; v++) designs.push({ key: `${size}/c${v}`, size, centre: true, seed: `centre-${size}-${v}` });
  }
  const cols = 8, rows = Math.ceil((designs.length + 1) / cols), cell = CELL * RES;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cell; canvas.height = rows * cell;
  const ctx = canvas.getContext('2d');
  ctx.lineCap = 'round';
  // roof colours dealt from a well-shuffled deck per town size, so each colour is as common as the others
  const decks = [1, 2, 3].map(size => {
    const need = designs.filter(design => design.size === size).length * HOUSES[size];
    const deck = Array.from({ length: need }, (_, i) => ROOFS[i % ROOFS.length]), rng = makeRng(`roofs-${size}`);
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    return deck;
  });
  designs.forEach((design, n) => {
    design.x = (n % cols) * cell; design.y = Math.floor(n / cols) * cell;
    ctx.save(); ctx.translate(design.x + cell / 2, design.y + cell / 2); ctx.scale(RES, RES);
    paintSquare(ctx, design.size, design.centre, makeRng(design.seed), () => decks[design.size - 1].pop());
    ctx.restore();
  });
  // the soft patch, in the last cell: solid to 85% of its radius, then fading out
  const last = designs.length, px = (last % cols) * cell, py = Math.floor(last / cols) * cell;
  const gradient = ctx.createRadialGradient(px + cell / 2, py + cell / 2, 0, px + cell / 2, py + cell / 2, cell / 2);
  gradient.addColorStop(0, '#fff'); gradient.addColorStop(0.85, '#fff'); gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient; ctx.fillRect(px, py, cell, cell);
  return { canvas, designs, patch: { x: px, y: py }, cell };
}

export function createTowns({ game, terrain, layer }) {
  const { world } = game;
  const atlas = paintAtlas();
  const source = new CanvasSource({ resource: atlas.canvas, autoGenerateMipmaps: true, scaleMode: 'linear' });
  const frame = (x, y) => new Texture({ source, frame: new Rectangle(x, y, atlas.cell, atlas.cell) });
  const tex = new Map(atlas.designs.map(d => [d.key, frame(d.x, d.y)]));
  const patchTex = frame(atlas.patch.x, atlas.patch.y);

  // ground patches below streets below houses, for all towns at once
  const grounds = new Container(), streets = new Container(), houses = new Container();
  layer.addChild(grounds, streets, houses);
  const views = new Map(); // city id → its sprites and streets
  const grown = new Set(); // squares a town grew onto: forest may show there, so the ground is painted over first

  const patch = (x, y, radius, tint, alpha) => {
    const sprite = new Sprite(patchTex);
    sprite.anchor.set(0.5); sprite.position.set((x + 0.5) * S, (y + 0.5) * S);
    sprite.width = sprite.height = radius * 2 * S; sprite.tint = tint; sprite.alpha = alpha;
    grounds.addChild(sprite);
    return sprite;
  };
  function design(city, x, y) {
    const rng = tileRng(world.seed, x, y, 2);
    if (x === city.x && y === city.y && city.size >= 2) return `${city.size}/c${Math.floor(rng() * CENTRES)}`;
    return `${city.size}/${Math.floor(rng() * VARIANTS)}`;
  }

  function build(city) {
    const old = views.get(city.id);
    if (old) for (const item of old.all) item.destroy();
    const all = [], key = (x, y) => tileIndex(world, x, y), here = new Set(city.tiles.map(([x, y]) => key(x, y)));
    for (const [x, y] of city.tiles) {
      const i = key(x, y);
      if (grown.has(i) && !world.river[i]) all.push(patch(x, y, 0.6, terrain.groundAt(x, y), 0.9));
      all.push(patch(x, y, 0.62, TRODDEN, 0.35));
    }
    const gfx = new Graphics();
    const segs = [];
    for (const [x, y] of city.tiles) for (const [dx, dy] of [[1, 0], [0, 1]]) if (here.has(key(x + dx, y + dy))) segs.push([x, y, x + dx, y + dy]);
    for (const [width, color, alpha] of [[S * 0.16, 0x786446, 0.6], [S * 0.1, 0xd8c79f, 1]]) {
      for (const [x1, y1, x2, y2] of segs) gfx.moveTo((x1 + 0.5) * S, (y1 + 0.5) * S).lineTo((x2 + 0.5) * S, (y2 + 0.5) * S);
      if (segs.length) gfx.stroke({ width, color, alpha, cap: 'round' });
    }
    streets.addChild(gfx); all.push(gfx);
    const squares = city.tiles.map(([x, y]) => {
      const sprite = new Sprite(tex.get(design(city, x, y)));
      sprite.anchor.set(0.5); sprite.position.set((x + 0.5) * S, (y + 0.5) * S); sprite.scale.set(1 / RES);
      houses.addChild(sprite); all.push(sprite);
      return sprite;
    });
    views.set(city.id, { all, squares, segs: segs.length });
  }
  for (const city of world.cities) build(city);

  return {
    build,
    // a town grew onto `tiles`
    grow(city, tiles) { for (const [x, y] of tiles) grown.add(tileIndex(world, x, y)); build(city); },
    // (for tests) houses: squares drawn; streets: street segments; designs, and the atlas's size
    stats(id) {
      const vs = id == null ? [...views.values()] : [views.get(id)];
      return { houses: vs.reduce((count, view) => count + view.squares.length, 0), streets: vs.reduce((count, view) => count + view.segs, 0),
        designs: atlas.designs.length, atlasMB: (atlas.canvas.width * atlas.canvas.height * 4) / 1e6 };
    },
  };
}
