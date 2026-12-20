// Garments painted whole, in the game's `clothes` sheet: an image `<catalogue id>-<m|f>-<view>` per wardrobe item, body frame
// and drawn view, the item as the slim body wears it standing (its top left at its data `x`, `y` in the body window, as the
// body sprites). Its pixels cover the body as painted, so nothing under them shows through.
// The rig moves it (body-sprites.ts drawBody): `cutCloth` gives each pixel to the body piece under it standing (a pixel off the
// body to the nearest), and what lies on the near limb becomes that limb's pieces, laid on its bones as the body's rig pieces
// are, for both limbs as they are. With data `skirt`, what hangs below the hips is one piece over both legs.
import { hexOfColor, paintedBox, sheet, splitName, swapped, type Img } from '../core/images.ts';
import { PALETTE, type PaletteKey } from '../core/palette.ts';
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
// A garment can instead be made of a set of parts (Item.parts, `length` how far down the legs they reach): each part painted once
// per body piece in neutral grey (`PART_KEY`), as an image `<set>-<part>-<the body piece image's type and view>`
// (`bottom-trousers-thigh-slim-4`, `bottom-trousers-waist-slim-f-4`). A set's name is its slot, then one word (`top-hoodie`):
// the slot says what it is, and which parts it has where it lies on that piece standing, and drawn in the garment's colour.
// They are pasted onto the body piece before the rig lays it, so they move as it does.

/** The colour parts are painted in, swapped for the garment's. */
export const PART_KEY = 'neutral';
/** The colour a part's trim is painted in (cuffs, collars, stripes), swapped for the garment's accent, or its colour without one. */
export const ACCENT_KEY = 'pink';
/**
 * Pasted onto a body piece, a cloth part's colour carries its palette colour's place on its hex (`#8a5ec10f`): the body's own
 * pixels are read by colour as skin and the like (body-sprites.ts readPixel), and a cloth colour can be one of those; and one hex
 * can be several colours' (grey's base is navy's light), so a far limb's darker tone is found down the right one.
 */
export const clothHex = (hex: string, key: string): string => {
  const n = PALETTE_KEYS.indexOf(key as PaletteKey);
  return hex + (n < 0 ? 'ff' : n.toString(16).padStart(2, '0'));
};
/** The palette colour a cloth hex (`clothHex`) was painted in, if it was one. */
export const clothKey = (hex: string): PaletteKey | undefined => PALETTE_KEYS[parseInt(hex.slice(7, 9), 16)];
const PALETTE_KEYS = Object.keys(PALETTE) as PaletteKey[];
/** The body piece each part is painted on. */
export const PART_ON: Record<string, string> = { waist: 'torso', thigh: 'thigh', shin: 'shin', torso: 'torso', upperArm: 'upperArm', forearm: 'forearm', foot: 'foot', boot: 'shin' };
/** Each slot's parts, front first as the rig draws them (the torso over the legs, a shin over its thigh). */
const SLOT_PARTS: Record<string, string[]> = { bottom: ['waist', 'shin', 'thigh'], top: ['torso', 'forearm', 'upperArm'], shoes: ['foot', 'boot'] };
/** The slot a set is worn in: its name's first part (`top-hoodie`). */
export const setSlot = (set: string) => set.split('-')[0] as 'top' | 'bottom' | 'shoes';
/** A set's parts, front first (`SLOT_PARTS`); none for a name that is no set. */
export const setParts = (set: string): string[] => SLOT_PARTS[setSlot(set)] ?? [];
/** The limb a set's `length` runs down, upper part first, by its slot: trouser legs, sleeves. */
const LENGTH_PARTS: Record<string, [string, string]> = { bottom: ['thigh', 'shin'], top: ['upperArm', 'forearm'] };
/** A t-shirt's sleeve length: half the upper arm. */
export const SLEEVE_SHORT = 0.4;
/** An ankle boot's height: part of the shin. */
export const BOOT_ANKLE = 0.4;
/** A set's part's image on a body piece's image (`thigh-slim-4`). */
export const partName = (set: string, part: string, body: string) => `${set}-${part}-${body.slice(body.indexOf('-') + 1)}`;
/** A part's image's set, part and the body piece image it lies on; null for any other image. */
export function partOf(name: string): { set: string; part: string; body: string } | null {
  const [slot, word, part, ...rest] = name.split('-');
  return SLOT_PARTS[slot]?.includes(part) && rest.length ? { set: `${slot}-${word}`, part, body: [PART_ON[part], ...rest].join('-') } : null;
}
/** Another part of a part's set in the same build and view (`bottom-trousers-thigh-slim-4` → `bottom-trousers-waist-slim-m-4`), a torso part's in `frame`. */
export function partSibling(name: string, part: string, frame: 'm' | 'f' = 'm'): string | undefined {
  const p = partOf(name), m = p?.body.match(/^[a-zA-Z]+-([a-z]+)(?:-[mf])?-(\d)$/);
  return p && m ? `${p.set}-${part}-${m[1]}${PART_ON[part] === 'torso' ? `-${frame}` : ''}-${m[2]}` : undefined;
}

