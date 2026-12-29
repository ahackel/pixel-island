// The gulls of the rocky island: they circle over the plateau and the beach by day, come down to walk and peck or to swim on
// the sea, and roost by the nests at night. Food left lying out one of them steals, one at a time: it circles over it first, comes down, pecks and
// is off with it. Someone near, the dog or a fire frightens them away. Where they are is not saved: a day begins with them
// in the air. The flock knows nothing of the page; what it needs of the world is given (`Shores`), so the tests can give it a flat one.
import type { ClipId } from '@pixel/engine/animals/animal.ts';
import type { Facing } from '@pixel/engine/core/puppet.ts';
import { facingOf, TURN_MS, turnToward } from '@pixel/engine/world/actor.ts';
import { ocean } from '@pixel/engine/world/ocean.ts';
import type { Herd } from '@pixel/engine/world/herd.ts';
import { LEVEL_PX } from '@pixel/engine/world/terrain.ts';
import type { Thing, World } from '@pixel/engine/world/world.ts';
import type { Burning } from './camp.ts';
import { BAIT, type BagItem } from './crafts.ts';
import { animalOf } from './dog.ts';
import type { Spot } from './play.ts';
import type { Lying } from './save.ts';

export const FLOCK = 5;
/** Metres a second in the air, on foot and swimming. */
const FLY = 2.4, WALK = 0.5, SWIM = 0.25;
/** How high they circle over the highest ground about, in levels, and a thief over what it is after. */
const HIGH = 7, LOW = 4;
/** Levels a second up, frightened up, and down. */
const CLIMB = 2.5, BOLT = 5, SINK = 4;
/** How fast they turn in the air, in radians a second. */
const TURN = 1.9;
/** Someone this near, in metres, frightens one on the ground, and keeps them off what lies there. */
export const SHY = 1.9;
/** How long food lies out before one comes for it, how long it then circles over it, and pecks at it, in seconds. */
export const NOTICE = 6, WARN = 4, PECK = 1.4;
/** How long before the next one tries: frightened off, and once one got away with something. */
const AGAIN = 12, FED = 30;
/** How long one is seen carrying what it stole. */
const EATS = 7;

/** What the flock needs of the island. */
export interface Shores {
  /** The height of the ground, or of the water over it, in levels. */
  ground(at: Spot): number;
  /** Whether a gull on foot can go from one spot to another; from a spot to itself, whether it can stand there. */
  walks(from: Spot, to: Spot): boolean;
  /** Where they may come down, and the middles of where they circle. */
  land: readonly Spot[];
  /** Where on the sea they may come down to swim. */
  sea: readonly Spot[];
  /** Whether a gull can swim at a spot. */
  swims(at: Spot): boolean;
  /** Where they sleep, by the nests. */
  roosts: readonly Spot[];
}
/** What goes on round them in a frame. */
export interface About {
  night: boolean;
  /** Who frightens them: the survivor and the dog. */
  feared: readonly Spot[];
  lit: readonly Burning[];
  lying: readonly Lying[];
  /** Whether one may steal now (not while the survivor sleeps, reads or is away). */
  open: boolean;
}
type Mode = 'soar' | 'down' | 'ground' | 'swim' | 'roost';
export interface Gull {
  i: number; j: number;
  /** Levels, as the ground's. */
  level: number;
  /** Heading in radians on the map. */
  a: number;
  mode: Mode;
  /** The middle of its circle, the circle's radius, which way round and how far round it is. */
  round: Spot & { r: number; way: number; at: number };
  /** Seconds until it thinks of something else. */
  until: number;
  /** Frightened: up as fast as it can. */
  bolts: boolean;
  /** Where it comes down, or walks to. */
  goal: Spot | null;
  /** On the ground or the water: seconds until it takes off again. */
  stays: number;
  carries: BagItem | null;
  /** Whether it was on the water a moment ago, and when it last came down on it or left it, in ms. */
  afloat: boolean;
  splashed: number;
  clip: ClipId;
  started: number;
  facing: Facing;
  aim: Facing;
  turned: number;
}
const apart = (a: Spot, b: Spot) => Math.hypot(a.i - b.i, a.j - b.j);

