// Garments painted whole, in the game's `clothes` sheet: an image `<catalogue id>-<m|f>-<view>` per wardrobe item, body frame
// and drawn view, the item as the slim body wears it standing (its top left at its data `x`, `y` in the body window, as the
// body sprites). Its pixels cover the body as painted, so nothing under them shows through.
// The rig moves it (body-sprites.ts drawBody): `cutCloth` gives each pixel to the body piece under it standing (a pixel off the
// body to the nearest), and what lies on the near limb becomes that limb's pieces, laid on its bones as the body's rig pieces
// are, for both limbs as they are. With data `skirt`, what hangs below the hips is one piece over both legs.
import { hexOfColor, sheet, swapped, type Img } from '../core/images.ts';
import { BODY_WINDOW as B, SPRITE_W, SPRITE_H } from '../core/puppet.ts';

export const CLOTHES = 'clothes';
/** A garment's image: `recipe-tops-0-f-4`. */
export const clothName = (id: string, frame: 'm' | 'f', view: number) => `${id}-${frame}-${view}`;
export const fromClothes = (name: string): Img | undefined => sheet(CLOTHES).images[name];

/** The bare body standing, per sprite pixel: the piece on top (`torso`, `head`, `upperArmL`, `handR`, …), every piece laid there, and whether the torso lies there. */
export interface Owners { top: (string | null)[]; all: string[][]; torso: Uint8Array }
export const blankOwners = (): Owners => {
  const N = SPRITE_W * SPRITE_H;
  return { top: new Array(N).fill(null), all: Array.from({ length: N }, () => []), torso: new Uint8Array(N) };
};

const LIMB = /^(upperArm|forearm|hand|thigh|shin|foot)([LR])$/;
const LEG = /^(thigh|shin|foot)/;

/** An image with its named colours swapped (`{ white: 'blue' }`), as an item's colour swap does its stamps. */
export const swappedImg = (img: Img, swap?: Record<string, string>): Img => !swap || !Object.keys(swap).length ? img
  : { ...img, colors: img.colors.map((c) => (c.name ? { hex: hexOfColor(img.palette, c, swap), name: swapped(c.name, swap) } : c)) };

/**
 * A garment image cut into the pieces it is laid in, by piece id: `torso`, the near limbs' `upperArm`, `forearm`, `thigh` and
 * `shin` (data `side` the limb), and `skirt` where `hipY` is given (the sprite row below which it hangs). A pixel goes with the
 * piece on top of the body there (a hand's with the torso but at the wrist, a foot's with the shin), and with a near leg under it too, so a leg
 * swinging out from under the torso is clothed; a pixel off the body goes with the nearest of the garment's on it. Torso the
 * garment covers in its row but an arm hides standing is filled from the nearest of its torso pixels in that row, so a swinging
 * arm uncovers cloth, not the body.
 */
export function cutCloth(img: Img, owners: Owners, near: { arm: 'L' | 'R'; leg: 'L' | 'R' }, hipY: number | null): Map<string, Img> {
  const ox = B.x + (Number(img.data.x) || 0), oy = B.y + (Number(img.data.y) || 0), stride = img.w * img.frames;
  const sets = new Map<string, Map<number, number>>();
  const add = (piece: string, i: number, c: number) => {
    if (!sets.has(piece)) sets.set(piece, new Map());
    sets.get(piece)!.set(i, c);
  };
  /** The piece a body piece's pixel of the garment goes with, or null for the far limb's. */
  const pieceOf = (o: string, Y: number): string | null => {
    const limb = o.match(LIMB);
    if (hipY !== null && Y > hipY && (!limb || LEG.test(o))) return 'skirt';
    if (!limb || limb[1] === 'hand') return 'torso';
    if (limb[2] !== near[LEG.test(o) ? 'leg' : 'arm']) return null;
    return limb[1] === 'foot' ? 'shin' : limb[1];
  };
  const first = new Map<number, string | null>(), off: [number, number][] = [];
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const c = img.px[y * stride + x], X = ox + x, Y = oy + y, i = Y * SPRITE_W + X;
    if (!c || X < 0 || Y < 0 || X >= SPRITE_W || Y >= SPRITE_H) continue;
    let top = owners.top[i];
    if (!top) { off.push([i, c]); continue; }
    // A hand over its forearm at the wrist: a sleeve's cuff.
    if (top.startsWith('hand') && owners.all[i].includes(`forearm${top.slice(-1)}`)) top = `forearm${top.slice(-1)}`;
    const piece = pieceOf(top, Y);
    first.set(i, piece);
    if (piece) add(piece, i, c);
    for (const o of owners.all[i]) {
      const under = LEG.test(o) ? pieceOf(o, Y) : null;
      if (under && under !== piece) add(under, i, c);
    }
  }
  // Off the body: with the nearest of the garment's pixels on it (the torso where it has none near).
  for (const [i, c] of off) {
    const X = i % SPRITE_W, Y = Math.floor(i / SPRITE_W);
    let best: string | null | undefined, bd = Infinity;
    for (const [j, piece] of first) {
      const d = (j % SPRITE_W - X) ** 2 + (Math.floor(j / SPRITE_W) - Y) ** 2;
      if (d < bd) { bd = d; best = piece; }
    }
    const piece = best === undefined || bd > 64 ? pieceOf('torso', Y) : best;
    if (piece) add(piece, i, c);
  }
  const torso = sets.get('torso');
  if (torso) {
    const fill: [number, number][] = [];
    for (let i = 0; i < owners.top.length; i++) {
      if (!owners.torso[i] || torso.has(i) || !/^(upperArm|forearm|hand)/.test(owners.top[i] ?? '')) continue;
      const Y = Math.floor(i / SPRITE_W), X = i % SPRITE_W;
      let best = -1, bd = Infinity;
      for (const j of torso.keys()) if (Math.floor(j / SPRITE_W) === Y && Math.abs((j % SPRITE_W) - X) < bd) { best = j; bd = Math.abs((j % SPRITE_W) - X); }
      if (best >= 0) fill.push([i, torso.get(best)!]);
    }
    for (const [i, c] of fill) torso.set(i, c);
  }
  const out = new Map<string, Img>();
  for (const [piece, px] of sets) {
    const xs = [...px.keys()].map((i) => i % SPRITE_W), ys = [...px.keys()].map((i) => Math.floor(i / SPRITE_W));
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 + 1, h = Math.max(...ys) - y0 + 1, own = new Uint8Array(w * h);
    for (const [i, c] of px) own[(Math.floor(i / SPRITE_W) - y0) * w + (i % SPRITE_W) - x0] = c;
    const side = LEG.test(piece) ? near.leg : piece === 'torso' || piece === 'skirt' ? undefined : near.arm;
    out.set(piece, { ...img, name: `${img.name}-${piece}`, w, h, frames: 1, fps: 0, px: own, points: {}, data: { x: x0 - B.x, y: y0 - B.y, ...(side && { side }) } });
  }
  return out;
}

