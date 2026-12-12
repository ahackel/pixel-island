// Hairstyles painted by hand: the `hair` sheet (images/hair.png), painted in grey and drawn in a character's hair colour.
// An image `hair-<style>-<head>-<view>` per head shape and drawn view (0, 3, 4, 6, 7), each the head frame's size
// (puppet.ts HEAD_FRAME) round its pivot, the head's anchor (HEAD_FRAME ax, ay), so it lies on the head as the puppet lays hair; `-back` adds what hangs behind the body there, and
// `-left` (views 0, 3, 7) an uneven style seen from the left. The style is a hair id (base.ts HAIR_STYLES, catalog.ts).
// No glob, so scripts can read it under plain Node (with scripts/hooks.mjs).
import hairSheet from './images/hair.png?sheet';
import { cellOfName, framed, names, sheet } from '../core/images.ts';
import type { PaletteKey } from '../core/palette.ts';
import { HEAD_FRAME, type Item, type Stamp } from '../core/puppet.ts';

/** The painted hairstyles: the `hair` sheet. */
export const HAIR = sheet('hair', hairSheet);
/** The colour hair is painted in, which a character's hair colour takes the place of. */
export const HAIR_KEY: PaletteKey = 'grey';
/** The drawn views an item keeps its own stamps for, by the view's number. */
export const HAIR_VIEWS = { 4: 'S', 6: 'N', 7: 'E' } as const;

const cache = new Map<string, Item | null>();
/** A painted hairstyle for a head shape in a colour; undefined when that head shape has none painted. */
export function paintedHair(style: string, head: string, color: PaletteKey): Item | undefined {
  const id = `${style}|${head}|${color}`;
  if (!cache.has(id)) cache.set(id, build(style, head, color));
  return cache.get(id) ?? undefined;
}

function build(style: string, head: string, color: PaletteKey): Item | null {
  const stamp = (view: number, kind = ''): Stamp | undefined => {
    const img = HAIR.images[`hair-${style}-${head}-${view}${kind}`];
    return img && names(framed(img, HEAD_FRAME.w, HEAD_FRAME.h, { x: HEAD_FRAME.ax, y: HEAD_FRAME.ay })).map((row) => row.map((n) => {
      const c = n ? cellOfName(n) : null;
      return c && c.key === HAIR_KEY ? { ...c, key: color } : c;
    }));
  };
  const front = stamp(0), back = stamp(3);
  if (!front || !back) return null;
  const blank = (): Stamp => Array.from({ length: HEAD_FRAME.h }, () => Array(HEAD_FRAME.w).fill(null));
  /** A view's own stamp and what of it hangs behind the body. */
  const own = (view: number, kind = '') => {
    const h = stamp(view, kind), behind = stamp(view, `${kind}-back`);
    return h && { head: h, ...(behind ? { behind } : {}) };
  };
  const name = HAIR.images[`hair-${style}-${head}-0`].data.name;
  const item: Item = { name: typeof name === 'string' ? name : style, slot: 'hair', head: { front, back } };
  const bf = stamp(0, '-back'), bb = stamp(3, '-back');
  if (bf || bb) item.headBehind = { front: bf ?? blank(), back: bb ?? blank() };
  for (const [view, key] of Object.entries(HAIR_VIEWS)) {
    const v = own(Number(view));
    if (v) (item.views ??= {})[key] = v;
  }
  for (const [view, key] of [[0, 0], [3, 3], [7, 'E']] as const) {
    const v = own(view, '-left');
    if (v) (item.left ??= {})[key] = v;
  }
  return item;
}
