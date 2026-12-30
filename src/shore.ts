// What the island gives and where things go on it: coconuts under the palms, wood and stones on the
// beach, what a quest brings, and where the hut or raft can be built. Plain rules over the save: the island's ground
// comes in as a few questions (`Shore`), so the tests can use it without a page or the engine.
import type { Game } from './save.ts';
import { BUILDS, finished, HUT_AT, isLoose, lacking, type BagItem, type Build, type BuildKind } from './crafts.ts';
import { questsOf } from './islands.ts';
import { stonesOut } from './quests.ts';

type Spot = { i: number; j: number };

/** The island's ground, as these rules need it. */
export interface Shore {
  /** The middle of every beach tile. */
  beach: readonly Spot[];
  /** Every palm, by the index the save uses (`plant` is its flora id). */
  palms: readonly (Spot & { plant: string })[];
  /** What else grows or lies there and blocks a walker, each `r` metres round its middle: nothing is left inside it. */
  rocks?: readonly (Spot & { r: number })[];
  /** On land, above the water. */
  dry(p: Spot): boolean;
  /** The ground there is high enough over the sea that what lies on it shows. */
  aboveWater(p: Spot): boolean;
  /** The ground's surface at a spot ('beach', ...). */
  surface(p: Spot): string;
  random(): number;
  /**
   * The island scene's markers. Those named for a morning's gift (`wood1`, `wood2`, …, and likewise `coconut`
   * and `stone`) are where the sea leaves it, the same every game; an island with none of a kind has it left anywhere.
   */
  markers?: readonly (Spot & { name: string })[];
}

/** How many pieces of wood the sea leaves lying on the beach at most, and how many each morning brings. */
export const WOOD_LYING = 7;
export const WOOD_WASHED = 3;
/** How many stones there should always be on the island, once a quest has brought them. */
export const STONES_OUT = 2;
/** How far from a palm's middle the sea leaves things, in metres: its trunk stands in the way of anyone walking up to them. */
const TRUNK_CLEAR = 0.8;
/** Whether a spot is `trunk` metres clear of every palm, and inside no rock. */
const clear = (s: Shore, p: Spot, trunk: number) =>
  !s.palms.some((q) => Math.hypot(q.i - p.i, q.j - p.j) < trunk) && !s.rocks?.some((q) => Math.hypot(q.i - p.i, q.j - p.j) < q.r);
/** How near the hut's middle the survivor builds it, in metres: inside it or just outside its walls. */
const HUT_REACH = 2.2;

/** How many of a thing lie on the ground. */
export const lyingCount = (g: Game, item: BagItem) => g.lying.filter((l) => l.item === item).length;
/** Lays a thing on the ground at a spot. */
export const lay = (g: Game, item: BagItem, at: Spot) => g.lying.push({ item, i: at.i, j: at.j });

/** A random spot `r` to `r + span` metres from a point, if it is dry and clear of the palms' trunks and the rocks. */
export function spotNear(s: Shore, p: Spot, r: number, span: number): Spot | null {
  const a = s.random() * Math.PI * 2;
  const d = r + s.random() * span;
  const c = { i: p.i + Math.cos(a) * d, j: p.j + Math.sin(a) * d };
  return s.dry(c) && clear(s, c, 0.6) ? c : null;
}
/** Up to `n` such spots (see `spotNear`), in at most `tries` tries. */
export function spotsNear(s: Shore, p: Spot, n: number, r: number, span: number, tries = 40): Spot[] {
  const out: Spot[] = [];
  for (let k = 0; k < tries && out.length < n; k++) {
    const c = spotNear(s, p, r, span);
    if (c) out.push(c);
  }
  return out;
}

/**
 * Where the sea leaves things: on the beach within `within` metres of `at` (the survivor), where the island is too big
 * to leave them anywhere; or, `marker`, at a marker: the first on it, the rest close round it, the same every game.
 */
