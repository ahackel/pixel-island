// Hairstyles painted by hand: the `hair` sheet (images/hair.png), painted in neutral grey and drawn in a character's hair colour.
// An image `hair-<name>-<view>` per drawn view (0, 3, 4, 6, 7) for the round head (another head shape's is refitted from it,
// base.ts headItemFor), each the head frame's size
// (puppet.ts HEAD_FRAME) round its pivot, the head's anchor (HEAD_FRAME ax, ay), so it lies on the head as the puppet lays hair.
// Its frame 0 is the hair over the head, frame 1 what hangs behind the body (empty for none), painted together as layers.
// Facing left, a style is its painting mirrored. The name is the style's hair id (base.ts HAIR_STYLES, catalog.ts),
// or a short one of its own (`hair-buzz-0`) whose view 0 image keeps the hair id as its `style` data.
// Beards are painted here too, the same way: an image `<beard id>-<view>` (`beard-goatee-0`), its frame 1 what hangs behind the body.
// No glob, so scripts can read it under plain Node (with scripts/hooks.mjs).
import hairSheet from './images/hair.png?sheet';
import { alphaOf, cellOfName, framed, indexAt, names, sheet, type Img } from '../core/images.ts';
import type { PaletteKey } from '../core/palette.ts';
import { HEAD_FRAME, type Item, type Stamp } from '../core/puppet.ts';

/** The painted hairstyles: the `hair` sheet. */
export const HAIR = sheet('hair', hairSheet);
/** The colour hair is painted in, which a character's hair colour takes the place of. */
export const HAIR_KEY: PaletteKey = 'neutral';
/** The drawn views an item keeps its own stamps for, by the view's number. */
export const HAIR_VIEWS = { 4: 'S', 6: 'N', 7: 'E' } as const;

/** Where a style's images are named from (`hair-buzz`): its own name, else the one whose view 0 image keeps it as `style`. */
export function hairBase(images: Record<string, Img>, style: string): string {
  const own = Object.keys(images).find((n) => n.endsWith('-0') && images[n].data.style === style);
  return own ? own.slice(0, -2) : `hair-${style}`;
}

const cache = new Map<string, Item | null>();
/** A painted hairstyle (or beard, by its id) for the round head in a colour; undefined when it is not painted. */
export function paintedHair(style: string, color: PaletteKey, slot: 'hair' | 'beard' = 'hair'): Item | undefined {
  const id = `${slot}|${style}|${color}`;
  if (!cache.has(id)) cache.set(id, hairOf(HAIR.images, style, color, slot));
  return cache.get(id) ?? undefined;
}

/**
 * A hairstyle (or beard, by its id) for the round head in a colour from a hair sheet's images (the image editor's, while they are
 * painted); null when not painted.
 */
export function hairOf(images: Record<string, Img>, style: string, color: PaletteKey, slot: 'hair' | 'beard' = 'hair'): Item | null {
  const base = slot === 'beard' ? style : hairBase(images, style);
  /** A view's stamp over the head (layer 0) or behind the body (layer 1); undefined where it has none. */
  const stamp = (view: number, layer = 0): Stamp | undefined => {
    const img = images[`${base}-${view}`];
    if (!img || layer >= img.frames) return undefined;
    const at = framed(img, HEAD_FRAME.w, HEAD_FRAME.h, { x: HEAD_FRAME.ax, y: HEAD_FRAME.ay });
    const rows = names(at, layer).map((row, y) => row.map((n, x) => {
      const c = n ? cellOfName(n) : null, a = c ? alphaOf(at.colors[indexAt(at, layer, x, y)]) : 255;
      // A pixel painted see-through blends with what is under it.
      return c && { ...c, ...(c.key === HAIR_KEY && { key: color }), ...(a < 255 && { mix: a / 255 }) };
    }));
    return rows.some((row) => row.some(Boolean)) || !layer ? rows : undefined;
  };
  const front = stamp(0), back = stamp(3);
  if (!front || !back) return null;
  const blank = (): Stamp => Array.from({ length: HEAD_FRAME.h }, () => Array(HEAD_FRAME.w).fill(null));
  /** A view's own stamp and what of it hangs behind the body. */
  const own = (view: number) => {
    const h = stamp(view), behind = stamp(view, 1);
    return h && { head: h, ...(behind ? { behind } : {}) };
  };
  const { name } = images[`${base}-0`].data;
  const item: Item = { name: typeof name === 'string' ? name : style, slot, head: { front, back }, painted: true };
  const bf = stamp(0, 1), bb = stamp(3, 1);
  if (bf || bb) item.headBehind = { front: bf ?? blank(), back: bb ?? blank() };
  for (const [view, key] of Object.entries(HAIR_VIEWS)) {
    const v = own(Number(view));
    if (v) (item.views ??= {})[key] = v;
  }
  return item;
}