/**
 * The body window's row a limb part ends above for a garment's length (0 at the top of the upper part, a thigh's, 1 at the bottom
 * of the lower, a shin's, standing): one row for both, so the hem runs straight across where the pieces overlap. Infinity for whole.
 */
function hemAt(set: string, id: string, body: string, length = 1, findCloth: (name: string) => Img | undefined): number {
  const limb = LENGTH_PARTS[setSlot(set)];
  if (length >= 1 || !limb?.includes(id)) return Infinity;
  const [thigh, shin] = limb.map((p) => findCloth(partName(set, p, body)));
  const tb = thigh && paintedBox(thigh), sb = shin && paintedBox(shin);
  if (!tb || !sb) return Infinity;
  const top = (Number(thigh.data.y) || 0) + tb.y0, bottom = (Number(shin.data.y) || 0) + sb.y1 + 1, hem = top + Math.round((bottom - top) * length);
  // A hem the thigh's cloth reaches: none on the shin, whose few rows above it would stick out at the bent knee.
  return id === limb[1] && hem <= (Number(thigh.data.y) || 0) + tb.y1 + 1 ? -Infinity : hem;
}
/** The build parts are painted for first; another build's part not painted yet is fitted from its (`fittedCloth`). */
const FIT_FROM = 'slim';
/** Each image's painted span on each body window row: [first x, last x] or null. */
function rowSpans(img: Img): ([number, number] | null)[] {
  const x0 = Number(img.data.x) || 0, stride = img.w * img.frames;
  return Array.from({ length: img.h }, (_, y) => {
    let a = -1, b = -1;
    for (let x = 0; x < img.w; x++) if (img.px[y * stride + x]) { if (a < 0) a = x; b = x; }
    return a < 0 ? null : [x0 + a, x0 + b];
  });
}
const fitCache = new WeakMap<Img, WeakMap<Img, Img>>();
/**
 * A part painted on one body piece (`from`) laid on another (`to`, the same piece of another build): each row stretched or
 * squeezed so the piece's span on it lands on the other's, and what lies beside the piece beside it as far again.
 */
export function fitPart(part: Img, from: Img, to: Img): Img {
  const byTo = fitCache.get(part) ?? new WeakMap<Img, Img>();
  fitCache.set(part, byTo);
  const hit = byTo.get(to);
  if (hit) return hit;
  const py = Number(part.data.y) || 0, px0 = Number(part.data.x) || 0, fy = Number(from.data.y) || 0, ty = Number(to.data.y) || 0;
  const fs = rowSpans(from), ts = rowSpans(to), stride = part.w * part.frames;
  /** A piece's span on a body window row, or the nearest row's that has one. */
  const span = (spans: ([number, number] | null)[], y0: number, y: number): [number, number] | null => {
    for (let d = 0; d < spans.length; d++) for (const r of [y - y0 - d, y - y0 + d]) if (spans[r]) return spans[r];
    return null;
  };
  const out: { x: number; y: number; c: number }[] = [];
  for (let y = 0; y < part.h; y++) {
    const Y = py + y, f = span(fs, fy, Y), t = span(ts, ty, Y);
    for (let x = 0; x < part.w; x++) {
      const c = part.px[y * stride + x];
      if (!c) continue;
      const X = px0 + x;
      if (!f || !t) { out.push({ x: X, y: Y, c }); continue; }
      // Inside the span stretched to the other's; beside it moved with its nearer edge.
      const s = X < f[0] ? [X - f[0] + t[0]] : X > f[1] ? [X - f[1] + t[1]]
        : [...Array(t[1] - t[0] + 1).keys()].map((k) => t[0] + k).filter((tx) => Math.floor(f[0] + ((tx - t[0] + 0.5) * (f[1] - f[0] + 1)) / (t[1] - t[0] + 1)) === X);
      for (const tx of s) out.push({ x: tx, y: Y, c });
    }
  }
  if (!out.length) return part;
  const x0 = Math.min(...out.map((p) => p.x)), y0 = Math.min(...out.map((p) => p.y));
  const w = Math.max(1, Math.max(...out.map((p) => p.x)) - x0 + 1), h = Math.max(1, Math.max(...out.map((p) => p.y)) - y0 + 1), px = new Uint8Array(w * h);
  for (const p of out) px[(p.y - y0) * w + p.x - x0] = p.c;
  const img: Img = { ...part, name: part.name, w, h, frames: 1, fps: 0, px, points: {}, data: { ...part.data, x: x0, y: y0 } };
  byTo.set(to, img);
  return img;
}
/**
 * A cloth part lookup that fits a part from `FIT_FROM`'s where its own build's is not painted (`find` the body pieces): the
 * painted one always wins.
 */
