// What the wardrobe's editor (editor.ts) and the shop (shop.ts) share: their texts, the character standing there alive, and
// the button that gives and takes a character as a code.
import TEXT from './editor-text.json' with { type: 'json' };
import { characterCode, lookOf, stateFromCode, type State } from './character.ts';
import { drawBody } from './body-sprites.ts';
import { AUTHORED, STAND } from '../core/poses.ts';
import { CHARACTER_ORIGIN, SPRITE_H, SPRITE_W, turnFacing, type Facing, type Sprite } from '../core/puppet.ts';
import { withSunShadow } from '../world/island.ts';
import { pixelButton } from '../../shared/game-ui.ts';
import { currentLang } from '../../shared/lang.ts';
import { formDialog, textField, toast } from '../../ui/components.ts';

/** The parts of the sprite the tiles show. */
export const CROPS = {
  hat: { x: 18, y: 1, w: 28, h: 28 }, hair: { x: 19, y: 9, w: 26, h: 24 }, face: { x: 24, y: 14, w: 17, h: 18 }, beard: { x: 20, y: 9, w: 26, h: 26 },
  top: { x: 20, y: 25, w: 24, h: 24 }, bottom: { x: 20, y: 34, w: 24, h: 22 }, shoes: { x: 21, y: 41, w: 22, h: 14 }, whole: { x: 19, y: 4, w: 26, h: 50 },
};

const TEXTS: Record<string, { en: string; de?: string }> = TEXT;
/** An editor text in the current language, else in English, else its id. */
export const say = (id: string) => (TEXTS[id]?.[currentLang()] || TEXTS[id]?.en) ?? id;

export type Cast = ReturnType<typeof withSunShadow>;
/** What a preview plays: a clip, the head turned, the eyes aside, and whether it is as worn as the character is, else neat. */
export interface Playing { clip: string; look: number; aside: boolean; worn: boolean }
export interface Preview {
  /** The character has changed: draws them again. */
  changed(): void;
  turn(by: number): void;
  facing(): Facing;
  /** Draws anyone just as the character stands at this moment, to compare them. */
  standing(): (s: State) => Sprite;
}

/**
 * The character neat (not yet worn by the island) and idling as on the island: blinking, now and then a smile; or what
 * `playing` says. `draw` is called with each new picture and its shadow on flat ground; it stops once `on` is off the page.
 * `late`: how many milliseconds behind the clock they are, so several do not blink together.
 */
export function livePreview(on: HTMLElement, cur: () => State, draw: (cast: Cast) => void, playing?: () => Playing, late = 0): Preview {
  // Three-quarters from the front, looking right.
  let facing: Facing = 0;
  let fidget: { face: string; until: number } | null = null;
  let nextFidget = performance.now() + late + 2500;
  let shown = '';
  /** Drawn pictures by what they show; emptied when the character changes. */
  const casts = new Map<string, Cast>();
  const now = () => {
    const time = performance.now() + late, p = playing?.();
    const clip = AUTHORED[p?.clip ?? 'idle'] ?? AUTHORED.idle;
    const frame = Math.floor((time / 1000) * clip.rate) % clip.frames.length;
    if (!p) {
      if (fidget && time > fidget.until) {
        fidget = null;
        nextFidget = time + 2500 + Math.random() * 3000;
      }
      // A smile now and then; never a look aside, so what is tried on is always seen from the side it is turned to.
      if (!fidget && time >= nextFidget) fidget = { face: 'smile', until: time + 1500 };
    }
    const blink = clip.faces?.[frame] === 'blink';
    const face = blink ? 'blink' : p ? (p.aside ? 'aside' : clip.faces?.[frame]) : fidget?.face;
    const look = p ? p.look : 0;
    const pose = look ? { ...(p ? clip.frames[frame] : STAND), look } : clip.frames[frame];
    return {
      key: `${p?.clip}|${frame}|${facing}|${face}|${look}|${p?.worn}`,
      of: (s: State) => drawBody(lookOf(p?.worn ? s : { ...s, wear: 0 }), pose, facing, { face, swing: clip.swing }, p?.clip ?? 'idle', frame),
    };
  };
  const paint = () => {
    const { key, of } = now();
    if (key === shown) return;
    shown = key;
    let cast = casts.get(key);
    if (!cast) casts.set(key, (cast = withSunShadow(of(cur()), SPRITE_W, SPRITE_H, CHARACTER_ORIGIN)));
    draw(cast);
  };
  // Started once on the page; stops when it is taken off it.
  let placed = false;
  const idling = setInterval(() => {
    if (placed && !on.isConnected) return clearInterval(idling);
    placed ||= on.isConnected;
    paint();
  }, 1000 / 24);
  return {
    changed() { casts.clear(); shown = ''; paint(); },
    turn(by) { facing = turnFacing(facing, by); paint(); },
    facing: () => facing,
    standing: () => now().of,
  };
}

/** The character as a code: copied to share it, another pasted in its place to make that character. */
export const codeButton = (cur: () => State, changed: () => void): HTMLButtonElement => pixelButton(say('char.code'), { icon: 'link' }, async () => {
  const code = await characterCode(cur());
  let typed = code;
  void navigator.clipboard?.writeText(code).then(() => toast(say('char.codeCopied')), () => {});
  formDialog(say('char.code'), [textField(say('char.code'), code, (v) => (typed = v), { width: 120 })], async () => {
    if (typed.trim() === code) return;
    const next = await stateFromCode(typed);
    if (!next) return toast(say('char.codeBad'));
    become(cur(), next);
    changed();
  });
});

/** Makes `s` the character `next`, in place. */
export function become(s: State, next: State): void {
  for (const k of Object.keys(s)) delete (s as unknown as Record<string, unknown>)[k];
  Object.assign(s, structuredClone(next));
}
