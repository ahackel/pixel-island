// The small things the survivor does by themself, standing: a glance at what matters, a start at thunder, a scowl at a gull.
// Kept rare, one at a time. Plain rules, no page or engine code; main.ts says what goes on and shows the reaction.
import type { Mood } from '@pixel/engine/character/base.ts';
import type { Gesture } from '@pixel/engine/world/actor.ts';

export interface Reaction {
  /** What it does to their face and head; without either they only look. */
  face?: Mood;
  gesture?: Gesture;
  /** How long it lasts, how long until the next of its kind, and how long they must have stood still before it, in ms. */
  lasts: number;
  every: number;
  still?: number;
  /** Comes even right after another. */
  urgent?: true;
}
/** What they react to, what matters more first. */
export const REACTIONS = {
  /** A gull took the food. */
  theft: { face: 'angry', gesture: 'shake', lasts: 2500, every: 0, urgent: true },
  /** A drop from the cave's roof on the head. */
  drip: { face: 'surprised', gesture: 'startle', lasts: 1200, every: 20_000 },
  thunder: { face: 'surprised', gesture: 'startle', lasts: 1000, every: 45_000 },
  shark: { face: 'gritted', lasts: 2000, every: 60_000 },
  /** A gull circles over the food. */
  thief: { lasts: 1500, every: 20_000 },
  /** The dog is back. */
  dog: { face: 'smile', lasts: 2000, every: 60_000 },
  /** What the quest is about is near, and the player does nothing. */
  sight: { lasts: 1800, every: 25_000, still: 10_000 },
} satisfies Record<string, Reaction>;
export type Moment = keyof typeof REACTIONS;
type Spot = { i: number; j: number };
/** What goes on now, and where: `true` where there is nothing to look at. */
export type Around = Partial<Record<Moment, Spot | boolean | null>>;

/** Quiet between any two reactions, in ms. */
const CALM = 5000;

/** Picks what to react to, if anything, at `ms`, having stood still for `still` ms. */
export function reactions(): (around: Around, ms: number, still: number) => { what: Reaction; at: Spot | null } | null {
  const last = new Map<string, number>();
  let any = -Infinity;
  return (around, ms, still) => {
    for (const [name, what] of Object.entries(REACTIONS) as [Moment, Reaction][]) {
      const at = around[name];
      if (!at || still < (what.still ?? 0) || ms - (last.get(name) ?? -Infinity) < what.every || (!what.urgent && ms - any < CALM)) continue;
      last.set(name, ms);
      any = ms;
      return { what, at: at === true ? null : at };
    }
    return null;
  };
}