export function fittedCloth(findCloth: (name: string) => Img | undefined, find: (name: string) => Img | undefined): (name: string) => Img | undefined {
  return (name) => {
    const own = findCloth(name), p = own ? null : partOf(name);
    if (own || !p) return own;
    const [piece, build, ...rest] = p.body.split('-');
    if (build === FIT_FROM) return undefined;
    // A skeleton wears the slim body's clothes as they are, not fitted to its bones (one torso: the m frame's).
    if (build === 'skeleton') return findCloth(partName(p.set, p.part, [piece, FIT_FROM, ...(piece === 'torso' ? ['m'] : []), ...rest].join('-')));
    const slimBody = [piece, FIT_FROM, ...rest].join('-'), part = findCloth(partName(p.set, p.part, slimBody)), from = find(slimBody), to = find(p.body);
    return part && from && to ? fitPart(part, from, to) : undefined;
  };
}
/** The body window's row a boot's shaft starts at for its height (`length`: 0 none, 1 the whole shin part, standing). */
function shaftFrom(set: string, id: string, body: string, length = 1, findCloth: (name: string) => Img | undefined): number {
  const img = id === 'boot' ? findCloth(partName(set, id, body)) : undefined, b = img && paintedBox(img);
  if (!b) return -Infinity;
  const top = (Number(img.data.y) || 0) + b.y0, bottom = (Number(img.data.y) || 0) + b.y1 + 1;
  return bottom - Math.round((bottom - top) * length);
}
/** A part with only its rows from the body window's row `from` to above `cut`. */
function cutAt(img: Img, cut: number, from = -Infinity): Img {
  const y = Number(img.data.y) || 0, start = Math.max(0, Math.min(img.h, from - y)), end = Math.max(0, cut - y);
  if (end >= img.h && start <= 0) return img;
  const px = img.px.slice(), stride = img.w * img.frames;
  px.fill(0, Math.min(end, img.h) * stride);
  px.fill(0, 0, start * stride);
  return { ...img, px };
}
const dressedCache = new WeakMap<Img, Map<string, { parts: Img[]; img: Img }>>();
/**
 * A body piece's image (`base`, named `body`) with the worn items' parts on it, in the items' order, each in its item's colour;
 * the image itself where none lies on it. Kept while the images are the same, so the rig's upscaling is kept too.
 */
export function dressedImg(base: Img | undefined, body: string, items: { parts?: { set: string; color: string; accent?: string; length?: number } }[], findCloth: (name: string) => Img | undefined): Img | undefined {
  if (!base) return base;
  const piece = body.split('-')[0];
  const found = items.flatMap(({ parts: p }) => (p ? setParts(p.set) : []).filter((id) => PART_ON[id] === piece)
    .map((id) => ({ img: findCloth(partName(p!.set, id, body)), color: p!.color, accent: p!.accent ?? p!.color, cut: hemAt(p!.set, id, body, p!.length, findCloth), from: shaftFrom(p!.set, id, body, p!.length, findCloth) })))
    .filter((o): o is { img: Img; color: string; accent: string; cut: number; from: number } => !!o.img);
  if (!found.length) return base;
  const key = found.map((o) => `${o.img.name}:${o.color}:${o.accent}:${o.cut}:${o.from}`).join('|'), byKey = dressedCache.get(base) ?? new Map<string, { parts: Img[]; img: Img }>();
  dressedCache.set(base, byKey);
  const hit = byKey.get(key);
  if (hit && hit.parts.every((p, k) => p === found[k].img)) return hit.img;
  const layers = [base, ...found.map((o) => cutAt(swappedImg(o.img, { [PART_KEY]: o.color, [ACCENT_KEY]: o.accent }), o.cut, o.from))];
  const at = (i: Img) => [Number(i.data.x) || 0, Number(i.data.y) || 0];
  const x0 = Math.min(...layers.map((i) => at(i)[0])), y0 = Math.min(...layers.map((i) => at(i)[1]));
  const w = Math.max(...layers.map((i) => at(i)[0] + i.w)) - x0, h = Math.max(...layers.map((i) => at(i)[1] + i.h)) - y0;
  const colors: Img['colors'] = [{ hex: '#000000' }], slot = new Map<string, number>(), px = new Uint8Array(w * h);
  for (const l of layers) {
    const [lx, ly] = at(l), stride = l.w * l.frames;
    for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) {
      const c = l.px[y * stride + x];
      if (!c) continue;
      const sc = l.colors[c], hex = l === base ? hexOfColor(l.palette, sc) : clothHex(hexOfColor(l.palette, sc), splitName(sc.name ?? '').key);
      let k = slot.get(hex);
      if (k === undefined) { k = colors.length; slot.set(hex, k); colors.push(sc.name && l === base ? { hex, name: sc.name } : { hex }); }
      px[(ly - y0 + y) * w + lx - x0 + x] = k;
    }
  }
  const img: Img = { ...base, w, h, frames: 1, fps: 0, px, colors, points: {}, data: { ...base.data, x: x0, y: y0 } };
  byKey.set(key, { parts: found.map((o) => o.img), img });
  return img;
}