export type Around = { at: Spot; within: number } | { marker: Spot };

/** Round a marker, in order: the spot itself, then a ring of eight 0.7 m out, then one of eight 1.4 m out. */
const ROUND = [[0, 0], ...[0.7, 1.4].flatMap((r) => Array.from({ length: 8 }, (_, k) => [r * Math.cos((k * Math.PI) / 4), r * Math.sin((k * Math.PI) / 4)]))];
/** Whether something already lies, stands or burns at a spot, so nothing more is laid there. */
function taken(g: Game, c: Spot, more: readonly Spot[] = []): boolean {
  const near = (o: Spot, r: number) => Math.hypot(o.i - c.i, o.j - c.j) < r;
  return [...g.lying, ...g.items, ...more].some((o) => near(o, 0.5)) || g.fires.some((o) => near(o, 0.8)) || g.builds.some((o) => near(o, 1.5));
}
/** The `n` spots things laid at a marker go to: the first round it (see ROUND) that are above the water and clear of the palms' trunks, the rocks and of what lies there already. */
export function markerSpots(s: Shore, g: Game, at: Spot, n: number): Spot[] {
  const out: Spot[] = [];
  for (const [di, dj] of ROUND) {
    if (out.length >= n) break;
    const c = { i: at.i + di, j: at.j + dj };
    if (s.aboveWater(c) && clear(s, c, TRUNK_CLEAR) && !taken(g, c, out)) out.push(c);
  }
  // A marker with no room round it (it should be moved): what is left goes on it.
  while (out.length < n) out.push({ ...at });
  return out;
}

/** A morning gift's markers (`kind` 'wood': wood1, wood2, …), by their number. */
export function giftMarkers(s: Shore, kind: string): (Spot & { name: string })[] {
  const nth = (name: string) => (name.startsWith(kind) && /^\d+$/.test(name.slice(kind.length)) ? Number(name.slice(kind.length)) : NaN);
  return (s.markers ?? []).filter((m) => !Number.isNaN(nth(m.name))).sort((a, b) => nth(a.name) - nth(b.name));
}
/**
 * Where the sea leaves a morning's thing of `kind` on an island with markers for it: on the first of them (of those
 * `ok` lets) with nothing there yet, or with all of them taken, as close round the first as there is room. Undefined
 * on an island with none, where it is left anywhere; null when `ok` lets none.
 */
function giftSpot(s: Shore, g: Game, kind: string, ok: (m: Spot) => boolean = () => true): Spot | null | undefined {
  const all = giftMarkers(s, kind);
  if (!all.length) return undefined;
  const ms = all.filter(ok);
  if (!ms.length) return null;
  const free = ms.find((m) => !taken(g, m));
  return free ? { i: free.i, j: free.j } : markerSpots(s, g, ms[0], 1)[0];
}

/** Somewhere on the beach, anywhere in its tile, near `around` if there is beach there, else anywhere; there must be beach. */
function onBeach(s: Shore, around?: { at: Spot; within: number }): Spot {
  const near = around ? s.beach.filter((b) => Math.hypot(b.i - around.at.i, b.j - around.at.j) <= around.within) : [];
  const pool = near.length ? near : s.beach;
  // The shore runs through the beach tiles: only a spot whose ground is above the water, so what lies there is seen.
  let at = { i: 0, j: 0 };
  for (let n = 0; n < 50; n++) {
    const b = pool[Math.floor(s.random() * pool.length)];
    at = { i: b.i - 0.3 + s.random() * 0.6, j: b.j - 0.3 + s.random() * 0.6 };
    // Clear of a palm's trunk and of rocks too: a thing lying at its foot cannot be walked up to (the playthrough found a vine so).
    if (s.aboveWater(at) && clear(s, at, TRUNK_CLEAR)) break;
  }
  return at;
}

