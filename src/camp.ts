// The survivor's camp: where they may sleep and what keeps them dry and warm (the hut, a campfire by it), what burns
// and frightens animals, the lightning that burns a palm, and when the raft can sail. Plain rules over the save and a
// spot, no page, so the tests can use them (camp.test.ts).
import type { Game } from './save.ts';
import { finished, HUT_AT } from './crafts.ts';
import { edgeKey, type Edge } from '@pixel/engine/world/building/building.ts';
import { LEVEL_PX, TILE_H, TILE_W } from '@pixel/engine/world/terrain.ts';
import type { Key } from './i18n.ts';
import { questsOf } from './islands.ts';
import type { Kind } from './quests.ts';
import { lay, spotsNear, type Shore } from './shore.ts';

type Spot = { i: number; j: number };
const dist = (a: Spot, b: Spot) => Math.hypot(a.i - b.i, a.j - b.j);

/** Where the survivor sleeps: the blanket, in the middle of where the hut goes. */
export const BLANKET = HUT_AT;
export const onBlanket = (at: Spot) => dist(at, BLANKET) < 0.5;

/** The hut, once finished. */
export const hutOf = (g: Pick<Game, 'builds'>) => {
  const b = g.builds.find((x) => x.kind === 'hut');
  return finished(b) ? b : undefined;
};
/** Under the finished hut's roof: on one of its 2×2 cells. */
export const sheltered = (g: Pick<Game, 'builds'>, at: Spot) =>
  !!hutOf(g) && Math.abs(Math.floor(at.i) + 0.5 - HUT_AT.i) < 1 && Math.abs(Math.floor(at.j) + 0.5 - HUT_AT.j) < 1;
/** The hut's wall height, in levels: about the survivor's height. */
export const HUT_HEIGHT = 4;
/** How far to the side of the survivor, from their middle to a wall's, a wall before them still hides them or what is close by, in pixels. */
const HUT_SIDE = 28;
/** What is out of the way stays so until the survivor is this much farther off, in pixels, so nothing flips back and forth at the limit. */
const HUT_SLACK = 6;
/** What of the hut is out of the way of the survivor: the walls shrunk to a stub (`edgeKey`), and whether the roof is off. */
export interface HutOpen { down: Set<string>; roof: boolean }
/**
 * The walls that stand before the survivor and hide them, each for itself, wherever they are, in the hut or behind it; and the
 * roof, off with any wall, and over or before the survivor. `feet` is where they stand on screen, in pixels from the hut's middle;
 * `was` is how it is now.
 */
export function hutOpen(walls: readonly Edge[], at: Spot, feet: { x: number; y: number }, was: HutOpen): HutOpen {
  const high = HUT_HEIGHT * LEVEL_PX;
  const down = new Set(walls.filter((e) => {
    const slack = was.down.has(edgeKey(e)) ? HUT_SLACK : 0;
    const i = e.i - HUT_AT.i + (e.axis === 'H' ? 0.5 : 0), j = e.j - HUT_AT.j + (e.axis === 'V' ? 0.5 : 0);
    const aside = Math.abs(((i - j) * TILE_W) / 2 - feet.x), below = ((i + j) * TILE_H) / 2 - feet.y;
    const past = e.axis === 'H' ? at.j - e.j : at.i - e.i;
    return past < slack / TILE_W && aside < HUT_SIDE + slack && below > -slack && below < high + slack;
  }).map(edgeKey));
  // The roof on the screen: its eaves at the walls' tops, rising to its top over the hut's middle.
  const slack = was.roof ? HUT_SLACK : 0, aside = Math.abs(feet.x) / (TILE_W + 8 + slack);
  const under = Math.abs(at.i - HUT_AT.i) < 1 && Math.abs(at.j - HUT_AT.j) < 1;
  return { down, roof: under || down.size > 0 || (feet.y < 0 && aside < 1 && -feet.y < high + 24 * (1 - aside) + slack) };
}
/** By a burning campfire (the stump is too wild a fire to sleep by). */
export const byFire = (g: Pick<Game, 'fires'>, at: Spot) => g.fires.some((f) => dist(f, at) <= 2.5);
/** How near the hut a campfire counts as its own, in metres. */
export const HUT_FIRE = 3;
export const byHut = (at: Spot) => dist(at, HUT_AT) <= HUT_FIRE;
/** The fire quest is under way: the torch is for a campfire by the hut, and lights none elsewhere. */
export const wantsFire = (g: Pick<Game, 'quest' | 'story'>) => questsOf(g)[g.quest.quest].goal === 'campfire' && !g.quest.done;

/** Why the survivor will not lie down on the blanket now, if they will not: in the rain they sleep only under the hut's roof. */
export function sleepRefused(g: Pick<Game, 'builds'>, at: Spot, weather: { rain: number }): Key | null {
  if (weather.rain > 0.4 && !sheltered(g, at)) return 'think.rainSleep';
  return null;
}
/** In a storm, sleep out of the hut and away from a fire is broken by thunder. */
export const stormWakes = (g: Pick<Game, 'builds' | 'fires'>, at: Spot, kind: Kind) => kind === 'storm' && !byFire(g, at) && !sheltered(g, at);

/** The raft, finished, by the survivor, and the sea not stormy. */
export function canSail(g: Pick<Game, 'builds'>, at: Spot, kind: Kind): boolean {
  const r = g.builds.find((b) => b.kind === 'raft');
  return finished(r) && dist(r!, at) <= 1.5 && kind !== 'storm';
}

/** How far a fire scares animals off, in metres: a fire burning on the ground, and a torch carried about. */
export const FIRE_FEAR = 3.5;
export const TORCH_FEAR = 1.6;
export interface Burning { i: number; j: number; fear: number }
/** Every fire burning now, and how far each one frightens: the campfires, the palm lightning left alight, a torch carried at `torch`. */
export function burning(g: Pick<Game, 'fires' | 'struck'>, palms: readonly Spot[], torch: Spot | null): Burning[] {
  return [
    ...g.fires.map((f) => ({ i: f.i, j: f.j, fear: FIRE_FEAR })),
    ...(g.struck === null ? [] : [{ i: palms[g.struck].i, j: palms[g.struck].j, fear: FIRE_FEAR }]),
    ...(torch ? [{ i: torch.i, j: torch.j, fear: TORCH_FEAR }] : []),
  ];
}
/** The fire nearest an animal, if one is near enough to frighten it. */
export function fireNear(at: Spot, lit: readonly Burning[]): Burning | null {
  let best: Burning | null = null;
  let bestD = Infinity;
  for (const f of lit) {
    const d = dist(f, at);
    if (d <= f.fear && d < bestD) [best, bestD] = [f, d];
  }
  return best;
}

/** The tall palms can be felled and draw lightning; the sapling is too small. */
export const isTall = (palm: { plant: string }) => palm.plant !== 'plant-palms-2';
/** Burns the tall palm nearest `near` down to a burning stump, its crown's twigs dry wood round it. Whether there was one. */
export function burnPalm(s: Shore, g: Game, near: Spot): boolean {
  let best = -1;
  let bestD = Infinity;
  s.palms.forEach((p, k) => {
    const d = dist(p, near);
    // A sapling is too small to draw lightning.
    if (isTall(p) && !g.felled.includes(k) && d < bestD) [best, bestD] = [k, d];
  });
  if (best < 0) return false;
  g.struck = best;
  for (const twig of spotsNear(s, s.palms[best], 3, 0.8, 0.9)) lay(g, 'wood', twig);
  return true;
}
