// What the survivor says. A passing thought ("Got one!") is a bubble over their head that goes when read or at a tap.
// A story thought (the morning's, the day plan's, waking to thunder) is a box at the bottom with their face: the island
// dims and stands still until a tap, and thoughts that come meanwhile wait their turn. Talk with someone (dialogue.ts)
// is told in the same box, with the speaker's face, and with the replies to pick under it.
import type { Mood } from '@pixel/engine/character/base.ts';
import type { Actor } from '@pixel/engine/world/actor.ts';
import { SHADOW } from '@pixel/engine/core/palette.ts';
import { C, caps, dialog as storyDialog, pixelButton, S } from '@pixel/shared/game-ui.ts';
import { textWidth } from '@pixel/shared/pixel-font.ts';
import { speechBubble } from '@pixel/shared/pixel-ui.ts';
import type { Dialogue, Reply } from './dialogue.ts';
import type { Effect } from './effects.ts';
import { t } from './i18n.ts';
import { prefs } from './prefs.ts';
import type { Pending } from './moment.ts';

/** How long a thought takes to read: a moment, and more for each letter. */
const readMs = (words: string) => Math.min(12_000, Math.max(3000, 1500 + 70 * words.length));
/** A tap only puts a thought away once it has shown this long, so the tap that caused it does not. */
const TAP_AFTER = 700;
/** The face in the box: the survivor's head in the same three-quarter view always, cut from their picture. */
export const FACE = 22;
/** Paints someone's face, `FACE` square, at x, y; its head moved by `head` in the frame. */
export const drawFace = (by: Actor, head?: [number, number]) => (ctx: CanvasRenderingContext2D, x: number, y: number): void => {
  const me = by.portrait(), moved = by.portrait(head);
  const ink = (px: number, py: number, { picture } = me) => { const c = picture.get(px, py); return c && c !== SHADOW ? c : null; };
  // From the top of the hat or hair down, centred on what is drawn in those rows.
  let top = 0;
  while (top < me.h && ![...Array(me.w).keys()].some((px) => ink(px, top))) top++;
  const xs = [...Array(me.w).keys()].filter((px) => [...Array(FACE).keys()].some((fy) => ink(px, top + fy)));
  const x0 = Math.round((xs[0] + xs[xs.length - 1] + 1) / 2 - FACE / 2);
  for (let fy = 0; fy < FACE; fy++) for (let fx = 0; fx < FACE; fx++) {
    const c = ink(x0 + fx, top + fy - 1, moved);
    if (!c) continue;
    ctx.fillStyle = c;
    ctx.fillRect(x + fx, y + fy, 1, 1);
  }
};

/** The sizes words are tried in, the largest that fits the screen first: a pixel of the interface in screen pixels. */
const SIZES = () => (prefs.largeText ? [S * 1.5, S * 1.25, S] : [S]);
/** A picture shown `size` screen pixels to each of its own. */
function sized(c: HTMLCanvasElement, size: number): HTMLCanvasElement {
  c.style.width = `${c.width * size}px`;
  c.style.height = `${c.height * size}px`;
  return c;
}
/**
 * `words` as `make` draws them, no more than `room(size)` letter pixels to a line, at the first of the sizes at which no word is
 * too long for a line and the whole is no higher than `high` screen pixels; else at the smallest.
 */
function fitting(words: string, high: number, room: (size: number) => number, make: (size: number, room: number) => HTMLCanvasElement): HTMLCanvasElement {
  const longest = Math.max(...words.split(/\s+/).map((w) => textWidth(w))), sizes = SIZES();
  let c!: HTMLCanvasElement;
  for (const size of sizes) {
    if (longest > room(size) && size !== sizes[sizes.length - 1]) continue;
    if ((c = sized(make(size, room(size)), size)).height * size <= high) break;
  }
  return c;
}

