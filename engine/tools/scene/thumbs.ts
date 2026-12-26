// Small pictures of what the tools lay down, and of the scenes in the list.
import { lookOf, type Saved } from '../../engine/character/character.ts';
import { castShadow, layShadow, stamp, withSunShadow } from '../../engine/world/island.ts';
import { isRock } from '../../engine/world/terrain.ts';
import { itemPicture } from '../../engine/world/props.ts';
import type { Build } from '../../engine/objects/object.ts';
import { type Scene, settingsOf } from '../../engine/world/scene.ts';
import { rasterOf } from '../../engine/world/world.ts';
import { decorById, decorPixels } from '../../engine/world/decor.ts';
import { type Animal, drawAnimal } from '../../engine/animals/animal.ts';
import { SPRITE_H, SPRITE_W } from '../../engine/core/puppet.ts';
import { drawBody } from '../../engine/character/body-sprites.ts';
import { STAND } from '../../engine/core/poses.ts';
import { h } from '../../shared/shell.ts';

const thumbs = new Map<string, HTMLCanvasElement>();
/** A small picture of a plant, cropped to what it paints. */
export function thumb(id: string): HTMLCanvasElement {
  const known = thumbs.get(id);
  if (known) return known;
  const raster = rasterOf({ plant: id, seed: 0, size: 1 }, 0)!;
  // Cropped to the plant and its shadow, cast from the sun on flat ground.
  const { x0, y0, x1, y1 } = withSunShadow(raster, raster.w, raster.h, raster.foot).bounds;
  const w = Math.max(1, x1 - x0 + 1);
  const hh = Math.max(1, y1 - y0 + 1);
  const c = h('canvas', { width: String(w), height: String(hh) });
  const g = c.getContext('2d')!;
  const image = g.createImageData(w, hh);
  const mask = new Uint8Array(w * hh);
  castShadow(mask, w, hh, raster, raster.w, raster.h, -x0, -y0, raster.foot);
  layShadow(image, mask);
  stamp(image, raster, raster.w, raster.h, -x0, -y0);
  g.putImageData(image, 0, 0);
  const scale = Math.min(2, 44 / Math.max(w, hh));
  c.style.width = `${Math.round(w * scale)}px`;
  c.style.height = `${Math.round(hh * scale)}px`;
  thumbs.set(id, c);
  return c;
}

const animalThumbs = new Map<string, HTMLCanvasElement>();
/** An animal standing, cropped to what it paints. */
export function animalThumb(animal: Animal): HTMLCanvasElement {
  const id = JSON.stringify(animal);
  const known = animalThumbs.get(id);
  if (known) return known;
  const { sprite } = drawAnimal(animal, 'idle', 0, 0);
  const c = cropped(sprite);
  animalThumbs.set(id, c);
  return c;
}

const personThumbs = new Map<string, HTMLCanvasElement>();
/** A character standing, cropped to what it paints. */
export function personThumb(state: Saved['state']): HTMLCanvasElement {
  const id = JSON.stringify(state);
  const known = personThumbs.get(id);
  if (known) return known;
  const sprite = drawBody(lookOf(state), STAND, 0);
  const c = cropped({ w: SPRITE_W, h: SPRITE_H, get: (x, y) => sprite.get(x, y) });
  personThumbs.set(id, c);
  return c;
}

/** A picture cropped to what it paints, at most 44 pixels across on screen. */
function cropped(sprite: { w: number; h: number; get(x: number, y: number): string | null }): HTMLCanvasElement {
  let x0 = sprite.w, y0 = sprite.h, x1 = 0, y1 = 0;
  for (let y = 0; y < sprite.h; y++) for (let x = 0; x < sprite.w; x++) {
    const c = sprite.get(x, y);
    if (!c) continue;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  const w = Math.max(1, x1 - x0 + 1);
  const hh = Math.max(1, y1 - y0 + 1);
  const c = h('canvas', { width: String(w), height: String(hh) });
  const g = c.getContext('2d')!;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const color = sprite.get(x, y);
    if (!color) continue;
    g.fillStyle = color;
    g.fillRect(x - x0, y - y0, 1, 1);
  }
  const scale = Math.min(2, 44 / Math.max(w, hh));
  c.style.width = `${Math.round(w * scale)}px`;
  c.style.height = `${Math.round(hh * scale)}px`;
  return c;
}

/** A decoration drawn four times its size on sand, for the picker. */
export function decorThumb(id: string): HTMLCanvasElement {
  const pixels = decorPixels(decorById(id)!);
  // At least 11 by 9, taller for a tall one (the torch), at a scale that keeps it in the button.
  const w = Math.max(11, ...pixels.map((p) => 2 * Math.abs(p.x) + 1)), hh = Math.max(9, ...pixels.map((p) => 2 * Math.abs(p.y) + 2));
  const c = h('canvas', { width: String(w), height: String(hh) });
  const g = c.getContext('2d')!;
  g.fillStyle = '#f6e4b4';
  g.fillRect(0, 0, w, hh);
  for (const p of pixels) {
    g.fillStyle = p.color;
    g.fillRect(p.x + Math.floor(w / 2), p.y + Math.floor(hh / 2), 1, 1);
  }
  const scale = Math.min(4, 36 / hh);
  c.style.width = `${w * scale}px`;
  c.style.height = `${hh * scale}px`;
  return c;
}

/** An object's picture, cut to what it covers, on the sand colour. */
export function itemThumb(id: string, prop: Build): HTMLCanvasElement {
  const { picture, w, h: ph } = itemPicture(id, 0, { [id]: prop });
  let x0 = w, y0 = ph, x1 = 0, y1 = 0;
  for (let y = 0; y < ph; y++) for (let x = 0; x < w; x++) if (picture.get(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const cw = Math.max(1, x1 - x0 + 3), ch = Math.max(1, y1 - y0 + 3);
  const c = h('canvas', { width: String(cw), height: String(ch) });
  const g = c.getContext('2d')!;
  g.fillStyle = '#f6e4b4';
  g.fillRect(0, 0, cw, ch);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const color = picture.get(x, y);
    if (!color) continue;
    g.fillStyle = color;
    g.fillRect(x - x0 + 1, y - y0 + 1, 1, 1);
  }
  const scale = Math.min(3, 36 / ch);
  c.style.width = `${cw * scale}px`;
  c.style.height = `${ch * scale}px`;
  return c;
}
/** A scene seen from above, one pixel per tile by its height, plants as dark dots. */
export function sceneThumb(s: Scene): HTMLCanvasElement {
  const c = h('canvas', { width: String(s.w), height: String(s.h) });
  const g = c.getContext('2d')!;
  const im = g.createImageData(s.w, s.h);
  const put = (i: number, rgb: number[]) => { im.data.set([...rgb, 255], i * 4); };
  // Heights count from the water line; a cave's floor is all one colour, but where water lies on it.
  const water = settingsOf(s).water ?? -Infinity;
  s.levels.forEach((l, i) => put(i, isRock(l) ? [0, 0, 0] : l < water || (l === water && !s.cave) ? [58, 124, 170] : s.cave || l === water + 1 ? [226, 204, 140] : l === water + 2 ? [110, 160, 80] : [120, 116, 108]));
  for (const p of s.plants) { const i = Math.floor(p.j) * s.w + Math.floor(p.i); if (i >= 0 && i < s.w * s.h) put(i, [40, 90, 50]); }
  g.putImageData(im, 0, 0);
  const k = 52 / Math.max(s.w, s.h);
  c.style.width = `${s.w * k}px`;
  c.style.height = `${s.h * k}px`;
  return c;
}
