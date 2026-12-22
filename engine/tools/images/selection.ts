// The selection (boxes of pixels, lifted while they are dragged), copy and paste, and undo, which both let go of it.
import { history } from '../../shared/history.ts';
import { L } from '../../shared/lang.ts';
import { SPRITES } from '../../engine/character/body-sprites.ts';
import { framed, type Img, type SheetColor } from '../../engine/core/images.ts';
import { toast } from '../../ui/components.ts';
import { current, edit, edits, engineImages, FIXED, imageName, inked, openSheet, own, page, pivotOf, rigged, roomy, sameColor, sheetName, shownOf, slotOf, snap, unsnap } from './sheets.ts';
import { isMask, maskTwin } from './names.ts';
import { besides } from './sprites.ts';

export const undo = history(() => Object.fromEntries(Object.values(edits).map((e) => [e.name, snap(e)])), (all) => {
  for (const [k, s] of Object.entries(all)) unsnap(edits[k], s);
  unselect();
}, {
  view: () => ({ sheet: sheetName, image: imageName }),
  show: (v) => {
    openSheet(v.sheet, v.image);
    page.render();
  },
});
/** After an edit the open sheet's sprites get their margin back, grown where they were painted into it; a selection moves along. */
function regrow(): void {
  const e = edit();
  for (const [n, img] of Object.entries(e.images)) {
    const now = roomy(e.name, img);
    if (now === img) continue;
    e.images[n] = now;
    const [a, b] = [pivotOf(e.name, img), pivotOf(e.name, now)];
    for (const p of sel) if (p.of === `${e.name}/${n}`) Object.assign(p, { x: p.x + b.x - a.x, y: p.y + b.y - a.y });
    if (floating?.has(`${e.name}/${n}`)) floating = null;
  }
}
/**
 * Painting changes an image's pixels in place, and the drawing caches go by the image object (garments, rig pieces, swaps), so
 * the edited image becomes a new object sharing its pixels before the preview draws it again.
 */
const renewed = (name: string) => { const e = edit(), i = e.images[name]; if (i) e.images[name] = { ...i }; };
let previewSoon = 0;
const painted = new Set<string>();
/** The preview redrawn with a stroke's pixels while it is painted, at most once a frame. */
export const paintPreview = (name: string) => { painted.add(name); previewSoon ||= requestAnimationFrame(() => { previewSoon = 0; renewed(name); if (current()) page.preview(current()!); }); };
export const changed = () => { for (const n of painted.add(imageName)) renewed(n); painted.clear(); regrow(); undo.commit(); page.render(); };
/**
 * Variants shown together, each grown with empty pixels to the same size round its pivot, the pivots at the same place: as far
 * left, right, up and down as the farthest of them reaches. Saving crops the room off again (regrow too, after each change).
 */
export function lineUp(imgs: Img[]): Img[] {
  const masks = sheetName === SPRITES && imgs.some((i) => isMask(i.name));
  if ((imgs.length < 2 && !masks) || FIXED.has(sheetName)) return imgs;
  const piv = imgs.map((i) => pivotOf(sheetName, i));
  // How far each reaches from its pivot, a mask as far as the sprite under it too (by their places, data x and y).
  const reach = imgs.map((img, k) => {
    const p = piv[k], under = isMask(img.name) ? shownOf(sheetName)[maskTwin(img.name, false)] : undefined;
    const dx = under ? (Number(under.data.x) || 0) - (Number(img.data.x) || 0) : 0, dy = under ? (Number(under.data.y) || 0) - (Number(img.data.y) || 0) : 0;
    return under ? { l: Math.max(p.x, p.x - dx), t: Math.max(p.y, p.y - dy), r: Math.max(img.w, dx + under.w) - p.x, b: Math.max(img.h, dy + under.h) - p.y }
      : { l: p.x, t: p.y, r: img.w - p.x, b: img.h - p.y };
  });
  const [l, t, r, b] = (['l', 't', 'r', 'b'] as const).map((k) => Math.max(...reach.map((e) => e[k])));
  return imgs.map((img, k) => {
    if (img.w === l + r && img.h === t + b && piv[k].x === l && piv[k].y === t) return img;
    const moved = framed({ ...img, points: { ...img.points, foot: piv[k] } }, l + r, t + b, { x: l, y: t });
    // A rig piece or cloth is placed by its data (pivotOf): its own foot point, if any, moves with it, and it gains none.
    const { foot, ...rest } = moved.points, own = img.points.foot;
    const grown = rigged(sheetName, img.name) ? { ...moved, points: own ? { ...rest, foot: { x: own.x + l - piv[k].x, y: own.y + t - piv[k].y } } : rest } : moved;
    for (const set of [edits[sheetName]?.images, engineImages[sheetName]]) if (set?.[img.name] === img) set[img.name] = grown;
    for (const p of sel) if (p.of === keyOf(img.name)) Object.assign(p, { x: p.x + l - piv[k].x, y: p.y + t - piv[k].y });
    if (floating?.has(keyOf(img.name))) floating = null;
    return grown;
  });
}

