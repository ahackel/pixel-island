// The way off the island: the survivor walks round behind the finished raft, pushes it out until they wade, jumps on, sits
// down by the mast, and the wind takes them off to the right of the screen. main.ts draws it and fades out; the tutorial playthrough plays it.
import type { Actor } from '@pixel/engine/world/actor.ts';
import { facingOf } from '@pixel/engine/world/actor.ts';
import { heightAt, LEVEL_PX, TILE_W } from '@pixel/engine/world/terrain.ts';
import type { World } from '@pixel/engine/world/world.ts';
import { AUTHORED } from '@pixel/engine/core/poses.ts';

type Spot = { i: number; j: number };
/** The ground point `px` pixels right of `p` on the screen, level with it. */
export const rightOf = (p: Spot, px: number): Spot => ({ i: p.i + px / TILE_W, j: p.j - px / TILE_W });

/** Where the survivor is from the raft's foot, in pixels: pushing behind it, and sitting on it (`up` its logs) left of the mast. */
const BEHIND = -21, SEAT = { x: -8, up: 6 };
/** Speeds in pixels a second, and how long a jump aboard takes and how high it goes (ms, levels). */
const PUSH = 15, GLIDE = 8, SAIL = 62, GAIN = 18;
const HOP = { ms: 450, up: 1.2 };
/** How deep they wade before they jump on, in levels; they give up walking or pushing after so long (ms). */
const WADE = 0.5, LONGEST = { walk: 2500, push: 9000 };

export class SetSail {
  phase: 'walk' | 'push' | 'hop' | 'sail' = 'walk';
  readonly raft: Spot;
  private speed = 0;
  private since: number;
  private from = { i: 0, j: 0, level: 0 };
  constructor(private world: World, private actor: Actor, raft: Spot, ms: number) {
    this.raft = { i: raft.i, j: raft.j };
    this.since = ms;
  }

  /** `dt` seconds on, the sea lifting the raft by `rise` pixels. */
  step(dt: number, ms: number, rise: number): void {
    const { actor, world, raft } = this, t = ms - this.since;
    const next = (phase: SetSail['phase']) => { this.phase = phase; this.since = ms; };
    if (this.phase === 'walk') {
      const to = rightOf(raft, BEHIND), di = to.i - actor.i, dj = to.j - actor.j;
      if (Math.hypot(di, dj) > 0.05 && t < LONGEST.walk) return actor.update(world, dt, di, dj, false, ms);
      return next('push');
    }
    const most = this.phase === 'push' ? PUSH : this.phase === 'hop' ? GLIDE : SAIL;
    this.speed = Math.min(most, this.speed + GAIN * dt);
    Object.assign(raft, rightOf(raft, this.speed * dt));
    if (this.phase === 'push') {
      Object.assign(actor, rightOf(raft, BEHIND));
      actor.facing = facingOf(1, -1, actor.facing);
      // Arms out against the logs, as with something carried.
      const { frames, rate } = AUTHORED.carry;
      actor.frozen = { clip: 'carry', frame: Math.floor((t / 1000) * rate * 0.7) % frames.length };
      const floor = heightAt(world.floor, actor.i, actor.j);
      if (floor > world.water - WADE && t < LONGEST.push) return;
      this.from = { i: actor.i, j: actor.j, level: floor };
      return next('hop');
    }
    // A touch nearer than the raft, to be drawn in front of it.
    const seat = rightOf(raft, SEAT.x), level = world.water + (SEAT.up + rise) / LEVEL_PX;
    seat.i += 0.02;
    seat.j += 0.02;
    const k = this.phase === 'hop' ? Math.min(1, t / HOP.ms) : 1;
    actor.i = this.from.i + (seat.i - this.from.i) * k;
    actor.j = this.from.j + (seat.j - this.from.j) * k;
    actor.deck = this.from.level + (level - this.from.level) * k + HOP.up * 4 * k * (1 - k);
    if (this.phase === 'hop') {
      if (k < 1) return;
      actor.frozen = null;
      // Whatever they were at is over, so they sit straight down.
      actor.emote('use', ms);
      actor.sit(ms);
      next('sail');
    }
    actor.update(world, dt, 0, 0, false, ms);
  }
}