/**
 * A coconut falls from a palm, near its foot, never more than three under one; a burnt or felled palm has none. On an
 * island with coconut markers it falls on the first free one whose nearest palm still bears.
 */
export function dropCoconuts(s: Shore, g: Game): void {
  const bears = (k: number) => k >= 0 && k !== g.struck && !g.felled.includes(k);
  const nearest = (m: Spot) => s.palms.reduce((best, p, k) => (best < 0 || Math.hypot(p.i - m.i, p.j - m.j) < Math.hypot(s.palms[best].i - m.i, s.palms[best].j - m.j) ? k : best), -1);
  const marked = giftSpot(s, g, 'coconut', (m) => bears(nearest(m)));
  if (marked !== undefined) {
    if (marked) lay(g, 'coconut', marked);
    return;
  }
  const bearing = s.palms.filter((p, k) => k !== g.struck && !g.felled.includes(k) && g.lying.filter((c) => c.item === 'coconut' && Math.hypot(c.i - p.i, c.j - p.j) < 1.8).length < 3);
  if (!bearing.length) return;
  for (const c of spotsNear(s, bearing[Math.floor(s.random() * bearing.length)], 1, 0.7, 0.6, 20)) lay(g, 'coconut', c);
}

/** What the sea brings: the items given. A crate stands on the beach; the small things lie there to be picked up. */
export function washUp(s: Shore, g: Game, items: readonly string[], around?: Around): void {
  if (!s.beach.length) return;
  const spots = around && 'marker' in around ? markerSpots(s, g, around.marker, items.length) : null;
  items.forEach((item, k) => {
    const at = spots ? spots[k] : onBeach(s, around as { at: Spot; within: number } | undefined);
    if (isLoose(item)) lay(g, item, at);
    else g.items.push({ item, ...at });
  });
}

/** Where the sea leaves a morning's thing of `kind`: at its markers, if the island has them, else anywhere on the beach. */
const giftAt = (s: Shore, g: Game, kind: string): Spot => giftSpot(s, g, kind) ?? onBeach(s);

/** Each morning the sea leaves some wood, dry by the time it is found. */
export function washWood(s: Shore, g: Game): void {
  if (!s.beach.length) return;
  for (let n = 0; n < WOOD_WASHED && lyingCount(g, 'wood') < WOOD_LYING; n++) lay(g, 'wood', giftAt(s, g, 'wood'));
}

/** A quest's `stones` effect: stones laid on the beach (from then on `topUpStones` keeps some to find). */
export function layStones(s: Shore, g: Game, n: number, around?: Around): void {
  if (!s.beach.length) return;
  if (around && 'marker' in around) return markerSpots(s, g, around.marker, n).forEach((at) => lay(g, 'stone', at));
  for (let k = 0; k < n; k++) lay(g, 'stone', onBeach(s, around));
}

/** The morning's gifts: a coconut once the last is eaten, and the sea's wood. */
export function morningGifts(s: Shore, g: Game): void {
  if (!lyingCount(g, 'coconut') && !g.bag.includes('coconut')) dropCoconuts(s, g);
  washWood(s, g);
}

/** Once a quest has brought stones there are always STONES_OUT to find, lying about or in the bag (one in a spear or axe is used up). */
export function topUpStones(s: Shore, g: Game): void {
  if (!stonesOut(g.quest.quest, questsOf(g)) || !s.beach.length) return;
  for (let n = lyingCount(g, 'stone') + g.bag.filter((it) => it === 'stone').length; n < STONES_OUT; n++) lay(g, 'stone', giftAt(s, g, 'stone'));
}

/** What the hut's next stage still lacks for someone at its place, `at`; null when they are not there, or it is finished. */
export function hutLacks(g: Pick<Game, 'builds' | 'bag'>, at: Spot): BagItem[] | null {
  const b = g.builds.find((o) => o.kind === 'hut');
  return finished(b) || Math.hypot(HUT_AT.i - at.i, HUT_AT.j - at.j) > HUT_REACH ? null : lacking('hut', b?.stage ?? 0, g.bag);
}

