// Putting things on the island and painting them: which ground each group grows on, scattering
// them without crowding, and drawing a scene in one pass with shared shadows and higher ground
// in front hiding what stands behind it. Used by the flora page and the start page.
import type { Category } from '../flora/flora.ts';
import { SHADOW } from '../core/palette.ts';
import { edgeAt, rimOn, type Rim } from '../core/puppet.ts';
import { GLOW_ALPHA } from './daylight.ts';
import { rng } from '../../shared/random.ts';
import { drew } from '../../shared/stats.ts';
import { hiddenByGround, LEVEL_M, LEVEL_PX, SHADE, SHADOW_RUN, shadowAlpha, shadowStep, standingHeight, surfaceAt, TILE_H, TILE_W, toScreen, type HeightMap, type Surface, type TerrainImage } from './terrain.ts';

/** Where each group grows. Rocks may stand in the shallows; driftwood only lies on the beach. */
export const HOMES: Record<Category, Surface[]> = {
  palm: ['beach', 'sand', 'grass'],
  grass: ['sand', 'grass'],
  cactus: ['sand', 'rock'],
  jungle: ['grass'],
  rock: ['shallow', 'beach', 'sand', 'grass', 'rock', 'cave', 'dirt'],
  driftwood: ['beach'],
};
/** Room each needs round it, in metres. */
export const ROOM: Record<Category, number> = { palm: 1.3, cactus: 0.8, jungle: 1.1, grass: 0.5, rock: 0.9, driftwood: 1.1 };
const TALL: Category[] = ['palm', 'jungle', 'cactus'];

/** Standing somewhere on the map: `i`, `j` in metres, `level` the height of the ground there. */
export interface Spot { i: number; j: number; level: number }
export interface Scattered<T> extends Spot { item: T; seed: number; scale: number }

function cellsBySurface(map: HeightMap): Map<Surface, [number, number][]> {
  const cells = new Map<Surface, [number, number][]>();
  for (let j = 0; j < map.h; j++) for (let i = 0; i < map.w; i++) {
    const s = surfaceAt(map, i, j);
    cells.set(s, [...(cells.get(s) ?? []), [i, j]]);
  }
  return cells;
}

/** The middle of the dry land: where a person stands. */
export function middleOf(map: HeightMap): Spot {
  const cells = cellsBySurface(map);
  const dry = [...(cells.get('sand') ?? []), ...(cells.get('grass') ?? [])];
  const d = (c: [number, number]) => Math.hypot(c[0] + 0.5 - map.w / 2, c[1] + 0.5 - map.h / 2);
  const [i, j] = dry.sort((a, b) => d(a) - d(b))[0] ?? [map.w / 2, map.h / 2];
  return { i: i + 0.5, j: j + 0.5, level: standingHeight(map, i + 0.5, j + 0.5) };
}

/**
 * Scatters up to `count` things over the ground they belong on, clear of each other, and of
 * `clear` (where a person stands; nothing tall is put right in front of them).
 */
export function scatter<T extends { category: Category }>(map: HeightMap, pool: T[], count: number, seed: number, clear?: Spot): Scattered<T>[] {
  const cells = cellsBySurface(map);
  const random = rng(seed * 7919 + pool.length);
  const out: Scattered<T>[] = [];
  for (let tries = 0; out.length < count && tries < 800 && pool.length; tries++) {
    const item = pool[Math.floor(random() * pool.length)];
    const homes = HOMES[item.category].flatMap((s) => cells.get(s) ?? []);
    if (!homes.length) continue;
    const [ci, cj] = homes[Math.floor(random() * homes.length)];
    const i = ci + 0.2 + random() * 0.6;
    const j = cj + 0.2 + random() * 0.6;
    const r = ROOM[item.category];
    if (clear) {
      const near = Math.hypot(i - clear.i, j - clear.j);
      if (near < 0.9 + r * 0.5) continue;
      if (TALL.includes(item.category) && i + j > clear.i + clear.j && near < 3) continue;
    }
    if (out.some((p) => Math.hypot(p.i - i, p.j - j) < (ROOM[p.item.category] + r) * 0.6)) continue;
    out.push({ item, seed: Math.floor(random() * 8), scale: 0.8 + random() * 0.4, i, j, level: standingHeight(map, i, j) });
  }
  return out;
}

