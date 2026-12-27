// Garments made of shared cloth parts, in the `clothes` sheet: a garment (Item.parts) names a set, and each part of the set is
// painted once per body piece in neutral grey (`PART_KEY`), as an image `<set>-<part>-<the body piece image's type and view>`
// (`bottom-trousers-thigh-slim-4`, `bottom-trousers-waist-slim-f-4`). A set's name is its slot, then one word (`top-hoodie`):
// the slot says what it is and which parts it can have. A part lies where the body piece does standing (its top left at its data
// `x`, `y` in the body window, as the body sprites) and is drawn in the garment's colour, its trim in the accent, any other
// colour as painted (gold buttons). Parts are pasted onto the body piece before the rig lays it, so they move as it does.
// Three are shared or laid apart:
// - Sleeves: a top's arms are any top set's (`SLEEVES`), so a jacket needs only its torso painted.
// - `skirt`: what hangs below the hips, over both legs (body-sprites.ts laySkirts): a skirt, a coat's tails.
// - `tail`: what of a hat hangs behind the head, its hair too, in a view (empty where it hangs in front, on `hat`).
// - `hat`: painted on the head, turned into the stamps laid on it (body-sprites.ts hatOf).
import clothesSheet from './images/clothes.png?sheet';
import { hexOfColor, paintedBox, shadowed, sheet, splitName, swapped, type Img } from '../core/images.ts';
import { CAST, PALETTE, type PaletteKey } from '../core/palette.ts';
import type { Item } from '../core/puppet.ts';

export const CLOTHES = 'clothes';
export const CLOTH = sheet(CLOTHES, clothesSheet);
export const fromClothes = (name: string): Img | undefined => CLOTH.images[name];

/** An image with its named colours swapped (`{ white: 'blue' }`), as an item's colour swap does its stamps. */
export const swappedImg = (img: Img, swap?: Record<string, string>): Img => !swap || !Object.keys(swap).length ? img
  : { ...img, colors: img.colors.map((c) => (c.name ? { hex: hexOfColor(img.palette, c, swap), name: swapped(c.name, swap) } : c)) };

/** The colour parts are painted in, swapped for the garment's. */
export const PART_KEY = 'neutral';
/** The colour a part's trim is painted in (cuffs, collars, stripes), swapped for the garment's accent, or its colour without one. */
export const ACCENT_KEY = 'pink';
/**
 * Pasted onto a body piece, a cloth part's colour carries its palette colour on its hex (`#8a5ec1@purple`): the body's own
 * pixels are read by colour as skin and the like (body-sprites.ts readPixel), and a cloth colour can be one of those; and one hex
 * can be several colours' (grey's base is navy's light), so a far limb's darker tone is found down the right one.
 */
