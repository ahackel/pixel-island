// A way round what blocks a walker, for walking where the player taps: A* over tile centres, eight
// neighbours, each step checked with the world's own `canWalk` (water, cliffs, plants, items, walls, doors), and
// the scene's ladders as one more step each, from foot to top or back; then straightened where a direct walk is free.
// Closed doors are planned through (the walker opens them on the way); a ladder on the way is a waypoint to climb from.
import { climbOf, ladderSpots, type Climb, type LadderView, type SceneDoor } from './ways.ts';
import type { World } from './world.ts';

type P = { i: number; j: number };
/** A point of a way; one with `climb` is the foot or top of a ladder, climbed from there to its other end. */
export type Waypoint = P & { climb?: Climb };

/** Whether a step from one point to another is free (`World.walker`). */
type Walk = (from: P, to: P) => boolean;

/** What a ladder costs to climb, against a tile's step. */
const CLIMB_COST = 2.5;
/** The doors a way may go through unless told otherwise: the closed ones. */
const CLOSED = (d: SceneDoor) => d.state === 'closed';

/**
 * Waypoints from `from` to `to`, ending exactly at it; empty when it cannot be reached. Of several places, the way goes to
 * the one soonest walked to, all in one search. Doors `pass` lets through (by default the closed ones) count as open.
 */
export function findPath(world: World, from: P, to: P | readonly P[], pass: (d: SceneDoor) => boolean = CLOSED): Waypoint[] {
  const { w, h } = world.map;
  const walk = world.walker(pass);
  const tile = (p: P) => Math.floor(p.j) * w + Math.floor(p.i);
  const start = tile(from);
  const goals = ('i' in to ? [to] : to).filter((g) => walk(g, g));
  if (!goals.length) return [];
  const straight = goals.find((g) => tile(g) === start || clear(walk, from, g));
  if (straight) return [straight];
  // Each ladder is a step both ways between its foot and its top.
  const links = new Map<number, { n: number; L: LadderView; up: boolean }[]>();
  const link = (a: number, n: number, L: LadderView, up: boolean) => (links.get(a) ?? links.set(a, []).get(a)!).push({ n, L, up });
  for (const L of world.viewLadders()) {
    const f = L.foot[1] * w + L.foot[0], t = L.top[1] * w + L.top[0];
    link(f, t, L, true);
    link(t, f, L, false);
  }
  const via = new Map<number, { L: LadderView; up: boolean }>();
  // The places of the search: every tile's middle by the tile's number, and after them the goals.
  const spot = (k: number): P => (k >= w * h ? goals[k - w * h] : { i: (k % w) + 0.5, j: Math.floor(k / w) + 0.5 });
  const cost = new Map<number, number>([[start, 0]]);
  const came = new Map<number, number>();
  /** The places still to go on from, each with the least a way through it can cost. */
  const open = new Map<number, number>([[start, 0]]);
  const reach = (k: number, n: number, step: number, climb?: { L: LadderView; up: boolean }) => {
    const c = cost.get(k)! + step;
    if (c >= (cost.get(n) ?? Infinity)) return;
    cost.set(n, c);
    came.set(n, k);
    if (climb) via.set(n, climb);
    else via.delete(n);
    const p = spot(n);
    open.set(n, c + Math.min(...goals.map((g) => Math.hypot(p.i - g.i, p.j - g.j))));
  };
  let goal = -1;
  while (open.size) {
    // shortcut: a plain scan for the best; use a heap if maps grow much past 64 by 64.
    let k = -1, least = Infinity;
    for (const [n, f] of open) if (f < least) { k = n; least = f; }
    open.delete(k);
    if (k >= w * h) { goal = k; break; }
    const at = k === start ? from : spot(k);
    const i = k % w, j = Math.floor(k / w);
    for (let nj = Math.max(0, j - 1); nj <= Math.min(h - 1, j + 1); nj++) for (let ni = Math.max(0, i - 1); ni <= Math.min(w - 1, i + 1); ni++) {
      const n = nj * w + ni, step = Math.hypot(ni - i, nj - j);
      // Only where it would be a shorter way, as whether it is free takes long to say.
      if (cost.get(k)! + step < (cost.get(n) ?? Infinity) && clear(walk, at, spot(n))) reach(k, n, step);
    }
    goals.forEach((g, n) => {
      if (Math.abs(Math.floor(g.i) - i) <= 1 && Math.abs(Math.floor(g.j) - j) <= 1 && clear(walk, at, g)) reach(k, w * h + n, Math.hypot(g.i - at.i, g.j - at.j));
    });
    for (const { n, L, up } of links.get(k) ?? []) reach(k, n, CLIMB_COST, { L, up });
  }
  if (goal < 0) return [];
  const cells: number[] = [];
  for (let k = goal; k !== start; k = came.get(k)!) cells.unshift(k);
  // Walked stretches, straightened each on its own, between the ladders climbed.
  const out: Waypoint[] = [];
  let at: P = from;
  let stretch: P[] = [];
  for (const k of cells) {
    const v = via.get(k);
    if (!v) {
      stretch.push(spot(k));
      continue;
    }
    const spots = ladderSpots(v.L);
    const [begin, end] = v.up ? [spots.foot, spots.top] : [spots.top, spots.foot];
    out.push(...straightened(walk, at, [...stretch, begin]));
    out[out.length - 1] = { ...begin, climb: climbOf(v.L, v.up) };
    at = end;
    stretch = [];
  }
  if (stretch.length) out.push(...straightened(walk, at, stretch));
  return out;
}