// ------------------------------------------------------------------ painting

export interface Pixels { data: Uint8ClampedArray; width: number; height: number }
/**
 * Anything with pixels. Its ground shadow is not in it: shadows are cast from the sun where it stands (`sunShadow`, `World`).
 * `glow`: it gives its own light, as a flame does: time of day, weather and lightning leave it as drawn, and it casts no shadow.
 */
export type Picture = { get(x: number, y: number): string | null; glow?: boolean };

const rgbaOf = (hex: string): [number, number, number, number] => [
  parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16),
  hex.length === 9 ? parseInt(hex.slice(7, 9), 16) : 255,
];

/** Lays a colour over a pixel, blending see-through colours. */
export function blend(image: Pixels, x: number, y: number, hex: string): void {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
  const [r, g, b, a] = rgbaOf(hex);
  const o = (y * image.width + x) * 4;
  const d = image.data;
  if (a === 255 || d[o + 3] === 0) {
    d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = Math.max(a, d[o + 3]);
    return;
  }
  const k = a / 255;
  d[o] = Math.round(r * k + d[o] * (1 - k));
  d[o + 1] = Math.round(g * k + d[o + 1] * (1 - k));
  d[o + 2] = Math.round(b * k + d[o + 2] * (1 - k));
}

/**
 * A picture's painted pixels, shadow aside, with their colours parsed: stamping walks these, not
 * the whole canvas, which is mostly empty. Worked out at a picture's first stamp, so a picture
 * must not change once it has been stamped.
 */
export interface Packed { n: number; xy: Int16Array; rgba: Uint8Array }
const packed = new WeakMap<Picture, Packed>();
export function packedOf(picture: Picture, w: number, h: number): Packed {
  const p = packed.get(picture);
  return p ?? drew('packed', () => pack(picture, w, h), (q) => q.n * 8);
}
function pack(picture: Picture, w: number, h: number): Packed {
  let p: Packed;
  const xy: number[] = [];
  const rgba: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const hex = picture.get(x, y);
    if (!hex || hex === SHADOW) continue;
    xy.push(x, y);
    const c = rgbaOf(hex);
    if (picture.glow) c[3] = GLOW_ALPHA;
    rgba.push(...c);
  }
  packed.set(picture, (p = { n: xy.length / 2, xy: Int16Array.from(xy), rgba: Uint8Array.from(rgba) }));
  return p;
}

/** Paints a picture's pixels, leaving out its ground shadow; `hide` can veto single pixels, and `shift` moves a row of the image sideways. Glowing ones are marked by their alpha. */
export function stamp(image: Pixels, picture: Picture, w: number, h: number, dx: number, dy: number, hide?: (x: number, y: number) => boolean, shift?: (y: number) => number): void {
  const { n, xy, rgba } = packedOf(picture, w, h);
  const d = image.data, iw = image.width;
  // Whole pixels as 32-bit words: an opaque or glowing pixel, or one over nothing, is one write.
  const px = wordsOf(image), words = new Uint32Array(rgba.buffer, rgba.byteOffset, n);
  // A picture wholly inside the image needs no pixel kept inside it.
  const within = !shift && dx >= 0 && dy >= 0 && dx + w <= iw && dy + h <= image.height;
  for (let k = 0; k < n; k++) {
    const y = xy[2 * k + 1] + dy;
    const x = xy[2 * k] + dx + (shift ? shift(y) : 0);
    if (!within && (x < 0 || y < 0 || x >= iw || y >= image.height)) continue;
    if (hide?.(x, y)) continue;
    const a = rgba[4 * k + 3], q = y * iw + x;
    if (a === 255 || a === GLOW_ALPHA || px[q] >>> 24 === 0) {
      px[q] = words[k];
      continue;
    }
    const o = q * 4, t = a / 255;
    d[o] = Math.round(rgba[4 * k] * t + d[o] * (1 - t));
    d[o + 1] = Math.round(rgba[4 * k + 1] * t + d[o + 1] * (1 - t));
    d[o + 2] = Math.round(rgba[4 * k + 2] * t + d[o + 2] * (1 - t));
  }
}
const words32 = new WeakMap<Uint8ClampedArray, Uint32Array>();
function wordsOf(image: Pixels): Uint32Array {
  let px = words32.get(image.data);
  if (!px) words32.set(image.data, (px = new Uint32Array(image.data.buffer, image.data.byteOffset, image.data.length >> 2)));
  return px;
}

