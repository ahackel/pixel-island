// The beach the wardrobe stands on: the island's dry sand, and painting someone with their shadow on it.
import { createHeightMap, renderTerrain, TILE_H, TILE_W } from '../world/terrain.ts';
import { setPixel } from '../../shared/pixels.ts';
import type { withSunShadow } from '../world/island.ts';

/** Dry beach sand as on the island, w by h pixels. */
export function sand(w: number, h: number): ImageData {
  // Flat ground, a square map standing on its corner with the picture inside it; a level over the water, so it is not wet,
  // and well inside its edges, which slope to the sea.
  const n = Math.ceil(w / TILE_W + h / TILE_H) + 7, map = { ...createHeightMap(n, n, 1), paint: new Uint8Array(n * n).fill(1) };
  const ground = renderTerrain(map, { w, h, origin: { x: Math.round(w / 2), y: -Math.ceil(w / 4) - 3 * TILE_H } });
  return new ImageData(ground.rgba as Uint8ClampedArray<ArrayBuffer>, w, h);
}

/** The survivor's place in the sprite, and how much wider a canvas is for the shadow. */
export const FIGURE = { x: 14, y: 0, w: 36, h: 56 }, SHADOW_W = 34;

/** Paints a canvas anew with someone (or something) and their shadow, from the point x, y of their picture. */
export function paintCast(ctx: CanvasRenderingContext2D, cast: Pick<ReturnType<typeof withSunShadow>, 'get'>, x0 = FIGURE.x, y0 = FIGURE.y): void {
  const { width, height } = ctx.canvas, image = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const c = cast.get(x + x0, y + y0);
    if (c) setPixel(image, x, y, c);
  }
  ctx.putImageData(image, 0, 0);
}
