// Small pictures as rows of letters, each letter a colour and '.' empty, and the game's `items` sheet they come from
// (src/content/images/items.png, painted in the image editor). No game imports, so every module that draws its own
// small pictures (fire.ts, things.ts, pictures.ts, main.ts) can share it without a cycle.
import items from './content/images/items.png?sheet';
import { footOf, hexOfColor, picture as framePicture, sheet, type Img } from '@pixel/engine/core/images.ts';
import type { Attach, Picture } from '@pixel/engine/world/island.ts';
import type { Thing } from '@pixel/engine/world/world.ts';

/** `fx`: a particle system attached at a point of its rows (a lantern's light at its globe). */
export type Rows = { rows: readonly string[]; colors: Record<string, string>; fx?: Attach };

/** Rows of letters as a picture, '.' empty. */
export const picture = (rows: readonly string[], colors: Record<string, string>): Picture => ({ get: (x, y) => colors[rows[y]?.[x]] ?? null });

/** The game's item pictures: bag things, things on the ground, held tools. */
export const ITEMS = sheet('items', null, items);
/** An image of the items sheet; it is an error to ask for one that is not there. */
export function item(name: string): Img {
  const img = ITEMS.images[name];
  if (!img) throw new Error(`the items sheet has no image ${name}`);
  return img;
}

/** The particle system an image carries at its `fx` point, if it has one. */
export function fxOf(img: Img): Attach | undefined {
  const p = img.points.fx;
  return p && typeof img.data.fx === 'string' ? { x: p.x, y: p.y, system: img.data.fx } : undefined;
}

/**
 * An item image as a wardrobe tool's rows and legend (`tool` in fire.ts): a capital letter per palette colour, its small
 * letter for the colour's shade. Every colour of the image must be a palette name in its base or shade tone.
 */
export function spriteRowsOf(name: string): { rows: string[]; legend: Record<string, string> } {
  const img = item(name);
  const keys: string[] = [];
  const used = new Set(img.px.subarray(0, img.w * img.frames * img.h));
  const letterOf = img.colors.map((c, i) => {
    if (!i || !c.name || !used.has(i)) return '.';
    const shade = c.name.endsWith('-'), key = shade ? c.name.slice(0, -1) : c.name;
    if (!keys.includes(key)) keys.push(key);
    const ch = 'WSABCDEGHIJKLMNOPQRTUVXZ'[keys.indexOf(key)];
    return shade ? ch.toLowerCase() : ch;
  });
  const legend = Object.fromEntries(keys.map((k, n) => ['WSABCDEGHIJKLMNOPQRTUVXZ'[n], k]));
  const rows = Array.from({ length: img.h }, (_, y) => Array.from({ length: img.w }, (_, x) => letterOf[img.px[y * img.w * img.frames + x]]).join(''));
  return { rows, legend };
}

/** A frame of an item image as rows of letters, one letter per colour (for the bag's slots, which draw rows). */
export function rowsOf(name: string, frame = 0): Rows {
  const img = item(name);
  const letter = (i: number) => String.fromCharCode(48 + i);
  const stride = img.w * img.frames;
  const rows = Array.from({ length: img.h }, (_, y) => Array.from({ length: img.w }, (_, x) => {
    const i = img.px[y * stride + frame * img.w + x];
    return i ? letter(i) : '.';
  }).join(''));
  const used = new Set(rows.join(''));
  const colors = Object.fromEntries(img.colors.flatMap((c, i) => (i && used.has(letter(i)) ? [[letter(i), hexOfColor(img.palette, c)]] : [])));
  const fx = fxOf(img);
  return fx ? { rows, colors, fx } : { rows, colors };
}

const pictures = new Map<string, Picture>();
/** One picture per image and frame, made once, so the engine's caches keyed by picture (packing, shadow) keep it. */
export function itemPicture(name: string, frame = 0): Picture {
  const key = `${name} ${frame}`;
  let p = pictures.get(key);
  if (!p) pictures.set(key, (p = framePicture(item(name), frame)));
  return p;
}

/** An item image standing on the ground at its foot (the middle of its bottom row unless it has a `foot` point), its particle system with it unless `withFx` is false. */
export function thingOf(name: string, frame = 0, withFx = true): (spot: Thing['spot']) => Thing {
  const img = item(name), p = itemPicture(name, frame), foot = footOf(img), fx = withFx ? fxOf(img) : undefined;
  return (spot) => ({ spot, picture: p, w: img.w, h: img.h, foot, ...(fx ? { fx } : {}) });
}