export function flockOf(shores: Shores, random: () => number) {
  const gulls: Gull[] = [];
  /** The one that is after something, what, and for how long it has circled over it or pecked at it. */
  let theft: { gull: Gull; loot: Lying; warned: number; pecked: number } | null = null;
  /** Seconds until one may go after food lying out. */
  let wait = NOTICE;
  const between = (lo: number, hi: number) => lo + random() * (hi - lo);
  const any = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];

  function play(g: Gull, clip: ClipId, ms: number): void {
    if (g.clip !== clip) Object.assign(g, { clip, started: ms });
  }
  function circle(g: Gull, at: Spot, r: number): void {
    g.round = { i: at.i, j: at.j, r, way: random() < 0.5 ? 1 : -1, at: Math.atan2(g.j - at.j, g.i - at.i) };
  }
  /** Up in the air, round a place: half the time one near `by`, so the survivor sees something of them. */
  function soar(g: Gull, by?: Spot): void {
    const near = by && random() < 0.5 ? { i: by.i + between(-3, 3), j: by.j + between(-3, 3) } : any(shores.land);
    circle(g, near, between(2.2, 4));
    Object.assign(g, { mode: 'soar', goal: null, bolts: false, until: between(8, 18) });
  }
  function bolt(g: Gull, from: Spot): void {
    const away = Math.atan2(g.j - from.j, g.i - from.i);
    soar(g);
    g.a = away;
    circle(g, { i: g.i + 6 * Math.cos(away), j: g.j + 6 * Math.sin(away) }, 3);
    g.bolts = true;
  }
  const fireBy = (at: Spot, lit: readonly Burning[]) => lit.find((f) => apart(f, at) <= f.fear);
  /** Who or what would frighten a gull at a spot. */
  const danger = (at: Spot, o: About): Spot | undefined => o.feared.find((f) => apart(f, at) < SHY) ?? fireBy(at, o.lit);
  const down = (g: Gull, goal: Spot) => void Object.assign(g, { mode: 'down', goal, bolts: false });
  function alight(g: Gull, o: About): void {
    const sea = shores.sea.length > 0 && random() < 0.4;
    const free = Array.from({ length: 12 }, () => any(sea ? shores.sea : shores.land)).filter((s) => (sea ? shores.swims(s) : shores.walks(s, s)) && !danger(s, o) && gulls.every((h) => h === g || apart(h.goal ?? h, s) > 0.8));
    const [by] = o.feared;
    const to = by && random() < 0.5 ? free.sort((a, b) => apart(a, by) - apart(b, by))[0] : free[0];
    if (to) down(g, to);
    else soar(g, by);
  }

  /** On toward a heading, no faster round than it can turn. */
  function fly(g: Gull, to: Spot, speed: number, turn: number, dt: number): void {
    const d = Math.atan2(to.j - g.j, to.i - g.i) - g.a, off = Math.atan2(Math.sin(d), Math.cos(d));
    g.a += Math.max(-turn * dt, Math.min(turn * dt, off));
    g.i += Math.cos(g.a) * speed * dt;
    g.j += Math.sin(g.a) * speed * dt;
    g.aim = facingOf(Math.cos(g.a), Math.sin(g.a), g.aim);
  }
  /** Up or down toward a level, never into the ground. */
  function rise(g: Gull, level: number, dt: number): void {
    const by = level - g.level;
    g.level = Math.max(shores.ground(g), g.level + Math.max(-SINK * dt, Math.min((g.bolts ? BOLT : CLIMB) * dt, by)));
  }
  /** The highest ground about, and a little ahead, so they are up before a cliff. */
  function top(g: Gull): number {
    let best = shores.ground(g);
    for (let k = 0; k < 8; k++) for (const r of [1.2, 2.4]) best = Math.max(best, shores.ground({ i: g.i + r * Math.cos((k * Math.PI) / 4), j: g.j + r * Math.sin((k * Math.PI) / 4) }));
    return best;
  }

  function inAir(g: Gull, o: About, dt: number, ms: number): void {
    const thief = theft?.gull === g ? theft : null, c = g.round;
    c.at += (c.way * FLY * dt) / c.r;
    const over = thief && apart(g, thief.loot) < 3.5;
    const level = over ? shores.ground(thief.loot) + LOW : top(g) + HIGH;
    // A way ahead on the circle, so it leads the gull round.
    fly(g, { i: c.i + c.r * Math.cos(c.at + c.way * 0.5), j: c.j + c.r * Math.sin(c.at + c.way * 0.5) }, FLY, TURN, dt);
    // Kept from running ahead round the circle while the gull is still on its way there.
    if (apart(g, c) > c.r + 1) c.at = Math.atan2(g.j - c.j, g.i - c.i);
    rise(g, level, dt);
    // Flapping to climb, and a few beats now and then.
    play(g, level - g.level > 0.6 || Math.sin(c.at * 2.3) > 0.8 ? 'fly' : 'glide', ms);
    if (thief) {
      if (over && o.open) thief.warned += dt;
      if (thief.warned >= WARN) down(g, thief.loot);
      return;
    }
    g.until -= dt;
    if (g.carries && g.until <= 0) g.carries = null;
    else if (g.until > 0 || g.carries) return;
    if (o.night) return down(g, shores.roosts[gulls.indexOf(g) % shores.roosts.length] ?? any(shores.land));
    if (random() < 0.55) alight(g, o);
    else soar(g, o.feared[0]);
  }
  function comeDown(g: Gull, o: About, dt: number, ms: number): void {
    const goal = g.goal!, d = apart(g, goal), floor = shores.ground(goal);
    // Straight for it, slower the nearer.
    g.a = Math.atan2(goal.j - g.j, goal.i - g.i);
    if (d > 0.02) fly(g, goal, Math.min(FLY, 0.5 + 1.4 * d, d / dt), Infinity, dt);
    rise(g, Math.max(floor + Math.min(HIGH, d * 1.5), d > 1.5 ? shores.ground(g) + 1.5 : 0), dt);
    play(g, d < 1.3 || g.level < floor + 1.5 ? 'fly' : 'glide', ms);
    if (d > 0.05 || g.level - floor > 0.15) return;
    g.level = floor;
    const mode: Mode = theft?.gull === g ? 'ground' : o.night ? 'roost' : shores.swims(goal) ? 'swim' : 'ground';
    Object.assign(g, { mode, goal: null, until: between(1, 2.5), stays: between(9, 20) });
    play(g, 'idle', ms);
  }
  /** Paddling about on the water, turning back where it gets too shallow. */
  function afloat(g: Gull, o: About, dt: number, ms: number): void {
    g.stays -= dt;
    if (o.night || g.stays <= 0) return soar(g, o.feared[0]);
    g.a += Math.sin(g.stays * 0.7) * 0.5 * dt;
    const to = { i: g.i + Math.cos(g.a) * SWIM * dt, j: g.j + Math.sin(g.a) * SWIM * dt };
    if (shores.swims(to)) Object.assign(g, to);
    else g.a += 2 * dt;
    g.aim = facingOf(Math.cos(g.a), Math.sin(g.a), g.aim);
    play(g, 'idle', ms);
  }
  function onFoot(g: Gull, o: About, dt: number, ms: number): void {
    if (theft?.gull === g) {
      play(g, 'eat', ms);
      if (o.open) theft.pecked += dt;
      return;
    }
    g.stays -= dt;
    if (o.night || g.stays <= 0) {
      soar(g, o.feared[0]);
      if (o.night) g.until = 2;
      return;
    }
    if (g.goal) {
      const d = apart(g, g.goal), s = Math.min(d, WALK * dt);
      const to = { i: g.i + ((g.goal.i - g.i) / (d || 1)) * s, j: g.j + ((g.goal.j - g.j) / (d || 1)) * s };
      if (d > 0.03 && shores.walks(g, to)) {
        g.aim = facingOf(to.i - g.i, to.j - g.j, g.aim);
        Object.assign(g, to, { level: shores.ground(to) });
        return play(g, 'walk', ms);
      }
      g.goal = null;
      g.until = between(0.8, 2.5);
      return play(g, random() < 0.6 ? 'eat' : 'idle', ms);
    }
    g.until -= dt;
    if (g.until > 0) return;
    const a = random() * Math.PI * 2, r = between(0.4, 1.2);
    g.goal = { i: g.i + r * Math.cos(a), j: g.j + r * Math.sin(a) };
  }

  /** Whether food lies where one would dare to take it. */
  const tempting = (l: Lying, o: About) => BAIT.includes(l.item) && !danger(l, o);
  /** Picks a thief when food lies out, calls it off when it is frightened or the food gone; what was stolen now, if anything. */
  function steal(o: About, dt: number): Lying | null {
    if (theft) {
      const { gull, loot } = theft, scare = danger(loot, o);
      if (!o.lying.includes(loot) || scare || o.night) {
        theft = null;
        wait = AGAIN;
        if (scare && gull.mode !== 'soar') bolt(gull, scare);
        else soar(gull);
        return null;
      }
      if (theft.pecked < PECK) return null;
      theft = null;
      wait = FED;
      const from = o.feared[0] ?? loot;
      bolt(gull, apart(from, gull) > 0.01 ? from : { i: gull.i - 1, j: gull.j });
      Object.assign(gull, { carries: loot.item, until: EATS });
      return loot;
    }
    if (o.night || !o.open) return null;
    const bait = o.lying.filter((l) => tempting(l, o));
    if (!bait.length) {
      // What is put down next is noticed after a while, not at once.
      wait = Math.max(wait, NOTICE);
      return null;
    }
    wait -= dt;
    if (wait > 0) return null;
    const free = gulls.filter((g) => !g.carries && g.mode !== 'roost');
    let best: { gull: Gull; loot: Lying } | null = null;
    for (const gull of free) for (const loot of bait) if (!best || apart(gull, loot) < apart(best.gull, best.loot)) best = { gull, loot };
    if (!best) return null;
    theft = { ...best, warned: 0, pecked: 0 };
    soar(best.gull);
    circle(best.gull, best.loot, 1.6);
    return null;
  }

  /** A new day, or a new game: all of them up in the air. */
  function fresh(): void {
    theft = null;
    wait = NOTICE;
    gulls.length = 0;
    if (!shores.land.length) return;
    for (let k = 0; k < FLOCK; k++) {
      const at = any(shores.land), a = random() * Math.PI * 2;
      const g: Gull = { i: at.i, j: at.j, level: 0, a, mode: 'soar', round: { ...at, r: 3, way: 1, at: a }, until: 0, bolts: false, goal: null, stays: 0, carries: null, afloat: false, splashed: -Infinity, clip: 'glide', started: 0, facing: 0, aim: 0, turned: 0 };
      gulls.push(g);
      soar(g);
      g.until = between(1, 14);
      g.level = top(g) + HIGH;
    }
  }
  fresh();

  return {
    gulls: gulls as readonly Gull[],
    fresh,
    /** Moves them on by `dt` seconds; what one stole in it, which is the game's to take away. */
    update(dt: number, ms: number, o: About): Lying | null {
      if (!dt) return null;
      const stolen = steal(o, dt);
      for (const g of gulls) {
        const low = g.mode === 'ground' || g.mode === 'swim' || g.mode === 'roost' || (g.mode === 'down' && g.level - shores.ground(g) < 2);
        const scare = low ? danger(g, o) : undefined;
        if (scare) {
          if (theft?.gull === g) [theft, wait] = [null, AGAIN];
          bolt(g, scare);
        }
        if (g.mode === 'soar') inAir(g, o, dt, ms);
        else if (g.mode === 'down') comeDown(g, o, dt, ms);
        else if (g.mode === 'ground') onFoot(g, o, dt, ms);
        else if (g.mode === 'swim') afloat(g, o, dt, ms);
        else if (o.night) play(g, 'lie', ms);
        else soar(g);
        if (g.afloat !== (g.mode === 'swim')) Object.assign(g, { afloat: !g.afloat, splashed: ms });
        if (g.facing !== g.aim && ms - g.turned >= TURN_MS) {
          g.facing = turnToward(g.facing, g.aim);
          g.turned = ms;
        }
      }
      return stolen;
    },
    /** The one the dog would chase, if any is on the ground or coming down for food: the thief before others, else the nearest to `at` within `far`. */
    quarry(at: Spot, far: number): Gull | null {
      const thief = theft?.gull;
      if (thief && thief.mode !== 'soar' && apart(thief, at) <= far) return thief;
      return gulls.filter((g) => g.mode === 'ground' && apart(g, at) <= far).sort((a, b) => apart(a, at) - apart(b, at))[0] ?? null;
    },
    /** Whether one is after food now. */
    thief: () => theft?.gull ?? null,
  };
}
export type Flock = ReturnType<typeof flockOf>;

