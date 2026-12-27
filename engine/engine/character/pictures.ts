// What the wardrobe (wardrobe.ts) draws: pieces by themselves, photos of someone with a thing, sand; and its texts.
import TEXT from './editor-text.json' with { type: 'json' };
import { sand } from './beach.ts';
import { drawBody } from './body-sprites.ts';
import { defaultState, lookOf, type State } from './character.ts';
import { wearPiece, type Piece } from './outfit.ts';
import type { Thing } from './parts.ts';
import { SKIN_KEYS } from '../core/palette.ts';
import { AUTHORED, STAND } from '../core/poses.ts';
import { SPRITE_H, SPRITE_W, type Facing, type Sprite } from '../core/puppet.ts';
import { currentLang } from '../../shared/lang.ts';
import { paintSprite, trimmed, type Rect } from '../../shared/pixels.ts';

/** The parts of the sprite the photos show. */
export const CROPS = {
  face: { x: 24, y: 14, w: 17, h: 18 }, eyes: { x: 30, y: 19, w: 10, h: 9 }, hat: { x: 18, y: 1, w: 28, h: 28 }, hair: { x: 19, y: 9, w: 26, h: 24 }, beard: { x: 20, y: 9, w: 26, h: 26 },
  top: { x: 20, y: 25, w: 24, h: 24 }, bottom: { x: 20, y: 34, w: 24, h: 22 }, shoes: { x: 21, y: 41, w: 22, h: 14 }, hips: { x: 25, y: 36, w: 13, h: 10 }, whole: { x: 19, y: 4, w: 26, h: 50 },
};

const TEXTS: Record<string, { en: string; de?: string }> = TEXT;
/** One of the wardrobe's texts in the current language, else in English, else its id. */
export const say = (id: string) => (TEXTS[id]?.[currentLang()] || TEXTS[id]?.en) ?? id;

/** What someone does: a clip, the head turned (eighths, to their left) and the eyes aside. */
export interface Playing { clip: string; look: number; aside: boolean }
export const IDLE: Playing = { clip: 'idle', look: 0, aside: false };

const kept = new Map<string, HTMLCanvasElement>();
const cached = (key: string, draw: () => HTMLCanvasElement) => {
  let c = kept.get(key);
  if (!c) { if (kept.size > 900) kept.clear(); kept.set(key, (c = draw())); }
  return c;
};
const standing = (s: State, facing: Facing = 0) => drawBody(lookOf(s), STAND, facing);

const naked = (from: State): State => ({
  ...defaultState(), frame: from.frame, hair: null, hairColor: from.hairColor, beardColor: from.beardColor, skin: SKIN_KEYS[0] as State['skin'],
  worn: { top: null, bottom: null, shoes: null, hat: null, beard: null, tool: null }, colors: {},
});
/** A piece by itself, a canvas pixel per pixel: what of someone wearing only it is neither them nor their skin. */
export const alone = (p: Piece, on: State) => cached(JSON.stringify([p, on.frame, p.slot === 'hair' || p.slot === 'beard' ? [on.hairColor, on.beardColor] : 0]), () => {
  const bare = naked(on), worn = structuredClone(bare);
  wearPiece(worn, p);
  const [a, b, c] = [worn, bare, { ...worn, skin: SKIN_KEYS[SKIN_KEYS.length - 1] as State['skin'] }].map((s) => standing(s, p.slot === 'top' || p.slot === 'bottom' ? 4 : 0));
  return trimmed({ get: (x, y) => { const hex = a.get(x, y); return hex && hex !== b.get(x, y) && hex === c.get(x, y) ? hex : null; } }, SPRITE_W, SPRITE_H, 1);
});
/** Someone's glasses by themselves. */
export const glasses = (on: State) => {
  const s = naked(on);
  s.face = { ...on.face, glasses: true };
  return cached(JSON.stringify(['glasses', s.face, s.frame]), () => {
    const a = standing(s), b = standing({ ...s, face: { ...s.face, glasses: false } });
    return trimmed({ get: (x, y) => { const hex = a.get(x, y); return hex && hex !== b.get(x, y) ? hex : null; } }, SPRITE_W, SPRITE_H, 1);
  });
};
/** Someone in the middle of an action, for a photo or a moment of its film. */
export const acting = (s: State, { clip, look, aside }: Playing, facing: Facing, n: number, face?: string): Sprite => {
  const { frames, swing, faces } = AUTHORED[clip] ?? AUTHORED.idle, blink = faces?.[n] === 'blink' ? 'blink' : undefined;
  return drawBody(lookOf(s), look ? { ...frames[n], look } : frames[n], facing, { face: blink ?? (aside ? 'aside' : face ?? faces?.[n]), swing }, clip, n);
};
/** Someone with a thing, cut out round what it is about, so clothes and hats never hide it. */
export const photo = (on: State, crop: Rect, t?: Thing): HTMLCanvasElement => {
  const s = structuredClone(on);
  s.worn.hat = null;
  if (crop.h < 30) s.worn.beard = null;
  if (!t?.act) t?.set?.(s);
  return cached(JSON.stringify(['photo', s, crop, t?.act]), () => {
    const c = document.createElement('canvas'), act = t?.act && { ...IDLE, ...t.act };
    paintSprite(c, act ? acting(s, act, 0, (AUTHORED[act.clip] ?? AUTHORED.idle).frames.length >> 1) : standing(s), crop);
    return c;
  });
};

/** Room at each side of a hanging piece to swing in. */
const SWING = 5;
/** Draws a piece hanging from its top edge, its rows pushed aside by whole pixels. `sway`: -1 to 1. `ghost`: only its shape. */
export function drawHung(to: HTMLCanvasElement, what: HTMLCanvasElement, sway: number, ghost = false): void {
  const { width: w, height: h } = what, g = to.getContext('2d')!;
  if (to.width !== w + SWING * 2 || to.height !== h) Object.assign(to, { width: w + SWING * 2, height: h });
  g.clearRect(0, 0, to.width, h);
  for (let y = 0; y < h; y++) g.drawImage(what, 0, y, w, 1, SWING + Math.round((sway * SWING * y) / h), y, w, 1);
  if (!ghost) return;
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#261c1c30';
  g.fillRect(0, 0, to.width, h);
  g.globalCompositeOperation = 'source-over';
}

/** Dry sand, wide enough that nobody sees it begin again. */
export function sandPicture(w: number, h: number): string {
  const c = document.createElement('canvas');
  Object.assign(c, { width: w, height: h });
  c.getContext('2d')!.putImageData(sand(w, h), 0, 0);
  return `url(${c.toDataURL()})`;
}