export interface Talk {
  /** The bubble and the box, for the page. */
  bubble: HTMLElement;
  dialog: HTMLElement;
  /** A passing thought, by its text id. */
  think(key: string): void;
  unthink(): void;
  /** Whether a passing thought shows. */
  thinking(): boolean;
  /** A story thought, by its text id, after any still waiting. */
  tell(key: string): void;
  /** Talk with `other`, the dialogue called `id`, after any story thought still waiting; `act` does what its nodes do, `wear` puts a mood on their face (their own without one). `from`: another node than its first. */
  talk(id: string, d: Dialogue, other: Actor, act: (effects: readonly Effect[]) => void, wear: (mood?: Mood) => void, from?: string): void;
  /** The survivor asks themselves something, with two or three choices; the one picked is done. */
  ask(key: string, choices: readonly { text: string; pick: () => void }[]): void;
  /** What is told now and what waits, to tell again in a game gone back to. */
  pending(): Pending[];
  /** Goes on in the box, picking reply `n` where there are replies. */
  goOn(n?: number): void;
  /** What the box says, by its text id, and how many replies it offers; null when it is away. */
  told(): { key: string; replies: number } | null;
  /** Whether a story thought is up, which holds the game still. */
  telling(): boolean;
  /** Puts away the story thought shown and those waiting, and the passing one: the night (or the end) begins. */
  forget(): void;
  /** Each frame: the head in the box moves with its gesture, and the bubble goes once read, else follows the survivor's head at screen point `x`, `y`. */
  follow(ms: number, x: number, y: number): void;
}

