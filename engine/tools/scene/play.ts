// Play: walking round the scene with a saved character, picking things up and putting them down.
import { defaultState, loadRoster, lookOf, type Saved } from '../../engine/character/character.ts';
import { inside, isLand } from '../../engine/world/terrain.ts';
import { Actor, type Carried, type Emote } from '../../engine/world/actor.ts';
import { CARRIED, itemPicture, type PlacedItem } from '../../engine/world/props.ts';
import { Herd } from '../../engine/world/herd.ts';
import { findPath, type Waypoint } from '../../engine/world/path.ts';
import type { Climb } from '../../engine/world/ways.ts';
import type { Thing } from '../../engine/world/world.ts';
import { FACING_RING, turnFacing } from '../../engine/core/puppet.ts';
import { centerOn, covers, groundPixel, say, tileUnder, viewRect } from './view.ts';
import { roam, roaming, standAtHome } from './people.ts';
import { lendDoors, page, returnDoors, world } from './store.ts';
import { prefs } from './prefs.ts';
import { t } from './i18n.ts';

export let roster: Saved[] = [];
export let actor: Actor | null = null;
export let herd: Herd | null = null;
/** Something that can be picked up in Play: a loose item by its place in `world.loose`, or an animal by its place in the scene. */
type Pickable = { item: PlacedItem } | { animal: number };
export let target: { i: number; j: number; run: boolean; pick?: Pickable; climb?: Climb } | null = null;
/** The way on after `target`, round what is in the way (path.ts). */
let route: Waypoint[] = [];
/** What the character holds, if anything. */
export let held: Pickable | null = null;
/** How near the character must come to pick something up, in metres. */
const REACH = 0.7;

export function characterLook() {
  const saved = roster.find((c) => c.id === prefs.character);
  return lookOf(saved?.state ?? defaultState());
}
export function startPlay(): void {
  readRoster();
  if (prefs.character && !roster.some((c) => c.id === prefs.character)) prefs.character = '';
  let at = world.toView(world.scene.spawn);
  if (!inside(world.map, Math.floor(at.i), Math.floor(at.j)) || !isLand(world.map, Math.floor(at.i), Math.floor(at.j))) {
    at = world.nearestLand(at.i, at.j);
  }
  actor = new Actor(characterLook(), at);
  herd = new Herd(world, performance.now());
  world.loose = structuredClone(world.scene.items);
  lendDoors();
  world.scene.people.forEach((p) => standAtHome(p));
  roaming.clear();
  target = null;
  held = null;
  // The camera stays where it is, unless the character would start out of sight.
  const p = world.screenOf(at.i, at.j);
  const view = viewRect();
  if (p.x < view.x || p.y < view.y || p.x > view.x + view.w || p.y > view.y + view.h) centerOn(at);
}
/** Where a pickable stands now, in view coordinates. */
function whereIs(p: Pickable): { i: number; j: number } {
  return world.toView('item' in p ? p.item : herd!.poses[p.animal]);
}

/** The thing to pick up under a ground-image pixel, the front-most, or null. Animals count only when they may be carried. */
function pickableAt(x: number, y: number, ms: number): Pickable | null {
  // Animals too big to carry still count, so one standing in front hides what is behind it.
  const found: [Pickable | null, Thing][] = [
    ...world.itemThings().map((thing, n): [Pickable | null, Thing] => [CARRIED.includes(world.loose![n].item) ? { item: world.loose![n] } : null, thing]),
    ...world.scene.animals.flatMap((a, k): [Pickable | null, Thing][] => (herd?.poses[k].carried ? [] : [[a.animal.pickable ? { animal: k } : null, world.animalSprite(a, k, ms, herd ?? undefined)]])),
  ];
  let best: Pickable | null = null;
  let front = -Infinity;
  for (const [p, thing] of found) {
    if (covers(thing, x, y) && thing.spot.i + thing.spot.j > front) {
      front = thing.spot.i + thing.spot.j;
      best = p;
    }
  }
  return best;
}