export const clothHex = (hex: string, key: string): string => `${hex.slice(0, 7)}@${key in PALETTE ? key : ''}`;
/** The palette colour a cloth hex (`clothHex`) was painted in, if it was one. */
export const clothKey = (hex: string): PaletteKey | undefined => (hex.slice(8) || undefined) as PaletteKey | undefined;
/** The body piece each part is painted on. */
export const PART_ON: Record<string, string> = { waist: 'torso', thigh: 'thigh', shin: 'shin', torso: 'torso', upperArm: 'upperArm', forearm: 'forearm', foot: 'foot', boot: 'shin', skirt: 'torso', hat: 'head', tail: 'head' };
/** Each slot's parts, front first as the rig draws them (the torso over the legs, a shin over its thigh). */
const SLOT_PARTS: Record<string, string[]> = { bottom: ['waist', 'skirt', 'shin', 'thigh'], top: ['torso', 'skirt', 'forearm', 'upperArm'], shoes: ['foot', 'boot'], hat: ['hat', 'tail'] };
/** The slot a set is worn in: its name's first part (`top-hoodie`). */
export const setSlot = (set: string) => set.split('-')[0] as 'top' | 'bottom' | 'shoes' | 'hat';
/** A set's parts, front first (`SLOT_PARTS`); none for a name that is no set. */
export const setParts = (set: string): string[] => SLOT_PARTS[setSlot(set)] ?? [];
/** The limb a set's `length` runs down, upper part first, by its slot: trouser legs, sleeves. */
const LENGTH_PARTS: Record<string, [string, string]> = { bottom: ['thigh', 'shin'], top: ['upperArm', 'forearm'] };
/** The sleeves a top can have, each the arms of the top set of that word (`top-hoodie`). */
export const SLEEVES = ['plain', 'shirt', 'sweater', 'hoodie', 'santa'];
/** The sleeves a set without arms of its own is worn with, unless others are chosen. */
const SLEEVES_OF: Record<string, string> = {
  'top-sailor': 'plain', 'top-jacket': 'plain', 'top-uniform': 'shirt', 'top-chef': 'shirt', 'top-vest': 'plain',
  'top-coat': 'plain', 'top-tunic': 'plain', 'top-cardigan': 'plain', 'top-overalls': 'plain', 'top-keeper': 'plain',
};
/** The sets worn over a shirt in the accent, whose sleeves are that shirt's. */
const OVER_SHIRT = ['top-overalls', 'top-keeper'];
/** The set a garment's part is painted in: a top's arms may be another set's (`SLEEVES`). */
const setOf = (p: Parts, part: string) => (part === 'upperArm' || part === 'forearm' ? `top-${p.sleeves ?? SLEEVES_OF[p.set] ?? p.set.split('-')[1]}` : p.set);
type Parts = NonNullable<Item['parts']>;
/** A garment's colour swaps for one of its parts. */
const swapOf = (p: Parts, part = ''): Record<string, string> => {
  const accent = p.accent ?? p.color, arm = part === 'upperArm' || part === 'forearm';
  return { [PART_KEY]: arm && OVER_SHIRT.includes(p.set) ? accent : p.color, [ACCENT_KEY]: accent };
};
/** The sleeves a top is worn with when none are chosen, by its set. */
export const ownSleeves = (set: string): string => setOf({ set, color: PART_KEY }, 'upperArm').slice(4);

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
  const tb = thigh && paintedBox(thigh, true), sb = shin && paintedBox(shin, true);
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
  const img = id === 'boot' ? findCloth(partName(set, id, body)) : undefined, b = img && paintedBox(img, true);
  if (!b) return -Infinity;
  const top = (Number(img.data.y) || 0) + b.y0, bottom = (Number(img.data.y) || 0) + b.y1 + 1;
  return bottom - Math.round((bottom - top) * length);
}
/** Whether a limb garment's lower part casts a shadow, which its hem takes along where the garment is worn shorter. */
function hemShadow(set: string, id: string, body: string, findCloth: (name: string) => Img | undefined): boolean {
  const limb = LENGTH_PARTS[setSlot(set)], low = limb?.includes(id) ? findCloth(partName(set, limb[1], body)) : undefined;
  return !!low && low.colors.some((c, i) => i > 0 && c.hex === CAST && low.px.includes(i));
}
/** A part with only its rows from the body window's row `from` to above `cut`, and a row of shadow under the cut where `shadow`. */
function cutAt(img: Img, cut: number, from = -Infinity, shadow = false): Img {
  const y = Number(img.data.y) || 0, start = Math.max(0, Math.min(img.h, from - y)), end = Math.max(0, cut - y);
  const hem = shadow && end > 0 && end <= img.h;
  if (end >= img.h && start <= 0 && !hem) return img;
  const stride = img.w * img.frames, h = hem ? Math.max(img.h, end + 1) : img.h, px = new Uint8Array(stride * h);
  px.set(img.px);
  px.fill(0, Math.min(end, h) * stride);
  px.fill(0, 0, start * stride);
  if (!hem) return { ...img, px };
  for (let i = end * stride; i < (end + 1) * stride; i++) if (px[i - stride] && img.colors[px[i - stride]].hex !== CAST) px[i] = img.colors.length;
  return { ...img, h, px, colors: [...img.colors, { hex: CAST }] };
}
const dressedCache = new WeakMap<Img, Map<string, { parts: Img[]; img: Img }>>();
/**
 * A body piece's image (`base`, named `body`) with the worn items' parts on it, in the items' order, each in its item's colour;
 * the image itself where none lies on it. A shadow is cast on what is under it. Kept while the images are the same, so the rig's upscaling is kept too.
 */