/**
 * Every point of ground a picture's pixels shade, as map units from its foot, how dark (`shadowStep`), and how many metres up the shading pixel stands. Each painted pixel stands
 * upright over the foot's row, as high as it is drawn above it, and is sent away from the light. What is painted below the foot is
 * nearer ground the thing covers, so such a column stands on every row from its lowest pixel back to the foot's: a rock or a bush
 * shades from its whole base. Lying `flat`, each column stands on its own lowest pixel. Glowing pixels cast none.
 */
export function eachCast(picture: Picture, w: number, h: number, foot: { x: number; y: number }, flat: boolean, hit: (i: number, j: number, step: number, up: number) => void): void {
  const { n, xy, rgba } = packedOf(picture, w, h);
  const lowest = new Array<number>(w).fill(-1);
  for (let k = 0; k < n; k++) lowest[xy[2 * k]] = Math.max(lowest[xy[2 * k]], xy[2 * k + 1]);
  // How dark by the rows a pixel stands above its base, worked out once for the many pixels.
  const metres = LEVEL_M / LEVEL_PX, stepAt = Array.from({ length: Math.max(h, foot.y + 1) }, (_, rows) => shadowStep(rows * metres));
  for (let k = 0; k < n; k++) {
    if (rgba[4 * k + 3] === GLOW_ALPHA) continue;
    const x = xy[2 * k], y = xy[2 * k + 1], side = (x - foot.x) / TILE_W;
    const front = flat ? lowest[x] : Math.max(lowest[x], foot.y), rear = flat ? front : foot.y;
    for (let rest = front; rest >= rear; rest--) {
      const rows = Math.max(0, rest - y), up = rows * metres, back = (rest - foot.y) / TILE_H;
      hit(side + back + up * SHADOW_RUN[0], -side + back + up * SHADOW_RUN[1], stepAt[rows], up);
    }
  }
}

/**
 * Where the light past a point `up` metres over `base` (a level) lands, which on flat ground is at map point `i`, `j`: the first ground
 * in its way, and on a cliff's face also the level it meets it at (`face`). Null for a point inside higher ground, which shades nothing.
 */
export function rayLands(height: (i: number, j: number) => number, base: number, i: number, j: number, up: number): { i: number; j: number; face: number | null } | null {
  const ri = up * SHADOW_RUN[0], rj = up * SHADOW_RUN[1], n = Math.ceil(Math.hypot(ri, rj) * 16);
  for (let k = 0; k < n; k++) {
    const left = 1 - k / n, x = i - ri * left, y = j - rj * left, light = base + (up / LEVEL_M) * left, ground = height(x, y);
    if (ground < light) continue;
    if (!k && ground > light + 1) return null;
    return { i: x, j: y, face: k ? light : null };
  }
  // The foot of a thing beside a cliff may reach into it: not onto its top.
  return height(i, j) > base + 1 ? null : { i, j, face: null };
}

/**
 * Where a picture's shadow falls on flat ground, cast from the sun as `World` casts it over the terrain (`eachCast`). As x, y and how
 * dark in the picture's own frame; some may lie outside it.
 */
