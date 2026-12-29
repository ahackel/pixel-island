// The rim light of the figures in a scene (`Thing.rim`): from every lamp in reach (a fire, a wall torch, what is held in the hand,
// daylight at a cave's mouth), the nearest strongest, on the side it stands and in its colour, and under the open sky the sky's
// blue as far as no lamp outshines it: by day none does, and lightning turns it white. All of it changes smoothly as a figure walks.
import { SKY_RIM, type Rim } from '../core/puppet.ts';
import type { Thing } from './island.ts';
import type { TileLight } from './world.ts';

/** How strongly a lamp lights an edge, 0 to 1: so much over the near half of its reach, then fading out. */
const LAMP = 0.9;
/** How far over its feet the middle of a figure is, in pixels, and how much taller it is than wide: a light in its own hand is seen from there. */
const MIDDLE = 16, TALL = 3;

/** The open sky over a scene, 0 to 1 each: how dark it is, as lamps only show on an edge as far as it is, and how bright lightning flashes, which turns the sky's light white. */
export interface SkyNow { dark: number; flash: number }

/** Turns the rim light of every figure in `things` to the lamps of a light field (`World.lightField`) and the sky; null for `sky` where there is none, as in a cave. */
export function aimRims(things: readonly Thing[], field: TileLight | null, sky: SkyNow | null): void {
  const { dark, flash } = sky ?? { dark: 1, flash: 0 };
  const show = dark * (1 - flash), white = Math.min(1, flash * 2.5);
  // White while a flash still fades: at its brightest the ground is as white.
  const above = { ...SKY_RIM, rgb: SKY_RIM.rgb.map((v) => v + (255 - v) * white), amount: SKY_RIM.amount + (1 - SKY_RIM.amount) * white };
  for (const t of things) if (t.rim) {
    const lamps = field && show > 0 ? lampRims(t, field).map((l) => ({ ...l, amount: l.amount * show })) : [];
    t.rim = sky ? [...lamps, { ...above, amount: lamps.reduce((k, l) => k * (1 - l.amount / LAMP), above.amount) }] : lamps;
  }
}

function lampRims(t: Thing, { w, h, lamps }: TileLight): Rim[] {
  const i = Math.floor(t.spot.i), j = Math.floor(t.spot.j);
  if (i < 0 || j < 0 || i >= w || j >= h) return [];
  return lamps.flatMap((l) => {
    const di = l.i - t.spot.i, dj = l.j - t.spot.j, straight = Math.hypot(di, dj);
    const q = Math.min(1, 2 - (2 * (straight + l.detour[j * w + i])) / l.r);
    if (q <= 0) return [];
    // A lamp where the figure itself stands is the one it holds.
    const held = t.fx && straight < 0.01;
    const x = held ? (t.fx!.x - t.foot.x) * TALL : di - dj, y = held ? t.fx!.y - t.foot.y + MIDDLE : di + dj, n = Math.hypot(x, y) || 1;
    // Halfway to white: the edge is brighter than what the lamp lights head on, which takes its full colour.
    return [{ x: x / n, y: y / n, rgb: l.rgb.map((v) => (v + 255) / 2), amount: LAMP * q * q * (3 - 2 * q) }];
  });
}