/** The survivor's talk, on `app`, with `who`'s face; a tap while `paused` leaves a thought up. */
export function talkView(app: HTMLElement, who: Actor, paused: () => boolean): Talk {
  const bubble = Object.assign(document.createElement('div'), { className: 'bubble', hidden: true });
  /** When the passing thought goes away by itself, and when it came. */
  let bubbleUntil = 0;
  let bubbleShown = 0;
  /** Half the bubble's width, its height, and the page's width, in screen pixels: read when they change, not every frame. */
  let bubbleHalf = 0;
  let bubbleHigh = 0;
  let appWidth = app.clientWidth;
  addEventListener('resize', () => (appWidth = app.clientWidth));
  /** The bubble's transform, set only when it changes. */
  let placed = '';

  function think(key: string): void {
    const words = t(key);
    // A bubble leaves the survivor and the ground before them to be seen.
    bubble.replaceChildren(fitting(caps(words), innerHeight * 0.4, (size) => Math.min(90, Math.floor((appWidth - 16) / size) - 8), (size, room) => speechBubble(caps(words), C, size, room)));
    bubble.setAttribute('aria-label', words);
    bubble.hidden = false;
    // Measured once, as it is shown: it only changes with the words.
    bubbleHalf = bubble.offsetWidth / 2;
    bubbleHigh = bubble.offsetHeight;
    bubbleShown = performance.now();
    bubbleUntil = bubbleShown + readMs(words);
    who.talkUntil = bubbleShown + Math.min(readMs(words), 4000);
  }
  function unthink(): void {
    bubble.hidden = true;
    bubbleUntil = 0;
  }
  // Any tap puts a passing thought away (and still walks, picks up, ...), once it has been there a moment.
  app.addEventListener('pointerdown', () => {
    if (!bubble.hidden && performance.now() - bubbleShown > TAP_AFTER && !paused()) unthink();
  }, { capture: true });

  const dialog = Object.assign(document.createElement('div'), { className: 'dialog', hidden: true });
  /** One thing told: who says it, what may be replied, and what comes of it: more of the same talk, or null; `begin` and `done` put on its expression and take it off. */
  interface Told { key: string; by: Actor; replies?: Reply[]; asked?: true; next?: (go?: string) => Told | null; again?: Pending; begin?: () => void; done?: () => void }
  const waiting: Told[] = [];
  let now: Told | null = null;
  let toldShown = 0;
  /** How the head in the box is moved by a gesture. */
  let headShown: [number, number] | undefined;
  const telling = () => !!now;
  const add = (x: Told): void => {
    waiting.push(x);
    if (!now) show(waiting.shift()!);
  };
  const tell = (key: string): void => add({ key, by: who });
  const ask: Talk['ask'] = (key, choices) => add({ key, by: who, asked: true, replies: choices.map(({ text }, n) => ({ text, go: `${n}` })), next: (go) => { choices[Number(go)]?.pick(); return null; } });
  function talk(id: string, d: Dialogue, other: Actor, act: (effects: readonly Effect[]) => void, wear: (mood?: Mood) => void, from = d.start): void {
    const at = (node: string): Told => {
      const n = d.nodes[node];
      return {
        key: n.say, by: n.me ? who : other, replies: n.replies, again: { talk: id, node },
        begin: () => { wear(n.face); other.gesture(n.gesture, performance.now()); },
        done: () => { wear(); other.gesture(undefined, 0); },
        next: (go) => {
          if (n.do) act(n.do);
          const to = go ?? n.go;
          return to ? at(to) : null;
        },
      };
    };
    add(at(from));
  }
  function show(x: Told | null): void {
    now?.done?.();
    now = x;
    headShown = undefined;
    dialog.hidden = !x;
    if (!x) return;
    unthink();
    x.begin?.();
    const words = t(x.key);
    if (x.by !== who) x.by.talkUntil = performance.now() + Math.min(readMs(words), 4000);
    const replies = Object.assign(document.createElement('div'), { className: 'replies' });
    replies.append(...(x.replies ?? []).map((r, n) => pixelButton(t(r.text), { words: t(r.text) }, () => goOn(n))));
    for (const c of replies.querySelectorAll('canvas')) sized(c, SIZES().find((size) => c.width * size <= innerWidth - 24) ?? S);
    dialog.replaceChildren(storyBox(caps(words), x.by), ...(x.replies ? [replies] : []));
    dialog.setAttribute('aria-label', words);
    toldShown = performance.now();
  }
  function goOn(n?: number): void {
    const was = now;
    if (!was || (was.replies && n === undefined)) return;
    const next = was.next?.(was.replies?.[n!]?.go) ?? null;
    // What the talk did may have put everything away (the end).
    if (now === was) show(next ?? waiting.shift() ?? null);
  }
  dialog.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (performance.now() - toldShown > TAP_AFTER) goOn();
  });
  function forget(): void {
    waiting.length = 0;
    show(null);
    unthink();
  }

  /** The box: the face in a frame on the left, the words beside it; as wide as the screen allows. */
  const storyBox = (words: string, by: Actor, head?: [number, number]) => {
    // Room for the replies under it.
    const under = (now?.replies?.length ?? 0) * (14 * SIZES()[0] + 8);
    // What the face and the edges take of the box's width.
    const beside = FACE + 17;
    return fitting(words, innerHeight - 24 - under, (size) => Math.min(200, Math.floor((innerWidth - 24) / size)) - beside, (_, room) => storyDialog(words, drawFace(by, head), room + beside, FACE));
  };

  function follow(ms: number, x: number, y: number): void {
    const head = now?.by.headAt(ms);
    if (now && head !== headShown) dialog.firstElementChild!.replaceWith(storyBox(caps(t(now.key)), now.by, (headShown = head)));
    if (!bubble.hidden && ms > bubbleUntil) unthink();
    if (bubble.hidden) return;
    // Centred over the survivor, but kept on the screen when they stand near its edge, or on a low screen with long words.
    const transform = `translate(${Math.min(appWidth - 8 - bubbleHalf, Math.max(8 + bubbleHalf, x))}px, ${Math.max(8 + bubbleHigh, y)}px) translate(-50%, -100%)`;
    if (transform !== placed) bubble.style.transform = placed = transform;
  }

  return { bubble, dialog, think, unthink, thinking: () => !bubble.hidden && performance.now() <= bubbleUntil, tell, talk, ask, goOn, pending: () => [...(now ? [now] : []), ...waiting].filter((x) => !x.asked).map((x) => x.again ?? { key: x.key }), told: () => (now ? { key: now.key, replies: now.replies?.length ?? 0 } : null), telling, forget, follow };
}
