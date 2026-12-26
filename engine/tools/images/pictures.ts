// Images drawn small or large: tiles, garments as worn, the character; and the cells a line, box or ellipse covers.
import { label, pixelCanvas } from '../../shared/pixel-ui.ts';
import { AUTHORED, poseAt } from '../../engine/core/poses.ts';
import { ACCENT_KEY, CLOTHES, PART_KEY, setSlot } from '../../engine/character/garments.ts';
import { DEFAULT_TYPE, drawBody, typeLook } from '../../engine/character/body-sprites.ts';
import { hexOfColor, type Img } from '../../engine/core/images.ts';
import { C, S } from '../../ui/theme.ts';
import type { PaletteKey } from '../../engine/core/palette.ts';
import { BODY_WINDOW, type Facing, type Item, SPRITE_H, SPRITE_W } from '../../engine/core/puppet.ts';
import { pixelHash, shownOf } from './sheets.ts';
import { layered } from './sprites.ts';
import type { Figure } from './underlay.ts';

/** Words in the pixel font, as they are (names keep their case). */
export const words = (s: string) => label(s, C.ink, S, true);

/** A picture of an image's frame, `scale` screen pixels a pixel. */
export function thumb(img: Img, scale: number, frame = 0): HTMLCanvasElement {
  const { canvas, ctx } = pixelCanvas(img.w, img.h, scale);
  const hexes = img.colors.map((c, i) => (i ? hexOfColor(img.palette, c) : null));
  const stride = img.w * img.frames;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const hex = hexes[img.px[y * stride + frame * img.w + x]];
    if (hex) { ctx.fillStyle = hex; ctx.fillRect(x, y, 1, 1); }
  }
  return canvas;
}
/** What an image's tile shows depends on: its size, colours and pixels. */
export const lookOf = (img: Img) => `${img.w}x${img.h}x${img.frames}:${img.colors.map((c) => c.hex).join()}:${pixelHash(img.px)}`;
/** The library's pictures, drawn again only when what they show changed. */
const tilePictures = new Map<string, { look: string; pic: HTMLCanvasElement }>();
export function tilePicture(id: string, look: string, draw: () => HTMLCanvasElement): HTMLCanvasElement {
  const had = tilePictures.get(id);
  if (had?.look === look) return had.pic;
  const pic = draw();
  tilePictures.set(id, { look, pic });
  return pic;
}

export type P = [number, number];
export function lineCells(a: P, b: P): P[] {
  const out: P[] = [];
  let [x, y] = a;
  const dx = Math.abs(b[0] - x), dy = -Math.abs(b[1] - y), sx = x < b[0] ? 1 : -1, sy = y < b[1] ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push([x, y]);
    if (x === b[0] && y === b[1]) return out;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}
/** The cells of the filled box with corners a and b; `round` keeps those inside the ellipse that fits it. */
export function boxCells(a: P, b: P, round = false): P[] {
  const [x0, x1, y0, y1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  const [cx, cy, rx, ry] = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0 + 1) / 2, (y1 - y0 + 1) / 2];
  const out: P[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!round || ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) out.push([x, y]);
  return out;
}
/** A garment set's tile: the whole garment as the standing body wears it (where it differs from the bare body), from the images as they are painted. */
export function setPicture(set: string): HTMLCanvasElement {
  const item: Item = { name: set, slot: setSlot(set), parts: { set, color: PART_KEY as PaletteKey, accent: ACCENT_KEY as PaletteKey } };
  const draw = (items: Item[]) => drawBody({ ...typeLook(DEFAULT_TYPE), items }, poseAt(AUTHORED.idle, 0), 4, { face: 'neutral' }, 'idle', 0, { findCloth: (n) => shownOf(CLOTHES)[n], rig: true });
  const bare = draw([]), worn = draw([item]), px: { x: number; y: number; hex: string }[] = [];
  for (let y = 0; y < SPRITE_H; y++) for (let x = 0; x < SPRITE_W; x++) { const hex = worn.get(x, y); if (hex && hex !== bare.get(x, y)) px.push({ x, y, hex }); }
  const x0 = Math.min(...px.map((p) => p.x)), y0 = Math.min(...px.map((p) => p.y)), w = Math.max(1, Math.max(...px.map((p) => p.x)) - x0 + 1), hh = Math.max(1, Math.max(...px.map((p) => p.y)) - y0 + 1);
  const scale = Math.max(1, Math.min(S, Math.floor(52 / Math.max(w, hh))));
  const c = Object.assign(document.createElement('canvas'), { width: w * scale, height: hh * scale }), g = c.getContext('2d')!;
  for (const p of px) { g.fillStyle = p.hex; g.fillRect((p.x - x0) * scale, (p.y - y0) * scale, scale, scale); }
  return c;
}
/** A picture of an image: a layered one's layers drawn together, behind first. */
export function pictureOf(sheet: string, img: Img, scale: number, frame = 0): HTMLCanvasElement {
  if (!layered(sheet, img)) return thumb(img, scale, frame);
  const c = thumb(img, scale, 1);
  c.getContext('2d')!.drawImage(thumb(img, scale, 0), 0, 0);
  return c;
}
/** Where a variant lies on the image: by their placements (`data.x`, `data.y`, as body sprites keep them), else top left on top left. */
export const offsetOf = (a: Img, b: Img): P => {
  const n = (img: Img, k: 'x' | 'y') => (typeof img.data[k] === 'number' ? (img.data[k] as number) : 0);
  return [n(b, 'x') - n(a, 'x'), n(b, 'y') - n(a, 'y')];
};
/** A colour drawn halfway to the tint, so an onion skin never passes for paint. */
export function tinted(hex: string, tint: string): string {
  const c = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round((c(hex, i) + c(tint, i)) / 2)).join(' ')})`;
}
/** The rows a figure's picture has over the body window, up to the sprite's top: a tall hat, and its wearer jumping. */
export const OVERHEAD = BODY_WINDOW.y;
/** A figure (underlay.ts) in a facing at a frame, `scale` screen pixels a pixel, with OVERHEAD rows on top. */
export function figureCanvas(fig: Figure, facing: Facing, n: number, scale: number, get = fig.picture(facing, n)) {
  const { w, h: hh } = BODY_WINDOW, out = pixelCanvas(w, OVERHEAD + hh, scale);
  for (let y = -OVERHEAD; y < hh; y++) for (let x = 0; x < w; x++) {
    const c = get(x, y);
    if (c) { out.ctx.fillStyle = c; out.ctx.fillRect(x, y + OVERHEAD, 1, 1); }
  }
  return out;
}
