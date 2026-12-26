// What a character holds in the hand: the wardrobe's tools (the `wear` sheet, images/wear.png, an image `sprite-<name>-<n>` each,
// its front and back views as frames, in named colours that can be swapped) and any image of a game's own (`heldItem`).
// No glob, so scripts can read it under plain Node (with scripts/hooks.mjs).
import wearSheet from './images/wear.png?sheet';
import { cells, framed, picture, sheet, type Img } from '../core/images.ts';
import type { Cell } from '../core/palette.ts';
import { HOLDS, TOOL_FRAME, type Hold, type Item, type Stamp, type StampPair } from '../core/puppet.ts';

export const WEAR = sheet('wear', wearSheet);
/** From a wear image's pivot to the hand it is painted in, by view. */
const HAND = { front: { x: -5, y: -12 }, back: { x: 5, y: -12 } };

/** Tall tools stand on the ground beside the body; short ones are carried in the hand. */
function holdOf(pair: StampPair): Hold {
  const rows = pair.front.map((row) => row.some(Boolean));
  return rows.lastIndexOf(true) - rows.indexOf(true) >= 26 ? 'staff' : 'hang';
}

const isHold = (v: unknown): v is Hold => HOLDS.includes(v as Hold);

/** A `wear` image as a tool, held as its data `hold` says, else by its height. */
export function toolItem(img: Img): Item {
  const stamp = (side: 'front' | 'back'): Stamp =>
    cells(framed(img, TOOL_FRAME.w, TOOL_FRAME.h, { x: TOOL_FRAME.ax - HAND[side].x, y: TOOL_FRAME.ay - HAND[side].y }), side === 'front' ? 0 : 1);
  const tool = { front: stamp('front'), back: stamp('back') };
  return { name: String(img.data.name ?? img.name), slot: 'tool', tool, hold: isHold(img.data.hold) ? img.data.hold : holdOf(tool), gripDx: gripOf(tool) };
}

/**
 * An image as a tool held in the hand, in its own colours. Its `grip` point is where the fist closes (by default just over the
 * middle of its top, so it hangs from the hand), its data `hold` how it is held (`HOLDS`, by default `hang`), its `fx` point and
 * data the particle system it carries.
 */
export function heldItem(img: Img): Item {
  const p = picture(img, 0), top = (y: number) => Array.from({ length: img.w }, (_, x) => x).filter((x) => p.get(x, y));
  const row = Array.from({ length: img.h }, (_, y) => y).find((y) => top(y).length) ?? 0, across = top(row);
  const grip = img.points.grip ?? { x: across[across.length >> 1] ?? 0, y: row - 1 };
  const stamp: Stamp = Array.from({ length: TOOL_FRAME.h }, () => Array<Cell | null>(TOOL_FRAME.w).fill(null)), dx = TOOL_FRAME.ax - grip.x, dy = TOOL_FRAME.ay - grip.y;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const hex = p.get(x, y);
    if (hex && stamp[y + dy] && x + dx >= 0 && x + dx < TOOL_FRAME.w) stamp[y + dy][x + dx] = { key: 'wood', shade: false, hex };
  }
  const at = img.points.fx && { x: img.points.fx.x + dx, y: img.points.fx.y + dy };
  return {
    name: img.name, slot: 'tool', tool: { front: stamp, back: stamp }, hold: isHold(img.data.hold) ? img.data.hold : 'hang', gripDx: { front: 0, back: 0 },
    ...(at && typeof img.data.fx === 'string' && { fx: { system: img.data.fx, front: at, back: at } }),
  };
}

/** Finds the shaft: the middle painted column in the rows around the grip. */
function gripOf(pair: StampPair): { front: number; back: number } {
  const offset = (stamp: Stamp): number => {
    const columns: number[] = [];
    for (let row = TOOL_FRAME.ay - 4; row <= TOOL_FRAME.ay + 2; row++) {
      stamp[row]?.forEach((cell, col) => {
        if (cell) columns.push(col);
      });
    }
    if (!columns.length) return 0;
    columns.sort((a, b) => a - b);
    return columns[Math.floor(columns.length / 2)] - TOOL_FRAME.ax;
  };
  return { front: offset(pair.front), back: offset(pair.back) };
}
