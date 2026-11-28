// What the image editor draws faintly under an image while it is painted (an onion skin): for wardrobe items the body,
// for faces the head. `under(ctx, x, frame)` draws it for one frame with its left edge at x.
import type { Img } from '../../engine/core/images.ts';

export type Underlay = (ctx: CanvasRenderingContext2D, x: number, frame: number) => void;

/** The onion skin of an image of a sheet, or null for none. */
export function underlayOf(_sheet: string, _img: Img): Underlay | null {
  return null;
}
