// Getting from one scene to another, and through doors: the cave, the scenes holes, ladders and doors lead to, the fade
// between them, and the doors' states.
import { setUpCave } from '@pixel/engine/world/cave.ts';
import { edgeKey } from '@pixel/engine/world/building/building.ts';
import type { PlacedItem } from '@pixel/engine/world/props.ts';
import { LEVEL_PX } from '@pixel/engine/world/terrain.ts';
import { climbDown, doorSpot, edgeCells, type SceneDoor } from '@pixel/engine/world/ways.ts';
import { World } from '@pixel/engine/world/world.ts';
import { CAVE, savedScene } from './island.ts';
import { doorKey, doorState, openDoor as openDoorRule } from './places.ts';
import type { Play, Spot } from './play.ts';
import { PIECE_KINDS } from './things.ts';

/** How long the fade into another scene takes, in ms. */
const WARP = { out: 350, in: 350 };

/** What travelling needs of the game besides what all its parts share. */
export interface TravelHooks {
  /** The island's scene, by the name the ways of other scenes use. */
  islandName: string;
  /** The rocky island's cave mouth, and the cave behind it. */
  rocky: { mouth: Spot } | null;
  cave: { world: World; entry: Spot; exit: Spot } | null;
  /** The survivor stands in another world now, at a spot of it. */
  enter: (to: World, at: Spot) => void;
  /** What a hidden door says and whether it is found, if the island's story sees to that (`Extra.doors`); else the hammer finds it. */
  finds: (door: SceneDoor) => { found: boolean; think: string } | null;
  /** Sends the survivor to a ground pixel. */
  walkTo: (p: { x: number; y: number }) => void;
}

export type Travel = ReturnType<typeof travelOf>;