export function sunShadow(picture: Picture, w: number, h: number, foot: { x: number; y: number }, flat = false): Int16Array {
  const key = `${w},${h},${foot.x},${foot.y},${flat}`;
  const known = sunShadows.get(picture);
  if (known?.key === key) return known.xy;
  const steps = new Map<number, number>();
  eachCast(picture, w, h, foot, flat, (i, j, step) => {
    const sx = Math.round(foot.x + ((i - j) * TILE_W) / 2), sy = Math.round(foot.y + ((i + j) * TILE_H) / 2);
    const at = (sy + 0x8000) * 0x10000 + sx + 0x8000;
    steps.set(at, Math.max(step, steps.get(at) ?? 0));
  });
  const cast = Int16Array.from([...steps].flatMap(([at, step]) => [(at % 0x10000) - 0x8000, Math.floor(at / 0x10000) - 0x8000, step]));
  sunShadows.set(picture, { key, xy: cast });
  return cast;
}
const sunShadows = new WeakMap<Picture, { key: string; xy: Int16Array }>();
/** A see-through colour for a shadow's step, for showing it off the map: close to how `World` darkens the ground. */
export const shadowHex = (step: number) => SHADE + Math.round(255 * shadowAlpha(step)).toString(16).padStart(2, '0');

/**
 * A picture with its sun shadow on flat ground (`sunShadow`) in the shadow's colours where nothing is painted, for showing a thing
 * off the map, as the editors do. It answers outside the picture's own size too, where the shadow reaches. `shown` is painted in
 * place of the picture (with marks on it, say) while the shadow is the picture's.
 */
export function withSunShadow(picture: Picture, w: number, h: number, foot: { x: number; y: number }, flat = false, shown: Picture = picture): Picture & { bounds: { x0: number; y0: number; x1: number; y1: number } } {
  const xy = sunShadow(picture, w, h, foot, flat);
  const cast = new Map<number, string>();
  // The box round what is painted and its shadow.
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x: number, y: number) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (let k = 0; k < xy.length; k += 3) cast.set(xy[k + 1] * 0x10000 + xy[k], shadowHex(xy[k + 2])), grow(xy[k], xy[k + 1]);
  const { n, xy: painted } = packedOf(picture, w, h);
  for (let k = 0; k < n; k++) grow(painted[2 * k], painted[2 * k + 1]);
  return {
    bounds: { x0, y0, x1, y1 },
    get: (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? shown.get(x, y) : null) ?? cast.get(y * 0x10000 + x) ?? null,
  };
}

/**
 * Ground shadows are collected in one mask first and laid on the ground once, so where two
 * shadows overlap the ground is not darkened twice: the darker one counts. Each picture casts from the sun on flat ground (`sunShadow`).
 */
export function castShadow(mask: Uint8Array, mw: number, mh: number, picture: Picture, w: number, h: number, dx: number, dy: number, foot: { x: number; y: number }, flat = false): void {
  const xy = sunShadow(picture, w, h, foot, flat);
  for (let k = 0; k < xy.length; k += 3) {
    const tx = xy[k] + dx;
    const ty = xy[k + 1] + dy;
    if (tx >= 0 && ty >= 0 && tx < mw && ty < mh) mask[ty * mw + tx] = Math.max(mask[ty * mw + tx], xy[k + 2]);
  }
}
export function layShadow(image: Pixels, mask: Uint8Array): void {
  for (let p = 0; p < mask.length; p++) if (mask[p]) blend(image, p % image.width, Math.floor(p / image.width), shadowHex(mask[p]));
}

/** Where a spot on the map is on the terrain image. */
export function footOf(ground: TerrainImage, spot: Spot): { x: number; y: number } {
  const p = toScreen(spot.i, spot.j, spot.level);
  return { x: Math.round(ground.origin.x + p.x), y: Math.round(ground.origin.y + p.y) };
}

/** A footprint on the plan, in map units, with the order key to fall back on where two footprints do not decide. */
export interface PlanBox { x0: number; x1: number; y0: number; y1: number; key: number }