// ---- shared cloth parts ----
// A garment can instead be made of shared parts (Item.parts): each painted once per body piece in grey (`PART_KEY`), as an
// image `<part>-on-<body piece image>` (`thigh-on-thigh-slim-4`, `waist-on-torso-slim-f-4`) where it lies on that piece
// standing, and drawn in the garment's colour. They are pasted onto the body piece before the rig lays it, so they move as it does.

/** The colour parts are painted in, swapped for the garment's. */
export const PART_KEY = 'grey';
/** A part's image on a body piece's image. */
export const partName = (part: string, body: string) => `${part}-on-${body}`;

const dressedCache = new WeakMap<Img, Map<string, { parts: Img[]; img: Img }>>();
/**
 * A body piece's image (`base`, named `body`) with the worn items' parts on it, in the items' order, each in its item's colour;
 * the image itself where none lies on it. Kept while the images are the same, so the rig's upscaling is kept too.
 */
export function dressedImg(base: Img | undefined, body: string, items: { parts?: { ids: string[]; color: string } }[], findCloth: (name: string) => Img | undefined): Img | undefined {
  if (!base) return base;
  const found = items.flatMap((i) => (i.parts?.ids ?? []).map((id) => ({ img: findCloth(partName(id, body)), color: i.parts!.color }))).filter((o): o is { img: Img; color: string } => !!o.img);
  if (!found.length) return base;
  const key = found.map((o) => `${o.img.name}:${o.color}`).join('|'), byKey = dressedCache.get(base) ?? new Map<string, { parts: Img[]; img: Img }>();
  dressedCache.set(base, byKey);
  const hit = byKey.get(key);
  if (hit && hit.parts.every((p, k) => p === found[k].img)) return hit.img;
  const layers = [base, ...found.map((o) => swappedImg(o.img, { [PART_KEY]: o.color }))];
  const at = (i: Img) => [Number(i.data.x) || 0, Number(i.data.y) || 0];
  const x0 = Math.min(...layers.map((i) => at(i)[0])), y0 = Math.min(...layers.map((i) => at(i)[1]));
  const w = Math.max(...layers.map((i) => at(i)[0] + i.w)) - x0, h = Math.max(...layers.map((i) => at(i)[1] + i.h)) - y0;
  const colors: Img['colors'] = [{ hex: '#000000' }], slot = new Map<string, number>(), px = new Uint8Array(w * h);
  for (const l of layers) {
    const [lx, ly] = at(l), stride = l.w * l.frames;
    for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) {
      const c = l.px[y * stride + x];
      if (!c) continue;
      const sc = l.colors[c], hex = hexOfColor(l.palette, sc);
      let k = slot.get(hex);
      if (k === undefined) { k = colors.length; slot.set(hex, k); colors.push(sc.name ? { hex, name: sc.name } : { hex }); }
      px[(ly - y0 + y) * w + lx - x0 + x] = k;
    }
  }
  const img: Img = { ...base, w, h, frames: 1, fps: 0, px, colors, points: {}, data: { ...base.data, x: x0, y: y0 } };
  byKey.set(key, { parts: found.map((o) => o.img), img });
  return img;
}
