// A small flame, as on a torch, a burning stump or a campfire's logs, and the torch itself: hand-drawn rows of letters.
// The flame is a picture of its own that glows (`Picture.glow`), laid over what burns (`flameOn`). The torch is one
// asset, the same hung on a cave wall (decor.ts) and carried in a game's hand, with the `torch` particle system
// (world/particles.ts: its sparks and its glow halo) at the flame's heart.
import { PALETTE } from '../core/palette.ts';
import type { Picture, Thing } from './island.ts';

/** A flame's colours: the palette's fire tones. */
export const FLAME_COLORS: Record<string, string> = { W: PALETTE.blaze.base, y: PALETTE.flare.base, o: PALETTE.flame.base, r: PALETTE.flame.shade };
/** Three frames of flicker, 7 wide. */
export const FLAMES = [
  ['...y...', '..yo...', '..ooy..', '.oyyo..', '.oyWyo.', 'oyWWyo.', 'oyWWyyo', '.ryyyr.'],
  ['....y..', '...oy..', '..oyo..', '..oyyo.', '.oyWyo.', '.oyWWyo', 'oyWWyyo', '.ryyyr.'],
  ['.......', '..y....', '..oy...', '.oyyo..', '.oyWyo.', 'oyWWyo.', 'oyyWWyo', '.ryyyr.'],
];
/** The heart of the flame in every frame of FLAMES: where its light sits. */
export const FLAME_GLOW = { x: 3, y: 5 };
/** One of a flame's frames at a time: every fire flickers at the same pace, `salt` putting one out of step. */
export const flameFrame = <T>(frames: readonly T[], ms: number, salt = 0) => frames[Math.floor(ms / 140 + salt) % frames.length];
/** A stick `n` rows long, not quite straight: its top bends aside, a stub of a twig halfway down. W wood, w its shade. */
export const shaft = (n: number) => Array.from({ length: n }, (_, y) =>
  y === n - 1 ? '...w...' : y < Math.round(n / 4) ? '....W..' : y === Math.round(n / 2) ? '..wW...' : '...W...');
/** How much a flame's reach breathes at this moment, about 1: a few percent either way, never in a steady beat. */
export const flicker = (ms: number, phase = 0) => 1 + 0.04 * Math.sin(ms / 83 + phase) + 0.03 * Math.sin(ms / 31 + 1.7 + phase * 2.3);

/** The flame's frames as glowing pictures, made once. */
const FLAME_PICTURES: Picture[] = FLAMES.map((rows) => ({ get: (x, y) => FLAME_COLORS[rows[y]?.[x]] ?? null, glow: true }));
/** A flame burning on a thing, its heart at the thing's point `at`: a hair in front, so it is drawn over it; `salt` as in `flameFrame`. */
export function flameOn(t: Thing, at: { x: number; y: number }, ms: number, salt = 0): Thing {
  return {
    spot: { ...t.spot, i: t.spot.i + 0.001, j: t.spot.j + 0.001 }, picture: flameFrame(FLAME_PICTURES, ms, salt), w: 7, h: 8,
    foot: { x: FLAME_GLOW.x - at.x + t.foot.x, y: FLAME_GLOW.y - at.y + t.foot.y }, shadow: [],
  };
}

/**
 * The torch: a stick with room above it for its flame (`flameOn` at `fx`, the flame's heart), in the palette's letters
 * (W wood, w its shade: the letters a tool item's legend gives them too), and the particle system there. Hung on a cave
 * wall or held in a hand, it is this.
 */
export const TORCH = {
  rows: [...FLAMES[0].map((r) => '.'.repeat(r.length)), ...shaft(10)],
  colors: { W: PALETTE.wood.base, w: PALETTE.wood.shade } as Record<string, string>,
  fx: { ...FLAME_GLOW, system: 'torch' },
};
