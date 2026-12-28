// The dog: once freed it trots after the survivor, along the way they came, so it never has to look for one; it can be
// told to stay, sent somewhere (it goes there and comes back) and told to sniff. What it finds or fetches is an
// interaction rule like any other, with the hand `dog` or `sniff` (interactions.ts). Where it is is not saved: a day begins
// with it beside the survivor.
import { cleanAnimal, type Animal, type ClipId } from '@pixel/engine/animals/animal.ts';
import { PRESETS } from '@pixel/engine/animals/animal-presets.ts';
import type { Facing } from '@pixel/engine/core/puppet.ts';
import { facingOf, TURN_MS, turnToward } from '@pixel/engine/world/actor.ts';
import type { Herd } from '@pixel/engine/world/herd.ts';
import { findPath } from '@pixel/engine/world/path.ts';
import type { Thing, World } from '@pixel/engine/world/world.ts';
import type { Play, Spot } from './play.ts';

const preset = PRESETS.find((p) => p.id === 'dog')!.animal;
/** The dog as it is drawn, and any other animal a spot shows, by its preset's name; from the `animals` sheet where that has it. */
export const animalOf = (id: string): Animal => ({ ...cleanAnimal(PRESETS.find((p) => p.id === id)?.animal ?? preset), sprites: id });

/** Metres per second at most, and from where on it runs rather than walks (between the survivor's two speeds). */
const SPEED = { run: 4.2, runs: 2.6 };
/** How far behind the survivor it stops, and how much faster it goes for each metre more: so it falls into their pace. */
const HEEL = 1.1, HURRY = 4;
/** It stops this near in any case: the survivor came back to it. */
const NEAR = 0.8;
/** Farther behind than this (a ladder it cannot climb, say) it simply turns up beside the survivor. */
const LOST = 9;
/** Standing about this long it sits, then lies down, in ms. */
const SITS = 5000, LIES = 14_000;
/** How long it is busy at a spot it was sent to, in ms. */
const BUSY = 1200;

interface Errand { way: Spot[]; done: () => void; inside: boolean; busyUntil?: number; back?: boolean }

export function dogOf(p: Play) {
  const animal = animalOf('dog');
  const pose = { i: 0, j: 0, facing: 0 as Facing, clip: 'idle' as ClipId, started: 0 };
  const placed = { name: 'dog', animal, i: 0, j: 0, facing: 0 as Facing };
  const herd = { poses: [pose] } as unknown as Herd;
  let aim: Facing = 0, turned = 0, rested = 0;
  let world: World | null = null;
  let staying = false;
  let errand: Errand | null = null;
  /** The way the survivor came, oldest first, which the dog walks after them. */
  let trail: Spot[] = [];

  function beside(): void {
    const { actor } = p;
    world = p.world;
    const at = [[0.8, 0.3], [-0.8, 0.3], [0.3, 0.8], [0.3, -0.8], [0, 0]].map(([a, b]) => ({ i: actor.i + a, j: actor.j + b })).find((q) => p.world.canWalk(actor, q));
    Object.assign(pose, at ?? { i: actor.i, j: actor.j });
    trail = [];
  }
  function play(clip: ClipId, ms: number): void {
    if (pose.clip !== clip) Object.assign(pose, { clip, started: ms });
  }
  /** A step toward a spot; whether it is there. */
  function step(to: Spot, speed: number, dt: number, ms: number): boolean {
    const di = to.i - pose.i, dj = to.j - pose.j, d = Math.hypot(di, dj);
    if (d < 0.06) return true;
    const s = Math.min(d, speed * dt);
    pose.i += (di / d) * s;
    pose.j += (dj / d) * s;
    aim = facingOf(di, dj, aim);
    play(speed > SPEED.runs ? 'run' : 'walk', ms);
    rested = ms;
    return d <= s + 0.06;
  }
  /** Frames: following, or on its errand. Nothing moves with `dt` 0. */
  function update(dt: number, ms: number): void {
    if (pose.facing !== aim && ms - turned >= TURN_MS) {
      pose.facing = turnToward(pose.facing, aim);
      turned = ms;
    }
    if (!dt) return;
    const { actor } = p;
    const far = () => Math.hypot(actor.i - pose.i, actor.j - pose.j);
    if (errand) return run(errand, dt, ms);
    if (staying) return rest(ms);
    if (!world || world !== p.world || far() > LOST) beside();
    const last = trail[trail.length - 1] ?? pose;
    if (Math.hypot(last.i - actor.i, last.j - actor.j) > 0.35) trail.push({ i: actor.i, j: actor.j });
    // Along the way it walks, not straight across a bend, where it would fall out of its pace.
    let behind = -HEEL, from: Spot = pose;
    for (const to of [...trail, actor]) {
      behind += Math.hypot(to.i - from.i, to.j - from.j);
      from = to;
    }
    // Near enough: the last bit would be a creep.
    if (behind <= 0.05 || far() < NEAR) {
      trail = trail.slice(-1);
      return rest(ms);
    }
    if (trail.length && step(trail[0], Math.min(SPEED.run, behind * HURRY), dt, ms)) trail.shift();
  }
  function rest(ms: number): void {
    const t = ms - rested;
    play(p.actor.asleep || t > LIES ? 'lie' : t > SITS ? 'sit' : 'idle', ms);
  }
  function run(e: Errand, dt: number, ms: number): void {
    // Left behind in another scene: what it was doing is given up.
    if (world !== p.world) { errand = null; return; }
    if (e.way.length) {
      if (step(e.way[0], SPEED.run, dt, ms)) e.way.shift();
      return;
    }
    e.busyUntil ??= ms + BUSY;
    if (ms < e.busyUntil) return play('eat', ms);
    if (!e.back) {
      // Back to the survivor with it.
      e.back = true;
      e.way = wayTo(p.actor).slice(0, 40);
      return;
    }
    errand = null;
    rested = ms;
    e.done();
  }
  /** Its way to a spot: planned as the survivor's are, or straight there (into a gap no one else could reach). */
  function wayTo(to: Spot): Spot[] {
    const near = [0.7, 1.1].flatMap((r) => Array.from({ length: 8 }, (_, k) => ({ i: to.i + r * Math.cos((k * Math.PI) / 4), j: to.j + r * Math.sin((k * Math.PI) / 4) })))
      .find((q) => p.world.canWalk(q, q) && findPath(p.world, pose, q).length);
    return near ? [...findPath(p.world, pose, near), to] : [to];
  }

  return {
    update,
    /** Whether it is in the scene the survivor is in. */
    here: () => world === p.world,
    at: (): Spot => ({ i: pose.i, j: pose.j }),
    staying: () => staying,
    busy: () => !!errand,
    stay(on: boolean): void {
      staying = on;
      trail = [];
    },
    /** Beside the survivor, with nothing to do: a new morning, or a game begun. */
    heel(): void {
      staying = false;
      errand = null;
      beside();
    },
    /** Sent to a spot; `done` once it is back. `inside`: out of sight while there. */
    send(to: Spot, inside: boolean, done: () => void): void {
      staying = false;
      errand = { way: wayTo(to), inside, done };
    },
    thing(ms: number): Thing | null {
      if (world !== p.world || (errand?.inside && errand.busyUntil && !errand.back)) return null;
      return p.world.animalSprite(placed, 0, ms, herd);
    },
  };
}
