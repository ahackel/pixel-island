// What an image's name says: its variants by weight, view and clip, and which of them the library lists. Plain functions of names.
import { AUTHORED } from '../../engine/core/poses.ts';
import { partOf } from '../../engine/character/garments.ts';

/** A limb sprite (`legs-…`) has a mask (`legsMask-…`) over its pixels that lie behind the body: painted in mask mode, over the sprite, tinted. */
export function isLimb(name: string): boolean { return /^(arms|legs)(Mask)?-/.test(name); }
export function isMask(name: string): boolean { return /^(arms|legs)Mask-/.test(name); }
/** A limb sprite's own image (`mask` false) or its mask; any other image's name as it is. */
export function maskTwin(name: string, mask: boolean): string { return name.replace(/^(arms|legs)(Mask)?-/, (_, g: string) => `${g}${mask ? 'Mask' : ''}-`); }
/**
 * The images of the sheet whose names differ from `name` in one dash part only (`torso-thin-m-7`: `torso-slim-m-7`),
 * by which part, in name order.
 */
export function variants(name: string, names: string[]): Map<number, string[]> {
  const own = name.split('-'), out = new Map<number, string[]>();
  for (const n of names) {
    const parts = n.split('-'), diff = parts.map((p, i) => p !== own[i]);
    if (parts.length === own.length && diff.filter(Boolean).length === 1) out.set(diff.indexOf(true), [...(out.get(diff.indexOf(true)) ?? []), n].sort());
  }
  return new Map([...out].sort(([a], [b]) => a - b));
}
/** The name part whose values over an image and its variants (`variants`) all pass `test`, by its index. */
export function partWhere(name: string, all: Map<number, string[]>, test: (v: string) => boolean): number | undefined {
  return [...all].find(([at, names]) => [name.split('-')[at], ...names.map((n) => n.split('-')[at])].every(test))?.[0];
}
/** A drawn view's number, the last part of every image painted per view (`eyes-round-4`). */
export function isView(v: string): boolean { return ['0', '3', '4', '6', '7'].includes(v); }
export function isClip(v: string): boolean { return Object.keys(AUTHORED).some((k) => k.toLowerCase() === v); }
/**
 * The image the library lists for an image: the first of those that differ from it only in their direction or clip, so a
 * sprite shows once, not once per view and clip.
 */
export function listedAs(name: string, names: string[]): string {
  // A cloth part: its set's first image, so a garment shows once.
  const set = partOf(name)?.set;
  if (set) return names.filter((n) => partOf(n)?.set === set).sort()[0] ?? name;
  const own = name.split('-'), loose = looseParts(name, names);
  const same = (n: string) => n.split('-').length === own.length && n.split('-').every((p, i) => loose.includes(i) || p === own[i]);
  return names.filter(same).sort()[0] ?? name;
}
/** The parts of an image's name that vary within its sprite, its direction and clip, by index. */
export function looseParts(name: string, names: string[]): number[] {
  const all = variants(name, names);
  return [partWhere(name, all, isView), partWhere(name, all, isClip)].filter((i) => i !== undefined).sort((a, b) => a - b);
}
/** A sprite's image names under another base. */
export const namesUnder = (base: string, ends: string[]) => ends.map((e) => (e ? `${base}-${e}` : base));
