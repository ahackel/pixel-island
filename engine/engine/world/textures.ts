// Textures for the faces of walls and steps, and for floors: images of the `textures` sheet (world/images/textures.png,
// painted in the image editor; a game's own `textures` sheet adds and overrides by name). A wall texture is one cell
// edge wide (16 pixels) and a room high (40, five levels), its top and foot painted in; a face stands it on its foot,
// a shorter face showing its lower part and a taller one stacking it again above. Its frames are variants: each edge
// (and each stack up it) takes one by a hash of the edge (`edgeKey`), so a face looks the same every time, and half are
// mirrored. A face is sampled by where a pixel is along it (`a`, in pixels) and up from its foot (`v`). A floor texture
// is one cell of floor, or, with `screen` in its data, a picture of the floor as seen, pixel for pixel. Colours are palette names, so a `swap` paints a texture in other colours (stone in the cave's).
import raw from './images/textures.png?sheet';
import { hexOfColor, sheet } from '../core/images.ts';
import { h01, rgbOf, type Rgb } from './faces.ts';

export interface Texture {
  /** A floor painted as it looks on the screen (the image's data `screen: true`): sampled by screen pixel, not by where on the cell. */
  screen: boolean;
  /**
   * The colour `a` pixels along and `v` up a face (or across and down a floor); null where nothing is painted. `key` names
   * the tile the pixel is in, which picks its variant: a face's edge (`edgeKey`); by default the tile `a` counts along.
   * Without `mirror`, no tile is mirrored, so a texture runs on from tile to tile (a cave's rock walls).
   */
  at(a: number, v: number, key?: number, mirror?: boolean): Rgb | null;
}

/** A cell edge as a texture's tile key: each edge its own variant, wherever it runs. */
export const edgeKey = (i: number, j: number, side: 0 | 1) => (i * 8192 + j) * 2 + side;

/** Stone in the dark: the textures' neutral greys in the cave's tones. */
export const CAVE_STONE: Record<string, string> = { neutral: 'cave' };
/** Natural rock (`rock`) in the dark. */
const CAVE_ROCK: Record<string, string> = {
  cream: 'warm', 'neutral+': 'neutral', warm: 'warm-', neutral: 'neutral-', 'neutral-': 'cave', 'cool-': 'cave-', 'brown-': 'black', cool: 'neutral-',
  'grass-': 'leaf-', 'leaf-': 'green-', grass: 'leaf-',
};

const mod = (n: number, m: number) => ((n % m) + m) % m;
const seedOf = (name: string) => [...name].reduce((s, ch) => Math.imul(s, 31) + ch.charCodeAt(0), 7);

const made = new Map<string, Texture>();
/** A texture of the `textures` sheet by name, its colours swapped by `swap` (as images' are). Made once per name and swap. */
export function texture(name: string, swap?: Record<string, string>): Texture {
  const key = `${name} ${JSON.stringify(swap ?? {})}`;
  let t = made.get(key);
  if (t) return t;
  const img = sheet('textures', raw).images[name];
  if (!img) throw new Error(`the textures sheet has no image ${name}`);
  const rgbs = img.colors.map((c, i) => (i ? rgbOf(hexOfColor(img.palette, c, swap)) : null));
  const { w, h, frames } = img, stride = w * frames, seed = seedOf(name);
  made.set(key, (t = {
    screen: img.data.screen === true,
    at(a, v, key, mirror = true) {
      const x = Math.floor(a), y = Math.floor(v), col = key ?? Math.floor(x / w), row = Math.floor(y / h);
      const f = frames > 1 ? Math.floor(h01(seed, col, row) * frames) : 0;
      // Half the tiles are mirrored, for more variety (a trial on every texture).
      const flip = mirror && h01(seed + 1, col, row) < 0.5;
      return rgbs[img.px[(h - 1 - mod(y, h)) * stride + f * w + (flip ? w - 1 - mod(x, w) : mod(x, w))]];
    },
  }));
  return t;
}

/**
 * The faces of natural rock, cliffs and cave walls alike: the sheet's `rock`, painted as seen on the screen (`screen`), so
 * it runs on round corners, or `stone` in a game that has none.
 */
export const rockTexture = (dark: boolean): Texture =>
  sheet('textures', raw).images.rock ? texture('rock', dark ? CAVE_ROCK : undefined) : texture('stone', dark ? CAVE_STONE : undefined);
