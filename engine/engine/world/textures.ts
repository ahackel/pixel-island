// Textures for the faces of walls and steps, and for floors: images of the `textures` sheet (world/images/textures.png,
// painted in the image editor; a game's own `textures` sheet adds and overrides by name). A wall texture is one cell
// edge wide (16 pixels) and a room high (40, five levels), its top and foot painted in; a face stands it on its foot,
// a shorter face showing its lower part and a taller one stacking it again above. Its frames are variants: each edge
// (and each stack up it) takes one by a hash of where it lies, so a face looks the same every time. A face is sampled
// by where a pixel is along the outline of the floor (`a`, in pixels) and up from its foot (`v`), so the faces of
// neighbouring cells and walls run on without a seam. A floor texture is one cell of floor. Colours are palette names,
// so a `swap` paints a texture in other colours (stone in the cave's).
import raw from './images/textures.png?sheet';
import { hexOfColor, sheet } from '../core/images.ts';
import { h01, rgbOf, type Rgb } from './faces.ts';

export interface Texture {
  /** The colour `a` pixels along and `v` up a face (or across and down a floor); null where nothing is painted. */
  at(a: number, v: number): Rgb | null;
}

/** Stone in the dark: the textures' neutral greys in the cave's tones. */
export const CAVE_STONE: Record<string, string> = { neutral: 'cave' };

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
    at(a, v) {
      const x = Math.floor(a), y = Math.floor(v);
      const f = frames > 1 ? Math.floor(h01(seed, Math.floor(x / w), Math.floor(y / h)) * frames) : 0;
      return rgbs[img.px[(h - 1 - mod(y, h)) * stride + f * w + mod(x, w)]];
    },
  }));
  return t;
}