/**
 * One thing to paint: its picture, and where the picture's ground pixel goes. Things that are not
 * a point on the map, like a wall along an edge or a roof over cells, also give:
 *  - `box`, their footprint, so they are put in front of or behind others by the plan rather than by `i + j`;
 *  - `shadow`, the ground-image pixels they shade, each with how dark (`SHADOW_STEPS`), instead of a shadow cast from the picture as if it stood upright at `spot`;
 *  - `bases`, per picture pixel, the level of the ground it stands on, for hiding it behind nearer higher ground;
 *  - `cloth`, spread out on the ground (a blanket): painted onto it before the shadows, which fall on it as on the ground, and under every other thing;
 *  - `flat`, lying on the ground (someone asleep): each column of the picture rests on the ground at its lowest pixel, and casts its shadow from there.
 */
export interface Thing {
  spot: Spot; picture: Picture; w: number; h: number; foot: { x: number; y: number };
  box?: PlanBox;
  shadow?: ArrayLike<number>;
  /** Where it casts its shadow from, when that is not where it is: the ground under something in the air. */
  casts?: Spot;
  bases?: Float32Array;
  flat?: boolean;
  cloth?: boolean;
  /** A particle system attached to it (see particles.ts): sparks and the glow halo of a fire, a lantern's light. */
  fx?: Attach;
  /** Where ground in front hides it, it shows as a silhouette, every other pixel (the player's, so they can always be found). */
  silhouette?: boolean;
  /** The picture's first row under water, if it stands in some: from there down it wavers with the ripples. */
  under?: number;
  /** The lights on its edge, laid on as it is drawn: on figures the sky's, until `aimRims` (rim.ts) brings in the lamps round them. */
  rim?: readonly Rim[];
}

/** A picture's edge above row `under`: which of its packed pixels, and the way each faces. */
const edges = new WeakMap<Picture, { k: number; n: { x: number; y: number } }[]>();
function edgesOf(picture: Picture, w: number, { n, xy }: Packed, under = Infinity) {
  let made = edges.get(picture);
  if (made) return made;
  const open = (x: number, y: number) => { const c = x < 0 || y < 0 || x >= w ? null : picture.get(x, y); return !c || c === SHADOW; };
  edges.set(picture, (made = []));
  for (let k = 0; k < n; k++) {
    const facing = xy[2 * k + 1] < under && edgeAt(open, xy[2 * k], xy[2 * k + 1]);
    if (facing) made.push({ k, n: facing });
  }
  return made;
}
/** A thing's picture with its rim light as it is this frame: the light changes smoothly, so it is not kept. The plain one goes on casting the shadow. */
export function litPicture({ picture, w, h, rim, under }: Thing): Picture {
  if (!rim?.length) return picture;
  const plain = packedOf(picture, w, h), rgba = plain.rgba.slice(), lit: Picture = { get: (x, y) => picture.get(x, y) };
  for (const { k, n } of edgesOf(picture, w, plain, under)) {
    const light = rimOn(n, rim);
    if (light) for (let c = 0; c < 3; c++) rgba[4 * k + c] += (light.rgb[c] - rgba[4 * k + c]) * light.amount;
  }
  packed.set(lit, { ...plain, rgba });
  return lit;
}

/** A particle system attached to a picture: the point it sits at, in the picture's pixels, and the system's id. */
export interface Attach { x: number; y: number; system: string }

/** Paints the island with everything on it: ground, all shadows at once, then things back to front. */
export function paintIsland(map: HeightMap, ground: TerrainImage, things: Thing[]): Pixels {
  const image: Pixels = { data: new Uint8ClampedArray(ground.rgba), width: ground.w, height: ground.h };
  const placed = things.map((t) => {
    const dx = footOf(ground, t.spot).x - t.foot.x;
    const dy = footOf(ground, t.spot).y - t.foot.y;
    return { ...t, dx, dy };
  });
  const mask = new Uint8Array(image.width * image.height);
  for (const t of placed) castShadow(mask, image.width, image.height, t.picture, t.w, t.h, t.dx, t.dy, t.foot, t.flat);
  layShadow(image, mask);
  placed.sort((a, b) => a.spot.i + a.spot.j - (b.spot.i + b.spot.j));
  for (const t of placed) stamp(image, t.picture, t.w, t.h, t.dx, t.dy, (x, y) => hiddenByGround(map, ground, x, y, t.spot.i, t.spot.j, t.spot.level));
  return image;
}