export function dressedImg(base: Img | undefined, body: string, items: Pick<Item, 'parts'>[], findCloth: (name: string) => Img | undefined): Img | undefined {
  if (!base) return base;
  const piece = body.split('-')[0];
  const found = items.flatMap(({ parts: p }) => (p ? setParts(p.set) : []).filter((id) => PART_ON[id] === piece && id !== 'skirt').map((id) => {
    const set = setOf(p!, id), swap = swapOf(p!, id);
    return { img: findCloth(partName(set, id, body)), swap, colors: Object.values(swap).join(':'), cut: hemAt(set, id, body, p!.length, findCloth), shadow: hemShadow(set, id, body, findCloth), from: shaftFrom(set, id, body, p!.length, findCloth) };
  })).filter((o): o is typeof o & { img: Img } => !!o.img);
  if (!found.length) return base;
  const key = found.map((o) => `${o.img.name}:${o.colors}:${o.cut}:${o.from}:${o.shadow}`).join('|'), byKey = dressedCache.get(base) ?? new Map<string, { parts: Img[]; img: Img }>();
  dressedCache.set(base, byKey);
  const hit = byKey.get(key);
  if (hit && hit.parts.every((p, k) => p === found[k].img)) return hit.img;
  const layers = [base, ...found.map((o) => cutAt(swappedImg(o.img, o.swap), o.cut, o.from, o.shadow))];
  const at = (i: Img) => [Number(i.data.x) || 0, Number(i.data.y) || 0];
  const x0 = Math.min(...layers.map((i) => at(i)[0])), y0 = Math.min(...layers.map((i) => at(i)[1]));
  const w = Math.max(...layers.map((i) => at(i)[0] + i.w)) - x0, h = Math.max(...layers.map((i) => at(i)[1] + i.h)) - y0;
  const colors: Img['colors'] = [{ hex: '#000000' }], hexes = [''], slot = new Map<string, number>(), px = new Uint8Array(w * h);
  for (const l of layers) {
    const [lx, ly] = at(l), stride = l.w * l.frames;
    for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) {
      const c = l.px[y * stride + x];
      if (!c) continue;
      const i = (ly - y0 + y) * w + lx - x0 + x, sc = l.colors[c], painted = hexOfColor(l.palette, sc);
      const hex = painted === CAST ? (px[i] ? shadowed(hexes[px[i]]) : painted) : l === base ? painted : clothHex(painted, splitName(sc.name ?? '').key);
      let k = slot.get(hex);
      if (k === undefined) { k = colors.length; slot.set(hex, k); hexes.push(hex); colors.push(sc.name && l === base ? { hex, name: sc.name } : { hex }); }
      px[i] = k;
    }
  }
  const img: Img = { ...base, w, h, frames: 1, fps: 0, px, colors, points: {}, data: { ...base.data, x: x0, y: y0 } };
  byKey.set(key, { parts: found.map((o) => o.img), img });
  return img;
}
const hatCache = new WeakMap<Img, Map<string, Img>>();
/** A hat's image on a head image named `head`, or its `tail`'s, in its colours; undefined where none is painted. */
export function hatImg(p: Parts, head: string, findCloth: (name: string) => Img | undefined, id: 'hat' | 'tail' = 'hat'): Img | undefined {
  const part = findCloth(partName(p.set, id, head));
  if (!part) return undefined;
  const swap = swapOf(p), key = Object.values(swap).join(':'), byKey = hatCache.get(part) ?? new Map<string, Img>();
  hatCache.set(part, byKey);
  const img = byKey.get(key) ?? swappedImg(part, swap);
  byKey.set(key, img);
  return img;
}
/** Rows at a skirt's foot kept as its hem when it is worn shorter. */
const HEM = 2;
const skirtCache = new WeakMap<Img, Map<string, Img>>();
/**
 * What a garment hangs over the legs (its `skirt` part) on a torso image named `body`, in its colours; undefined for none. A skirt
 * worn shorter (`length`) loses rows above its hem, which moves up, squeezed to the width it has there. A coat's tails stay whole:
 * a top's length is its sleeves'.
 */
export function skirtImg(p: Parts, body: string, findCloth: (name: string) => Img | undefined): Img | undefined {
  const part = findCloth(partName(p.set, 'skirt', body));
  if (!part) return undefined;
  const length = setSlot(p.set) === 'bottom' ? p.length ?? 1 : 1, swap = swapOf(p), key = `${Object.values(swap).join(':')}|${length}`;
  const byKey = skirtCache.get(part) ?? new Map<string, Img>();
  skirtCache.set(part, byKey);
  let img = byKey.get(key);
  if (!img) byKey.set(key, (img = shortened(swappedImg(part, swap), length)));
  return img;
}
function shortened(img: Img, length: number): Img {
  const b = paintedBox(img);
  if (length >= 1 || !b) return img;
  const h = Math.max(HEM + 1, Math.round((b.y1 + 1) * length)), cut = b.y1 + 1 - h;
  if (cut <= 0) return img;
  const spans = rowSpans({ ...img, data: {} }), stride = img.w * img.frames, px = img.px.slice(0, h * stride);
  for (let y = h - HEM; y < h; y++) {
    const to = spans[y], from = spans[y + cut];
    if (!to || !from) continue;
    px.fill(0, y * stride, (y + 1) * stride);
    for (let x = to[0]; x <= to[1]; x++) px[y * stride + x] = img.px[(y + cut) * stride + from[0] + Math.floor(((x - to[0] + 0.5) * (from[1] - from[0] + 1)) / (to[1] - to[0] + 1))];
  }
  return { ...img, h, px };
}