const animal = animalOf('gull');
/** Each gull's own copy, out of step with the others. */
const placed = Array.from({ length: FLOCK }, (_, k) => ({ name: 'gull', animal, i: k * 0.37, j: k * 0.61, facing: 0 as Facing }));
/** Rows of a swimming gull's picture under the water: its legs and belly. */
const DRAUGHT = 5;
const wet = new WeakMap<Thing['picture'], Thing['picture']>();
/** A gull afloat: a waterline across it, with foam a pixel to either side, and what is under it fading into the sea. */
function swimming(t: Thing): Thing {
  const line = t.foot.y - DRAUGHT;
  let picture = wet.get(t.picture);
  if (!picture) {
    const dry = t.picture;
    wet.set(dry, (picture = {
      get(x, y) {
        const c = dry.get(x - 1, y), down = y - line;
        if (down < 0) return c;
        if (down === 0) return c ? ocean.shore : dry.get(x - 2, y) || dry.get(x, y) ? ocean.wave : null;
        return c && c.slice(0, 7) + Math.round(140 * (1 - down / DRAUGHT)).toString(16).padStart(2, '0');
      },
    }));
  }
  return { ...t, picture, w: t.w + 2, foot: { x: t.foot.x + 1, y: t.foot.y }, under: line + 1, shadow: [] };
}
/** How long it splashes as it comes down on the water or takes off from it, in ms; the drops are the `splash` particles. */
const SPLASH = 220;
/** The gulls to draw, each over its shadow, with what one carries off in its beak. */
export function gullThings(flock: Flock, world: World, ms: number, lying: Record<BagItem, (spot: Thing['spot']) => Thing>): Thing[] {
  return flock.gulls.flatMap((g, k) => {
    const plain = world.animalSprite(placed[k], 0, ms, { poses: [g] } as unknown as Herd);
    // Thrown up from the waterline, or from the water under it, however high it is by now.
    const over = g.mode === 'swim' ? -DRAUGHT : Math.round((g.level - plain.spot.level) * LEVEL_PX);
    const t: Thing = ms - g.splashed < SPLASH ? { ...plain, fx: { system: 'splash', x: plain.foot.x, y: plain.foot.y + over } } : plain;
    if (g.mode === 'swim') return [{ ...swimming(t), spot: { ...t.spot, level: g.level - DRAUGHT / LEVEL_PX } }];
    const casts = t.spot, spot = { ...casts, level: g.level };
    const own: Thing = { ...t, spot, ...(g.level - casts.level > 0.1 && { casts }) };
    if (!g.carries) return [own];
    const beak = { i: g.i + 0.35 * Math.cos(g.a), j: g.j + 0.35 * Math.sin(g.a) };
    return [own, { ...lying[g.carries]({ ...beak, level: g.level }), casts: { ...beak, level: casts.level } }];
  });
}