interface Box { x: number; y: number; w: number; h: number }
/** A selected box in an image (`of`: sheet/name), and its pixels while they float. */
type Piece = Box & { of: string; px?: Uint8Array };
export let sel: Piece[] = [];
/** While the selected pixels float: each image they are in as it is without them, by its key (`of`); they are stamped over it wherever the boxes go. */
export let floating: Map<string, Uint8Array> | null = null;
export const select = (pieces: Piece[]) => { sel = pieces; };
export const unselect = () => { sel = []; floating = null; };
export const keyOf = (name: string) => `${sheetName}/${name}`;
const nameOf = (p: Piece) => p.of.slice(p.of.indexOf('/') + 1);
/** The selected boxes in the images painted on now (shownCanvases): one opened since does not act on a box out of sight. */
export const here = () => sel.filter((p) => shownCanvases.some((v) => keyOf(v.name) === p.of));
/** What the box at an image's variant matches in another sprite's variants by: its view, else its place among them. */
const keyOfVariant = (name: string, at: number) => /-(\d)$/.exec(name)?.[1] ?? String(at);
/** A copied piece: its frame, its place from the image's pivot, its pixels; `key` the variant it came from (keyOfVariant). */
interface ClipPiece { key: string; f: number; x: number; y: number; w: number; h: number; px: Uint8Array }
/** What was copied, with its colours, so it pastes into any image of any sheet; also on the system clipboard as text (`CLIP`). */
let clip: { colors: SheetColor[]; pieces: ClipPiece[] } | null = null;
/** The mark of copied pixels on the system clipboard, so another tab, or this one after a reload, pastes them. */
const CLIP = 'pixel-engine/pixels';
export const clipText = () => (clip ? JSON.stringify({ [CLIP]: 2, colors: clip.colors, pieces: clip.pieces.map((p) => ({ ...p, px: [...p.px] })) }) : '');
/** Copied pixels read back from the clipboard's text; null when it holds something else. */
function clipOf(text: string): typeof clip {
  try {
    const o = JSON.parse(text);
    if (o?.[CLIP] !== 2 || !Array.isArray(o.colors) || !Array.isArray(o.pieces) || !o.pieces.length) return null;
    const pieces = o.pieces.map((p: ClipPiece) => {
      if (typeof p.key !== 'string' || !(p.w > 0) || !(p.h > 0) || p.px?.length !== p.w * p.h || !(p.f >= 0) || ![p.f, p.x, p.y].every(Number.isInteger)) throw new Error('not pixels');
      return { key: p.key, f: p.f, x: p.x, y: p.y, w: p.w, h: p.h, px: Uint8Array.from(p.px, (v: number) => (v > 0 && v < o.colors.length ? v : 0)) };
    });
    return { colors: o.colors, pieces };
  } catch { return null; }
}
function region(img: Img, b: Box): Uint8Array {
  const stride = img.w * img.frames, out = new Uint8Array(b.w * b.h);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) out[y * b.w + x] = img.px[(b.y + y) * stride + b.x + x];
  return out;
}
/** Writes `px` (b.w by b.h) into an image at the box, skipping transparent pixels unless `all`, clipped to the image. */
function stamp(img: Img, b: Box, px: Uint8Array, all = false): void {
  const stride = img.w * img.frames;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const v = px[y * b.w + x], X = b.x + x, Y = b.y + y;
    if ((v || all) && X >= 0 && Y >= 0 && X < stride && Y < img.h) img.px[Y * stride + X] = v;
  }
}
/** Lifts the selected pixels out of every image they are in (its own copy, own()), so they float; false where one cannot be painted. */
export function lift(): boolean {
  const ps = here(), imgs = new Map<string, Img>();
  for (const p of ps) {
    const img = imgs.get(p.of) ?? own(shownOf(sheetName)[nameOf(p)]);
    if (!img) return false;
    imgs.set(p.of, img);
  }
  for (const p of ps) p.px = region(imgs.get(p.of)!, p);
  for (const p of ps) stamp(imgs.get(p.of)!, p, new Uint8Array(p.w * p.h), true);
  floating = new Map([...imgs].map(([k, img]) => [k, img.px.slice()]));
  relay();
  return true;
}
/** Lays the floating pixels again where their boxes are now. */
export function relay(): void {
  for (const [k, px] of floating ?? []) shownOf(sheetName)[k.slice(k.indexOf('/') + 1)]?.px.set(px);
  for (const p of here()) if (p.px) stamp(shownOf(sheetName)[nameOf(p)], p, p.px);
}
export function copySel(): void {
  const ps = here(), at = besides(current()!).map((i) => i.name);
  if (!ps.length) return;
  // One colour list for all, as the images may be the engine's or the game's.
  const colors: SheetColor[] = [{ ...shownOf(sheetName)[nameOf(ps[0])].colors[0] }];
  const slot = (c: SheetColor) => { const k = colors.findIndex((s, i) => i && sameColor(s, c)); return k > 0 ? k : colors.push({ ...c }) - 1; };
  const pieces = ps.map((p) => {
    const img = shownOf(sheetName)[nameOf(p)], f = Math.floor(p.x / img.w), pv = pivotOf(sheetName, img);
    const px = (p.px ?? region(img, p)).map((v) => (v && img.colors[v] ? slot(img.colors[v]) : 0));
    return { key: keyOfVariant(img.name, at.indexOf(img.name)), f, x: p.x - f * img.w - pv.x, y: p.y - pv.y, w: p.w, h: p.h, px };
  });
  clip = { colors, pieces };
  // Paste can act now.
  page.render();
}
/** Fills the selection with one slot (0 clears it). */
export function fillSel(v: number): void {
  const ps = here();
  if (!ps.length) return;
  for (const p of ps) {
    const img = own(shownOf(sheetName)[nameOf(p)]);
    if (img) stamp(img, p, region(img, p).map((was) => inked(img, was, v)), true);
  }
  floating = null;
  changed();
}
/**
 * Pastes the copy. Pieces from one image go into the open one, at the selected box if there is one; pieces from several variants
 * each into the open sprite's variant that matches theirs (keyOfVariant), at the same place from its pivot. They float, selected.
 */
