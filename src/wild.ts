// The night's wild life, never seen: a pair of eyes in the undergrowth here and there, blinking, gone when somebody comes near.
import { h01 } from '@pixel/engine/world/faces.ts';

type Spot = { i: number; j: number };
/** Every other plant hides a pair, others every night; each looks out for some seconds, then not, and blinks as it does (ms). */
const SHARE = 0.5, ROUND = 14_000, LOOKS = 8000, BLINKS = 1900, SHUT = 150;
/** How near nobody may be, nor a fire, in metres. */
const SHY = 4;

/** The plants of `plants` that eyes look out of now, in the night of `day`, away from `feared` (people, the dog, fires). */
export const eyesIn = <P extends Spot>(plants: readonly P[], day: number, ms: number, feared: readonly Spot[]): P[] =>
  plants.filter((p, n) => {
    if (h01(n, day, 1) >= SHARE) return false;
    const t = (ms + h01(n, day, 2) * ROUND) % ROUND;
    return t < LOOKS && t % BLINKS >= SHUT && !feared.some((f) => Math.hypot(f.i - p.i, f.j - p.j) < SHY);
  });