export function travelOf(p: Play, o: TravelHooks) {
  const { actor, island, think, hold, showBag } = p;
  const { rocky, cave } = o;

  /** Into another world (the cave, or back out onto the island), standing at a spot of it. */
  function goInto(to: World, at: { i: number; j: number }): void {
    doorsOf(to);
    downHole = false;
    o.enter(to, at);
  }
  /** Out of the cave, a step in front of its mouth; from a scene a way led to, back where the survivor left the island. */
  function leaveCave(): void {
    if (rocky && (p.world === cave?.world || !outside)) goInto(island, { i: rocky.mouth.i, j: rocky.mouth.j + 0.8 });
    else goInto(island, outside ?? island.scene.spawn);
  }

  /** The scenes the survivor can be led to (by file name), made into worlds when first visited; the island is one of them. */
  const visited = new Map<string, World>([
    // By the island's own file name (see island.ts), so a way back to it comes back to this world.
    [o.islandName, island],
    // The rocky island's cave is the same world whether walked into at its mouth or climbed down into.
    ...(cave ? [[CAVE, cave.world] as [string, World]] : []),
  ]);
  /** Where the survivor last left the island by a way. */
  let outside: { i: number; j: number } | null = null;
  function worldOf(name: string): World | null {
    let w = visited.get(name);
    if (!w) {
      const s = savedScene(name);
      if (!s) return null;
      w = new World(s);
      if (s.cave) setUpCave(w);
      else w.pieceKinds = PIECE_KINDS;
      visited.set(name, w);
    }
    return w;
  }
  /** A portal being taken: when the fade began, and what happens at its darkest (once). */
  let warp: { start: number; go: () => void; gone: boolean } | null = null;
  /** How dark the fade into another scene is, null with none under way; the scene changes at its darkest. */
  function fade(ms: number): number | null {
    if (!warp) return null;
    const e = ms - warp.start;
    if (e >= WARP.out && !warp.gone) { warp.gone = true; warp.go(); }
    if (e < WARP.out + WARP.in) return e < WARP.out ? e / WARP.out : 1 - (e - WARP.out) / WARP.in;
    warp = null;
    return null;
  }
  /** Where a way of another scene is met: a hole or ladder object, or a door (in front of it), in that scene's coordinates. */
  function wayIn(to: World, id: string): { i: number; j: number } | null {
    const it = to.scene.items.find((o) => o.id === id);
    if (it) return it;
    const door = to.scene.doors?.find((d) => d.id === id);
    return door ? doorSpot(door) : null;
  }
  /** A climb down a hole before a way out through it, while it lasts: the way is taken once the survivor is down. */
  let climbing: (() => void) | null = null;
  /** Down a hole and out of sight, until the way through it has been taken. */
  let downHole = false;
  /** Once down the hole climbed into, the way out through it is taken. */
  function climbedDown(): void {
    if (!climbing || actor.onLadder) return;
    const go = climbing;
    climbing = null;
    downHole = true;
    go();
  }
  /**
   * Takes a hole, ladder or door to the way it leads to: fades out, into that scene beside the way there, fades in. Down
   * a hole the survivor climbs a little way down its ladder first.
   */
  function takeWay(it: PlacedItem | SceneDoor): void {
    const door = 'edge' in it ? it : null;
    const at = p.world.toView(door ? doorSpot(door) : (it as PlacedItem));
    if (!it.to || Math.hypot(at.i - actor.i, at.j - actor.j) > (door ? 1.4 : 1.6)) return;
    const to = worldOf(it.to.scene);
    const end = to && wayIn(to, it.to.id);
    if (!to || !end) return think('think.noWay');
    if (warp || climbing) return;
    p.stop();
    const go = () => {
      warp = { start: performance.now(), gone: false, go: () => {
        if (p.world === island) outside = { i: actor.i, j: actor.j };
        const beside = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([a, b]) => ({ i: end.i + a, j: end.j + b })).find((q) => to.canWalk(q, q));
        goInto(to, beside ?? end);
      } };
    };
    const down = door ? null : p.world.holeLadder(it as PlacedItem);
    if (!down) return go();
    actor.climb(climbDown(down), performance.now());
    climbing = go;
  }
  /** At a door tapped: through it if it opens, to where it leads if anywhere; a locked one wants a key, a hidden one finding. */
  function atDoor(door: SceneDoor): void {
    if (door.state === 'hidden') {
      // shortcut: how hidden doors are found is undecided; for now the hammer breaks through where the wall sounds hollow.
      const told = o.finds(door);
      if (told ? !told.found : p.hand !== 'hammer') return think(told?.think ?? 'think.hollow');
      actor.emote('use', performance.now());
      setDoor(door, 'closed');
      return think('think.doorFound');
    }
    if (!openDoor(door)) return think('think.locked');
    if (door.to) return takeWay(door);
    o.walkTo(p.world.screenOf(...centreOf(farSide(door))));
  }
  /** Walked onto the cave mouth, the survivor goes in; onto the daylight at the cave's open side, out. */
  function throughCave(): void {
    if (!rocky || !cave) return;
    if (p.world === island && Math.hypot(actor.i - rocky.mouth.i, actor.j - rocky.mouth.j) < 0.4) goInto(cave.world, cave.entry);
    else if (p.world === cave.world && Math.hypot(actor.i - cave.exit.i, actor.j - cave.exit.j) < 1) leaveCave();
  }

  /** The door whose picture is under a ground pixel: across its edge, from its floor up to its top. */
  function doorAt(at: { x: number; y: number }): SceneDoor | null {
    for (const v of p.world.viewDoors()) {
      const mid = v.edge.axis === 'H' ? { i: v.edge.i + 0.5, j: v.edge.j } : { i: v.edge.i, j: v.edge.j + 0.5 };
      const s = p.world.screenOf(mid.i, mid.j);
      // Its edge runs half a tile each way across, sloping half as far down as along.
      const dx = at.x - s.x, dy = at.y - (s.y + (v.edge.axis === 'H' ? dx / 2 : -dx / 2));
      if (Math.abs(dx) <= 8 && dy <= 2 && dy >= -v.height * LEVEL_PX) return v.door;
    }
    return null;
  }
  /** A door's two cells in the view, the survivor's side first. */
  function sidesOf(door: SceneDoor): [[number, number], [number, number]] {
    const v = p.world.viewDoors().find((x) => x.door === door)!;
    const [a, b] = edgeCells(v.edge);
    const da = Math.hypot(a[0] + 0.5 - actor.i, a[1] + 0.5 - actor.j), db = Math.hypot(b[0] + 0.5 - actor.i, b[1] + 0.5 - actor.j);
    return da <= db ? [a, b] : [b, a];
  }
  const centreOf = (c: [number, number]): [number, number] => [c[0] + 0.5, c[1] + 0.5];
  const farSide = (door: SceneDoor) => sidesOf(door)[1];
  /** Where to stand at a door: in the cell on the survivor's side of it, a little short of its middle. */
  function nearSideOf(door: SceneDoor): { i: number; j: number } {
    const [near, far] = sidesOf(door);
    return { i: near[0] + 0.5 + (far[0] - near[0]) * 0.2, j: near[1] + 0.5 + (far[1] - near[1]) * 0.2 };
  }

  /** The scene a world shows, by the name the ways use. */
  const nameOf = (w: World) => [...visited].find(([, v]) => v === w)?.[0] ?? 'tutorial';
  /** Each door's state as its scene has it, before the game changed any. */
  const doorsAsMade = new WeakMap<SceneDoor, SceneDoor['state']>();
  /** Each world's decorations as its scene has them, before a torch was taken off a wall. */
  const decorAsMade = new WeakMap<World, World['scene']['decor']>();
  /** A door's key in the save (`scene|edge`). */
  const doorKeyOf = (w: World, d: SceneDoor) => doorKey(nameOf(w), edgeKey(d.edge));
  /** Puts a world's doors in the states the game left them in, the rest as their scene has them. */
  function doorsOf(w: World): void {
    if (!decorAsMade.has(w)) decorAsMade.set(w, w.scene.decor);
    for (const d of w.scene.doors ?? []) {
      if (!doorsAsMade.has(d)) doorsAsMade.set(d, d.state);
      d.state = doorState(p.game, doorKeyOf(w, d), doorsAsMade.get(d)!);
    }
  }
  /** Every world there is so far as a new game finds it: its torches on the walls, its chests shut, its doors as the game has them. */
  function renew(): void {
    // A climb the last survivor had begun is not the new one's.
    climbing = null;
    for (const w of visited.values()) {
      doorsOf(w);
      w.scene.decor = decorAsMade.get(w)!;
      for (const it of w.scene.items) delete it.open;
    }
  }
  renew();
  /** Sets a door of the world the survivor is in, and keeps it so. */
  function setDoor(door: SceneDoor, state: SceneDoor['state']): void {
    door.state = state;
    p.game.doors[doorKeyOf(p.world, door)] = state;
  }
  /**
   * A door the survivor comes up to on the way: a closed one swings open, a locked one opens with a key from the bag
   * (which stays in the lock). Says whether it is open now.
   */
  function openDoor(door: SceneDoor): boolean {
    const { state, unlocked } = openDoorRule(p.game, doorKeyOf(p.world, door), door.state);
    door.state = state;
    if (unlocked) {
      if (p.hand === 'key' && !p.game.bag.includes('key')) hold(null);
      showBag();
      think('think.unlocked');
    }
    return state === 'open';
  }

  /** Into a scene by its file name, at a spot of it or the nearest that can be stood on (it may have been edited since): a game gone back to. */
  function arrive(name: string, at: Spot, left: Spot | null): void {
    const to = worldOf(name);
    outside = left;
    const from = to ? at : left ?? island.scene.spawn;
    const w = to ?? island;
    let best: Spot | null = w.canWalk(from, from) ? from : null;
    if (!best) for (let j = 0, near = Infinity; j < w.map.h; j++) for (let i = 0; i < w.map.w; i++) {
      const q = { i: i + 0.5, j: j + 0.5 }, d = Math.hypot(q.i - from.i, q.j - from.j);
      if (d < near && w.canWalk(q, q)) { near = d; best = q; }
    }
    goInto(w, best ?? w.scene.spawn);
  }

  return {
    arrive, outside: () => outside,
    atDoor, nameOf, climbedDown, doorAt, fade, goInto, leaveCave, nearSideOf, openDoor, renew, takeWay, throughCave,
    /** The middle of the cell on the far side of a door. */
    behind: (door: SceneDoor): Spot => { const [i, j] = centreOf(farSide(door)); return { i, j }; },
    /** Whether the survivor is on the way into another scene: the fade, or the climb down a hole before it. */
    warping: () => !!warp || !!climbing,
    /** Down a hole and out of sight. */
    hidden: () => downHole,
  };
}