export function paste(): void {
  const open = current();
  if (!clip || !open) return;
  const shown = besides(open), one = new Set(clip.pieces.map((p) => p.key)).size === 1, box = here().find((p) => p.of === keyOf(open.name));
  // Into this sheet's own colours, added where it lacks them.
  const remap = clip.colors.map((c, i) => (i ? slotOf(edit(), c) : 0));
  const placed: Piece[] = [], before = new Map<string, Uint8Array>();
  for (const pc of clip.pieces) {
    const to = one ? open : shown.find((i, k) => keyOfVariant(i.name, k) === pc.key), img = to && own(to);
    if (!img) continue;
    if (!before.has(keyOf(img.name))) before.set(keyOf(img.name), img.px.slice());
    const pv = pivotOf(sheetName, img), f = Math.min(pc.f, img.frames - 1);
    const at = one && box && clip.pieces.length === 1 ? box : { x: f * img.w + pv.x + pc.x, y: pv.y + pc.y };
    placed.push({ of: keyOf(img.name), x: at.x, y: at.y, w: pc.w, h: pc.h, px: pc.px.map((v) => remap[v] ?? 0) });
  }
  if (!placed.length) return void toast(L('None of these views is open to paste into', 'Keine dieser Ansichten ist zum Einfügen offen'));
  sel = placed;
  floating = before;
  relay();
  page.selectTool();
  changed();
}
/** Flips the selected pixels in place, left to right (`across`) or top to bottom; they float after, as when moved. */
export function flipSel(across: boolean): void {
  if (!here().length || (!floating && !lift())) return;
  for (const p of here()) {
    const from = p.px!, px = new Uint8Array(from.length);
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) px[y * p.w + x] = from[across ? y * p.w + p.w - 1 - x : (p.h - 1 - y) * p.w + x];
    p.px = px;
  }
  relay();
  changed();
}
export const deselect = () => { unselect(); page.render(); };
/** The canvases painted on now, each with the image and frames it shows: where a drag across them selects. */
export const shownCanvases: { name: string; left: number; vw: number; h: number; canvas: HTMLCanvasElement; redraw: () => void }[] = [];
export const redrawShown = () => { for (const v of shownCanvases) v.redraw(); };
/** Takes the clipboard's text for the copy; false when there is nothing to paste. */
export function takeCopy(text: string): boolean {
  clip = fromText(text);
  return !!clip;
}
/** The buttons' way to the system clipboard (the keys go by the events above); the copy is kept here either way. */
export const toClipboard = () => { if (clip) navigator.clipboard?.writeText(clipText()).catch(() => {}); };
export const fromClipboard = () => navigator.clipboard.readText().then((t) => { clip = fromText(t); }, () => {}).finally(paste);
/** What the clipboard's text gives to paste: copied pixels; nothing when it holds something else; the copy kept here when empty. */
const fromText = (text: string) => clipOf(text) ?? (text ? null : clip);