/** How far ahead along a way a straight walk is tried, so long ways stay cheap to straighten. */
const LOOK = 12;

/**
 * The way with the tile-by-tile turns taken out: from each point, straight on to the furthest later one that can be
 * walked to directly, rather than zigzagging from tile middle to tile middle.
 */
function straightened(walk: Walk, from: P, way: P[]): P[] {
  const out: P[] = [];
  let at = from;
  for (let k = 0; k < way.length;) {
    let far = k;
    for (let m = Math.min(way.length - 1, k + LOOK); m > k; m--) {
      if (clear(walk, at, way[m])) { far = m; break; }
    }
    out.push(way[far]);
    at = way[far];
    k = far + 1;
  }
  return out;
}

/**
 * Whether a straight walk is free: checked every fifth of a metre, and just past every tile edge it crosses, so each
 * step onto another tile is checked as the walker takes it. Through a tile's corner the walker may come by either
 * tile beside it, so both ways round must be free.
 */
function clear(walk: Walk, a: P, b: P): boolean {
  const di = b.i - a.i, dj = b.j - a.j;
  const steps = Math.max(1, Math.ceil(Math.hypot(di, dj) * 5));
  const at = (t: number): P => ({ i: a.i + di * t, j: a.j + dj * t });
  // Where the way crosses tile edges, along i and along j, as fractions of it.
  const edges = (from: number, d: number) => {
    const out: number[] = [];
    if (!d) return out;
    for (let x = d > 0 ? Math.floor(from) + 1 : Math.ceil(from) - 1; d > 0 ? x <= from + d : x >= from + d; x += Math.sign(d)) out.push((x - from) / d);
    return out;
  };
  const across = edges(a.i, di), down = edges(a.j, dj);
  const ts = [...Array.from({ length: steps }, (_, s) => (s + 1) / steps), ...across, ...down].sort((x, y) => x - y);
  const EPS = 1e-6;
  let prev = a;
  for (const t of ts) {
    // Just past an edge, so the point lies in the tile beyond it.
    const p = at(Math.min(1, t + EPS));
    const corner = across.some((x) => Math.abs(x - t) < EPS) && down.some((y) => Math.abs(y - t) < EPS);
    if (corner) {
      const c = at(t), si = Math.sign(di) * EPS * 10, sj = Math.sign(dj) * EPS * 10;
      for (const side of [{ i: c.i + si, j: c.j - sj }, { i: c.i - si, j: c.j + sj }]) {
        if (!walk(prev, side) || !walk(side, p)) return false;
      }
    } else if (!walk(prev, p)) return false;
    prev = p;
  }
  return true;
}