/** Takes up what is in reach into the character's arms. */
function pickUp(p: Pickable, ms: number): void {
  if (!actor || !herd || held) return;
  let carried: Carried;
  if ('item' in p) {
    world.loose = world.loose!.filter((it) => it !== p.item);
    // Eight views: the item turns with the character, an eighth of a turn per facing.
    carried = (facing) => ({ ...itemPicture(p.item.item, FACING_RING.indexOf(facing) / 2), below: 2 });
  } else {
    herd.pickUp(p.animal, ms);
    const placed = world.scene.animals[p.animal];
    // Held across the arms: a quarter turn from the way the character faces.
    carried = (facing, now) => ({ ...world.animalSprite(placed, p.animal, now, herd!, turnFacing(facing, 2)), below: 3 });
  }
  held = p;
  actor.carry(carried);
  page.showActions();
}

/** Sets down what is held, just in front of the character, on land a walker could reach. */
export function drop(): void {
  if (!actor || !herd || !held) return;
  const spot = actor.ahead(0.55);
  const dry = inside(world.map, Math.floor(spot.i), Math.floor(spot.j)) && isLand(world.map, Math.floor(spot.i), Math.floor(spot.j));
  if (!dry || !world.canWalk(actor, spot)) return say(t('drop.cannot'));
  const at = world.toData(spot);
  if ('item' in held) world.loose!.push({ item: held.item.item, ...at });
  else herd.setDown(held.animal, at, turnFacing(actor.facing, -world.rot * 2), performance.now());
  held = null;
  actor.carry(null);
  page.showActions();
}

export function walkTo(e: PointerEvent, start = false): void {
  if (start && actor && !held) {
    const p = groundPixel(e);
    const pick = pickableAt(p.x, p.y, performance.now());
    if (pick) {
      target = { ...whereIs(pick), run: false, pick };
      route = [];
      return;
    }
  }
  if (target?.pick) return;
  const tile = tileUnder(e);
  if (!tile || !actor) return;
  // Somewhere nobody can stand (the sea, a cave's rock) is no place to go; elsewhere the way goes round what blocks.
  const to = { i: tile.i + 0.5, j: tile.j + 0.5 };
  const way = findPath(world, actor, to);
  if (!way.length) return;
  const d = Math.hypot(to.i - actor.i, to.j - actor.j);
  target = { ...way[0], run: target?.run ?? d > 4 };
  route = way.slice(1);
}
/** A frame of Play: the character walks the way held on the keys (`di`, `dj`) or on to where they were sent, and everyone else lives. */
export function walkOn(dt: number, ms: number, di: number, dj: number, run: boolean): void {
  if (!actor) return;
  if (di || dj) target = null;
  else if (target) {
    // Something to pick up is followed as it moves, and taken once in reach.
    if (target.pick) Object.assign(target, whereIs(target.pick));
    di = target.i - actor.i;
    dj = target.j - actor.j;
    run = target.run;
    if (target.pick && Math.hypot(di, dj) < REACH) {
      actor.update(world, dt, di * 1e-4, dj * 1e-4, false, ms);
      pickUp(target.pick, ms);
      target = null;
      di = dj = 0;
    } else if (Math.hypot(di, dj) < 0.08) {
      // At a turn of the way, on to the next (up or down a ladder first, if it is one); at its end, stop.
      if (target.climb) actor.climb(target.climb, ms);
      const next = route.shift();
      target = next ? { ...next, run: target.run } : null;
      di = dj = 0;
    }
  }
  // A closed door on the way swings open as the character comes up to it.
  const door = target && !actor.onLadder ? world.doorAhead(actor, target) : null;
  if (door?.state === 'closed') door.state = 'open';
  const before = [actor.i, actor.j], climbed = actor.onLadder;
  actor.update(world, dt, di, dj, run, ms);
  // The animal being fetched waits to be picked up; the others shy away from the character.
  const fetching = target?.pick && 'animal' in target.pick ? target.pick.animal : undefined;
  herd?.update(world, dt, ms, world.toData(actor), fetching);
  roam(dt, ms);
  // A target that cannot be reached is given up rather than walked against forever (not while climbing, which ends straight up or down).
  if (target && before[0] === actor.i && before[1] === actor.j && !climbed && !actor.onLadder && !door) target = null;
}
/** Back to editing: nobody walks, and the scene is as it was before Play. */
export function stopPlay(): void {
  actor = herd = held = null;
  world.loose = null;
  returnDoors();
}
/** Where the character was going is given up. */
export function halt(): void {
  target = null;
}
/** The characters saved in the wardrobe, read again. */
export function readRoster(): void {
  roster = loadRoster();
}
export function emote(e: Emote): void {
  target = null;
  actor?.emote(e, performance.now());
}
