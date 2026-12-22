// The sprite an image belongs to: its variants painted beside it, its layers, and the images renamed and copied with it.
import { RIG_PIECES, rigPieceName } from '../../engine/character/bone-rig.ts';
import { CLOTHES, partOf } from '../../engine/character/garments.ts';
import { SPRITES } from '../../engine/character/body-sprites.ts';
import type { Img } from '../../engine/core/images.ts';
import { BUILDS } from '../../engine/core/puppet.ts';
import { isClip, isMask, isView, listedAs, looseParts, namesUnder, partWhere, variants } from './names.ts';
import { type Beside, current, prefs, sheetName, shownOf } from './sheets.ts';

export const uniqueName = (base: string) => {
  let n = 1, name = base;
  while (shownOf(sheetName)[name]) name = `${base}-${++n}`;
  return name;
};
export const BESIDE: Record<Beside, (v: string) => boolean> = {
  weight: (v) => BUILDS.some((b) => b.id === v), direction: (v) => isView(v),
};
/** The name part of an image whose variants are those of a kind, by its index, or undefined where it has none. */
export const besideAt = (name: string, kind: unknown): number | undefined =>
  typeof kind === 'string' && kind in BESIDE ? partWhere(name, variants(name, Object.keys(shownOf(sheetName))), BESIDE[kind as Beside]) : undefined;
/** The images painted side by side: the open one's variants of the chosen kind (`prefs.beside`), itself among them in name order; else it alone. */
export function besides(img: Img): Img[] {
  const at = besideAt(img.name, prefs.beside);
  const names = at === undefined ? undefined : variants(img.name, Object.keys(shownOf(sheetName))).get(at);
  return names ? [...names.filter((n) => !replaced(sheetName, n)), img.name].sort().map((n) => shownOf(sheetName)[n]) : [img];
}
/** Whether the canvas shows one frame of each image (variants, or None) rather than all of an image's frames. */
export const oneFrame = (imgs: Img[]) => (imgs.length > 1 && !byRows()) || prefs.beside === 'none' || imgs.some((i) => layered(sheetName, i));
/** A row of the grid: every clip the image is painted in (idle, walk, …), idle first, whichever of them is open. */
export function withClips(img: Img): Img[] {
  const all = variants(img.name, Object.keys(shownOf(sheetName))), at = partWhere(img.name, all, isClip);
  if (at === undefined) return [img];
  const clip = (i: Img) => i.name.split('-')[at];
  const imgs = [img, ...all.get(at)!.map((n) => shownOf(sheetName)[n])];
  return imgs.sort((a, b) => (clip(a) === 'idle' ? -1 : clip(b) === 'idle' ? 1 : clip(a) < clip(b) ? -1 : 1));
}
/** Whether variants are stacked in rows, each with all its frames along it: directions with frames are (layers are one canvas); others lie side by side. */
export const byRows = () => prefs.beside === 'direction' && besides(current()!).some((i) => (i.frames > 1 && !layered(sheetName, i)) || withClips(i).length > 1);
/**
 * Whether an image's frames are layers painted together in one canvas: a hairstyle's hair over the head (0) and what hangs
 * behind the body (1, hair-sheet.ts).
 */
export function layered(sheet: string, img: Img): boolean { return sheet === 'hair' && img.frames === 2; }
/** A limb sprite (`legs-slim-0-walk`) or its mask that the rig draws from pieces instead (`thigh-slim-0`), while the Rig switch is on. */
export function replaced(sheet: string, name: string): boolean {
  return !!pieceFor(sheet, name);
}
/** The rig piece that replaces a limb sprite (the rig draws every clip): the view's upper arm or thigh first. */
export function pieceFor(sheet: string, name: string): string | undefined {
  const m = sheet === SPRITES ? name.match(/^(arms|legs)(?:Mask)?-([a-z]+)-(\d)-[a-z]+$/) : null;
  return m ? RIG_PIECES.filter((r) => `${r.kind}s` === m[1]).map((r) => rigPieceName(r.id, m[2], Number(m[3]))).find((n) => shownOf(sheet)[n]) : undefined;
}
/**
 * The sprite an image belongs to, which the library shows as one tile and which is renamed, copied, made and deleted as one: its
 * name without the parts that vary (`glasses-classic` for `glasses-classic-4`), those last in every name, and its images.
 */
export function spriteOf(name: string): { base: string; ends: string[]; members: string[] } {
  const names = Object.keys(shownOf(sheetName)), parts = name.split('-');
  // A cloth set (`top-hoodie`): all its parts, on every body piece and view.
  const set = sheetName === CLOTHES ? partOf(name)?.set : undefined;
  if (set) {
    const members = names.filter((n) => partOf(n)?.set === set).sort();
    return { base: set, ends: members.map((n) => n.slice(set.length + 1)), members };
  }
  const k = looseParts(name, names).length;
  if (!k || looseParts(name, names).some((i) => i < parts.length - k)) return { base: name, ends: [''], members: [name] };
  const base = parts.slice(0, -k).join('-'), at = listedAs(name, names);
  const members = names.filter((n) => n.split('-').length === parts.length && n.startsWith(`${base}-`) && !isMask(n) && listedAs(n, names) === at).sort();
  return { base, ends: members.map((n) => n.split('-').slice(-k).join('-')), members };
}
/** A base for a new sprite like `base` that none of its images' names are taken under: `base`, else `base-2`, `base-3`, … */
export function freeBase(base: string, ends: string[]): string {
  // A cloth set's name is its slot and one word, so its number joins the word (`top-hoodie2`).
  const sep = sheetName === CLOTHES && partOf(namesUnder(base, ends)[0]) ? '' : '-';
  let n = 1, b = base;
  while (namesUnder(b, ends).some((m) => shownOf(sheetName)[m])) b = `${base}${sep}${++n}`;
  return b;
}

/** The variant compared with: the open image's name with the chosen part swapped (so it follows from view to view), if the sheet has it. */
export function variantOf(img: Img): Img | undefined {
  const c = prefs.compare, own = img.name.split('-');
  if (!c || c.at >= own.length || own[c.at] === c.value) return;
  own[c.at] = c.value;
  return shownOf(sheetName)[own.join('-')];
}