/** The hut (at its fixed place) or raft that could be built, or built further, standing at `at` with what is in the bag. */
export function buildSpot(s: Shore, g: Game, kind: BuildKind, at: Spot): Build | 'new' | null {
  const b = g.builds.find((o) => o.kind === kind);
  if (finished(b) || lacking(kind, b?.stage ?? 0, g.bag).length) return null;
  if (kind === 'hut') return Math.hypot(HUT_AT.i - at.i, HUT_AT.j - at.j) <= HUT_REACH ? b ?? 'new' : null;
  if (b) return Math.hypot(b.i - at.i, b.j - at.j) <= 1.5 ? b : null;
  const surface = s.surface(at);
  const fits = BUILDS[kind].on === 'beach' ? surface === 'beach' : s.dry(at) && surface !== 'beach';
  const clear = !s.palms.some((q, k) => !g.felled.includes(k) && Math.hypot(q.i - at.i, q.j - at.j) < 1.2) && !g.builds.some((o) => Math.hypot(o.i - at.i, o.j - at.j) < 2);
  return fits && clear ? 'new' : null;
}

/**
 * A spot `d` metres to the side on screen from `p`: lying, the body lies across the screen, and +i -j is screen
 * right. `side` -1 is left, 1 right.
 */
export const sideways = (p: Spot, side: number, d: number) => ({ i: p.i + (side * d) / Math.SQRT2, j: p.j - (side * d) / Math.SQRT2 });
/** Half of head to feet, in metres: the lying sprite is some 26 pixels long, and a tile's 32 pixels across are 1.4 metres. */
export const HALF_BODY = 0.6;
/** The side of the screen the head goes, lying at `p`: on dry ground, the feet (if one side must be) toward the water. */
export function headSide(dry: (p: Spot) => boolean, p: Spot): -1 | 1 {
  // Near the body first, then a metre further out: with both ends dry, the head goes inland, the feet toward the sea.
  const score = (side: number) =>
    [HALF_BODY, 1.2].reduce((n, d, k) => n + (k ? 1 : 3) * ((dry(sideways(p, side, d)) ? 2 : 0) + (dry(sideways(p, -side, d)) ? 0 : 1)), 0);
  return score(1) > score(-1) ? 1 : -1;
}

/**
 * Where a new game's survivor wakes washed ashore: on the beach nearest `spawn` (the island's middle) with the sea beside
 * it on screen, so they lie along the water's edge, the feet toward the sea, all of them on the sand (`dry`). With a
 * `hat`, it came off in the sea and lies on the sand beyond their head, if there is sand there.
 */
export function washedUp(s: Shore, spawn: Spot, dry: (p: Spot) => boolean, hat: boolean): { at: Spot; hat: Spot | null } {
  const seaSide = (b: Spot) => [-1, 1].find((side) => !dry(sideways(b, side, 0.9)) && dry(sideways(b, -side, 0.9)));
  const far = (b: Spot) => Math.hypot(b.i - spawn.i, b.j - spawn.j);
  const shore = s.beach.filter((b) => seaSide(b) !== undefined).sort((a, b) => far(a) - far(b))[0] ?? spawn;
  const side = seaSide(shore);
  let at = { ...shore };
  // Up the sand from the sea until head and feet are both on dry ground, with a little to spare.
  const ends = HALF_BODY + 0.4;
  if (side) for (let d = 0.05; d < 1.5 && !(dry(sideways(at, side, ends)) && dry(sideways(at, -side, ends))); d += 0.05) at = sideways(shore, -side, d);
  if (!dry(at)) at = { ...shore };
  const hatAt = side ? sideways(at, -side, 2 * HALF_BODY) : spotNear(s, at, 0.6, 0.3);
  return { at, hat: hat && hatAt && dry(hatAt) ? hatAt : null };
}
