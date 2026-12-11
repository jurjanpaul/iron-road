// The map's lettering: its two typefaces, and a plaque (a name on a little cream board).
import { Container, Graphics, Text } from 'pixi.js';

export const FONT_HEAD = '"Playfair Display", Georgia, serif';
export const FONT_BODY = '"EB Garamond", Georgia, serif';

export function plaque(text, size = 13, stripe = null) {
  const container = new Container();
  const label = new Text({ text, style: { fontFamily: FONT_BODY, fontWeight: '600', fontSize: size, fill: 0x2b2418 }, resolution: 3 });
  label.anchor.set(0.5);
  const bg = new Graphics();
  const w = label.width + 12, h = label.height + 2;
  bg.roundRect(-w / 2 + 1.5, -h / 2 + 2, w, h, 4).fill({ color: 0x000000, alpha: 0.3 });
  bg.roundRect(-w / 2, -h / 2, w, h, 4).fill(0xf3ead2).stroke({ width: 1.2, color: stripe ?? 0x9a7b3a });
  if (stripe != null) bg.roundRect(-w / 2, -h / 2, 5, h, 2).fill(stripe);
  container.addChild(bg, label);
  return container;
}
