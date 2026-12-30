// Caves: scenes of solid rock with rooms carved open (scene.ts `createCave`). What stands in them follows from the
// carved ground: solid rock round the floor, with walls on the faces the camera looks at and rubble at their feet; the
// rock at the cave's front is not drawn, and rock in front of floor is cut down to a stub (front-rock.ts, `caveRock`),
// its black edges broken up by silhouettes of rock (`silhouettes`). The
// world draws all else as nothing (`World.void`),
// or the open sea where that lies beyond it (a sea cave, `SceneSettings.outside`), dark but where lamps, glowing
// decorations and the daylight coming in light it.
import { edgeKey, emptyBuilding, endHeights, STUB_PX, type Building, type Edge, type EdgePiece } from './building/building.ts';
import { highestFloor, rockWall } from './building/pieces/rock-wall.ts';
import { CAVE_STONE } from './textures.ts';
import type { Tint } from './daylight.ts';
import { decorById } from './decor.ts';
import { flicker } from './flame.ts';
import { particleSystem, tileHalo } from './particles.ts';
import { footOf, type Thing } from './island.ts';
import { LONE, rockView, STANDS, type RockView } from './front-rock.ts';
import { CAVE_FLOOR, settingsOf, type Scene } from './scene.ts';
import { BRICK, hiddenByGround, inside, isRock, LEVEL_PX, MINE, PAINTS, ROCK_LEVEL, standingHeight, TILE_H, TILE_W, type HeightMap } from './terrain.ts';
import { lockedPicture } from './prop.ts';
import { rasterOf, type TileLamp, type World } from './world.ts';

/** The level of a new cave's floor (scene.ts), and how tall its walls stand in levels unless its headroom says (`SceneSettings.headroom`). */
export { CAVE_FLOOR };
export const CAVE_WALL = 5;
/** How tall a cave's rock stands over its floor, in levels: its headroom. */
const wallOf = (scene: Scene) => settingsOf(scene).headroom || CAVE_WALL;
/** The daylight coming in at a way out: cool, and how far it reaches into the dark, in tiles. */
export const CAVE_DAY = '#c8d4e8';
const DAY_REACH = 2.6;
const CAVE_GROUND = PAINTS.indexOf('cave') + 1;
/** The rubble, in a cluster of up to three: how far out from the wall, how big, and which of the flora catalogue's, a heap against the rock and flat stones further out. */
const CLUSTER = [[0.22, 0.85, 'plant-rocks-9'], [0.5, 0.55, 'plant-rocks-10'], [0.8, 0.35, 'plant-rocks-10']] as const;

const isOpen = (map: HeightMap, i: number, j: number) => inside(map, i, j) && !isRock(map.levels[j * map.w + i]);

/**
 * The level a cell of rock is carved down to: the floor beside it, the level most of its open neighbours have (the
 * lower one on a tie), or `CAVE_FLOOR` with none.
 */
function floorBeside(map: HeightMap, c: number): number {
  const i = c % map.w, j = Math.floor(c / map.w);
  const count = new Map<number, number>();
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!isOpen(map, i + di, j + dj)) continue;
    const level = map.levels[(j + dj) * map.w + i + di];
    count.set(level, (count.get(level) ?? 0) + 1);
  }
  let best = CAVE_FLOOR, most = 0;
  for (const [level, n] of count) if (n > most || (n === most && level < best)) [best, most] = [level, n];
  return best;
}

/** Carves cells of rock open, down to the floor beside them, or fills cells back with rock. Says whether anything changed. */
export function carve(map: HeightMap & { paint: Uint8Array }, cells: number[], open: boolean): boolean {
  let changed = false;
  const levels = map.levels as Int8Array;
  for (const c of cells) {
    if (open === !isRock(levels[c])) continue;
    levels[c] = open ? floorBeside(map, c) : ROCK_LEVEL;
    map.paint[c] = CAVE_GROUND;
    // Open floor and filled rock both start with faces of what they are.
    if (map.side) map.side[c] = 0;
    changed = true;
  }
  return changed;
}

/** The black top of solid rock, in pixels over the plane rock is drawn on: just over the ceiling, headroom over the highest floor (rock-wall.ts). */
const rockTop = (world: World) => (highestFloor(world.map) - world.flatLevel + wallOf(world.scene)) * LEVEL_PX + 2;

/**
 * The rock along the floor, as the old isometric games drew dungeons, seen into from the front (front-rock.ts
 * `rockView`): standing rock that hides some floor behind it on screen is a low black block, and standing rock along
 * the floor shows it its faces (the walls), of stone, brick or mine as it is built; rock at the cave's front is not drawn at all. A lone cell of rock with floor
 * all round stands as a stalagmite. Gives the walls, with the rock cell each stands for, the cells that stand as
 * blocks, and the stalagmites.
 */
export function caveRock(map: HeightMap, view: RockView, wall = CAVE_WALL): { walls: Building; of: Map<EdgePiece, number>; blocks: number[]; pillars: number[] } {
  const { w, h } = map;
  const walls = emptyBuilding(wall);
  const of = new Map<EdgePiece, number>();
  const blocks: number[] = [];
  const pillars: number[] = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = j * w + i;
    if (view.kind[c] === LONE) pillars.push(c);
    if (view.kind[c] !== STANDS) continue;
    if (view.hides.has(c)) blocks.push(c);
    // Its walls are of what it is built of (front-rock.ts `material`).
    const kind = view.material[c] === BRICK ? 'brick' : view.material[c] === MINE ? 'mine' : 'rock';
    for (const edge of [isOpen(map, i + 1, j) && { axis: 'V' as const, i: i + 1, j }, isOpen(map, i, j + 1) && { axis: 'H' as const, i, j: j + 1 }]) {
      if (!edge) continue;
      const piece = { kind, edge };
      walls.edges.set(edgeKey(edge), piece);
      of.set(piece, c);
    }
  }
  return { walls, of, blocks, pillars };
}

/** The top of a stub of rock is black, but for its edges along the floor, which catch a little light. */
const STUB_RIM = '#3a4064';
/** How far in from a stub's edge its rim reaches, as a share of a cell. */
const RIM = 0.09;

/** A block of solid rock on a cell that would hide floor behind it: black, cut down to a stub a level high. */
function blockThing(world: World, c: number): Thing {
  const i = c % world.map.w, j = Math.floor(c / world.map.w);
  const hw = TILE_W / 2, hh = TILE_H / 2, height = 2 * hh + STUB_PX;
  // It ends at the lowest floor in front of it: buried deeper, it would show where a cliff's rounded corner is cut back.
  const front = [[i + 1, j], [i, j + 1]].filter(([a, b]) => isOpen(world.map, a, b)).map(([a, b]) => world.map.levels[b * world.map.w + a]);
  const buried = front.length ? Math.max(0, Math.min(...front) - world.flatLevel) * LEVEL_PX : 0;
  // Its edge shows along the lowest floor only: beside a higher one the stub ends under that floor's edge.
  const low = (a: number, b: number) => isOpen(world.map, a, b) && (world.map.levels[b * world.map.w + a] - world.flatLevel) * LEVEL_PX <= STUB_PX;
  const rims = [low(i - 1, j), low(i + 1, j), low(i, j - 1), low(i, j + 1)];
  const picture = {
    get: (x: number, y: number) => {
      const yc = y + 0.5, a = x + 0.5 - hw, dx = Math.abs(a) / 2, b = yc - hh;
      if (yc < dx || yc > height - dx - buried) return null;
      if (Math.abs(b) > hh - dx) return '#000000';
      const u = (a / hw + b / hh + 1) / 2, v = (b / hh - a / hw + 1) / 2;
      return (rims[0] && u < RIM) || (rims[1] && u > 1 - RIM) || (rims[2] && v < RIM) || (rims[3] && v > 1 - RIM) ? STUB_RIM : '#000000';
    },
  };
  // Sorted just behind the walls on its front edges, which reach a little into it.
  return {
    spot: { i: i + 0.5, j: j + 0.5, level: world.flatLevel }, picture, w: TILE_W, h: height, foot: { x: hw, y: hh + STUB_PX }, shadow: [],
    box: { x0: i, x1: i + 0.8, y0: j, y1: j + 0.8, key: i + j + 1 },
  };
}

/** No silhouette stands within this many cells of a way out: the light falls in there. */
const CLEAR_OF_EXIT = 2;
/**
 * Black shapes of rock that break up the straight lines a cave is cut out along: low jagged rock with a stalagmite here
 * and there along the floor's front edges, stalactites hanging from the ceiling before the back walls, and ragged rock
 * where a wall ends at the front. All by where they are on the map, so they stay put. In view coordinates.
 */
function silhouettes(world: World, view: RockView, of: Map<EdgePiece, number>): Thing[] {
  const { map } = world, out: Thing[] = [], sd = map.seed ?? { i: 0, j: 0 };
  const exits = (world.scene.cave?.exits ?? []).map((e) => world.toView(e));
  const ceiling = (highestFloor(map) + wallOf(world.scene)) * LEVEL_PX;
  /** A black shape, `foot` its spot on it; `box` where it stands on the plan. */
  const shape = (w: number, h: number, foot: { x: number; y: number }, spot: Thing['spot'], box: Thing['box'], solid: (x: number, y: number) => boolean) => {
    const mask = Uint8Array.from({ length: w * h }, (_, n) => (solid(n % w, Math.floor(n / w)) ? 1 : 0));
    out.push({ spot, w, h, foot, box, shadow: [], picture: { get: (x, y) => (mask[y * w + x] ? '#000000' : null) } });
  };
  /** Half the width of a spike of `high` pixels, `wide` at its foot, `up` it. */
  const spike = (high: number, wide: number, up: number) => (up < 0 || up >= high ? -1 : wide * (1 - up / high) ** 1.4);
  const at = (e: Edge, s: number, level: number) => (e.axis === 'H' ? { i: e.i + s, j: e.j, level } : { i: e.i, j: e.j + s, level });

  for (let j = 0; j < map.h; j++) for (let i = 0; i < map.w; i++) {
    if (!isOpen(map, i, j) || exits.some((e) => Math.hypot(e.i - i - 0.5, e.j - j - 0.5) < CLEAR_OF_EXIT)) continue;
    for (const e of [{ axis: 'V' as const, i: i + 1, j }, { axis: 'H' as const, i, j: j + 1 }]) {
      const [ri, rj] = e.axis === 'V' ? [i + 1, j] : [i, j + 1];
      if (isOpen(map, ri, rj) || (inside(map, ri, rj) && view.kind[rj * map.w + ri] === LONE)) continue;
      const [h0, h1] = endHeights(map, e), side = e.axis === 'V' ? 1 : 0, r = (k: number) => h01(e.i - sd.i, e.j - sd.j, 40 + side * 20 + k);
      const spikes = r(0) < 0.4 ? [{ x: 3 + 10 * r(1), high: 8 + 13 * r(2), wide: 2.5 + 2 * r(3) }, { x: 3 + 10 * r(4), high: 4 + 6 * r(5), wide: 2 + 2 * r(6) }] : [];
      // It goes down to the foot of the rock, so by a raised floor it is the rock's face, not a loose ribbon, but over no other floor.
      const deep = Math.max(2, (Math.max(h0, h1) - world.flatLevel) * LEVEL_PX + 3);
      const g = world.ground, edge = footOf(g, at(e, 0, h0));
      const covers = (x: number, y: number) => { const c = g.cell[y * g.w + x]; return c === j * map.w + i || !(c >= 0) || isRock(map.levels[c]); };
      const PAD = 5, TALL = 24, w = TILE_W / 2 + 2 * PAD, dir = e.axis === 'H' ? 1 : -1;
      // Along the edge by screen column, 0 to 16 from its first end; the edge drops half a pixel a column, and as its floor does.
      shape(w, TALL + 12 + Math.ceil(deep), { x: dir > 0 ? PAD : w - 1 - PAD, y: TALL }, at(e, 0, h0), e.axis === 'V' ? { x0: e.i, x1: e.i + 0.2, y0: e.j, y1: e.j + 1, key: i + j + 1.6 } : { x0: e.i, x1: e.i + 1, y0: e.j, y1: e.j + 0.2, key: i + j + 1.6 }, (x, y) => {
        const n = dir > 0 ? x - PAD : w - 1 - PAD - x, up = TALL + n / 2 - ((h1 - h0) * n * LEVEL_PX) / 16 - y;
        const line = (e.axis === 'H' ? e.i - sd.i : e.j - sd.j) * 16 + n;
        const top = 1 + 4 * h01(line >> 1, e.axis === 'H' ? e.j - sd.j : e.i - sd.i, 90 + side) * h01(line >> 3, 5, 91 + side);
        const jagged = n >= 0 && n < 16 && up >= -2 && up < top;
        // A few pixels wider than the edge, over the rounded corners of the cliff.
        const face = n >= -3 && n < 19 && up < 0 && up >= -deep && covers(edge.x + (dir > 0 ? n : -n), edge.y + y - TALL);
        return jagged || face || spikes.some((s) => Math.abs(n - s.x) < spike(s.high, s.wide, up));
      });
    }
  }

  for (const [piece, c] of of) {
    if (view.hides.has(c)) continue;
    const e = piece.edge, [h0, h1] = endHeights(map, e), side = e.axis === 'V' ? 1 : 0, r = (k: number) => h01(e.i - sd.i, e.j - sd.j, 120 + side * 20 + k);
    const [fi, fj] = [e.i, e.j], key = fi + fj + 0.95;
    if (r(0) < 0.5 && view.material[c] !== BRICK) {
      // Its tip well over anyone's head.
      const s = 0.2 + 0.6 * r(1), level = h0 + (h1 - h0) * s, over = Math.round(ceiling - level * LEVEL_PX), long = Math.min(over - 22, 14 + 26 * r(2)), wide = 2.5 + 2.5 * r(3);
      const spot = at(e, s, level);
      if (long > 8) shape(13, Math.ceil(long), { x: 6, y: over }, spot, { x0: spot.i, x1: spot.i + 0.05, y0: spot.j, y1: spot.j + 0.05, key }, (x, y) => Math.abs(x - 6 - Math.sin(y / 5 + 9 * r(4)) * 0.7) < spike(long, wide, y));
    }
    const ends = e.axis === 'V' ? !isOpen(map, fi, fj + 1) : !isOpen(map, fi + 1, fj);
    if (!ends) continue;
    const spot = at(e, 1, h1), over = Math.round(ceiling - h1 * LEVEL_PX), dir = e.axis === 'V' ? 1 : -1, W = 12;
    shape(W, over + 2, { x: dir > 0 ? 1 : W - 2, y: over }, spot, { x0: spot.i, x1: spot.i + 0.05, y0: spot.j - 0.05, y1: spot.j, key }, (x, y) => {
      const n = dir > 0 ? x - 1 : W - 2 - x, up = over - y;
      const bulge = (step: number, k: number) => { const q = up / step, a = Math.floor(q), f = q - a; return h01(a, e.i - sd.i + 31 * (e.j - sd.j), k) * (1 - f) + h01(a + 1, e.i - sd.i + 31 * (e.j - sd.j), k) * f; };
      return n < 0.5 + 6 * bulge(11, 150) * bulge(5, 151) + Math.max(0, 5 - up) * 0.6 + Math.max(0, up - over + 14) * 0.3;
    });
  }
  return out;
}

/** A rock's picture: as painted (at its own size), or grown by rule. */
const rockPicture = (p: Parameters<typeof rasterOf>[0] & { turn: number }) => lockedPicture(p.plant, p.turn) ?? rasterOf(p, 0);

/** The stalagmite a lone cell of rock stands as, from the flora catalogue: the single one, not the pair. */
const PILLAR = 'plant-rocks-6';

/** A lone cell of rock as a stalagmite, a little bigger than the loose ones, each turned its own way. */
function pillarThing(world: World, c: number): Thing[] {
  const i = c % world.map.w, j = Math.floor(c / world.map.w);
  const sd = world.map.seed ?? { i: 0, j: 0 };
  const r = (k: number) => h01(i - sd.i, j - sd.j, k);
  const raster = rockPicture({ plant: PILLAR, seed: Math.floor(r(1) * 4), size: 1.2, turn: Math.floor(r(2) * 8) });
  return raster ? [{ spot: { i: i + 0.5, j: j + 0.5, level: world.flatLevel }, picture: raster, w: raster.w, h: raster.h, foot: raster.foot }] : [];
}

/** A hash of integers to 0..1, so the rubble of an edge stays put while other edges are carved. */
function h01(a: number, b: number, c: number): number {
  let x = Math.imul(a | 0, 0x165667b1) ^ Math.imul(b | 0, 0x9e3779b1) ^ Math.imul(c | 0, 0x85ebca77);
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39);
  return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
}

/** The rubble along the walls' feet, in view coordinates: on about `amount` of the wall edges, a cluster. */
// shortcut: seeded by view position, so it lies differently when the editor turns the view; seed by scene position if that bothers.
export function caveRubble(walls: Building, amount: number, seed = { i: 0, j: 0 }): { plant: string; i: number; j: number; seed: number; size: number; turn: number }[] {
  const out: ReturnType<typeof caveRubble> = [];
  for (const { edge, kind } of walls.edges.values()) {
    // Brick is laid: no rubble falls from it.
    if (kind === 'brick') continue;
    const ax = edge.axis === 'H' ? 0 : 1;
    const r = (k: number) => h01((edge.i - seed.i) * 2 + ax, edge.j - seed.j, k);
    if (r(0) >= amount) continue;
    const along = 0.15 + r(1) * 0.7;
    CLUSTER.forEach(([d, size, plant], n) => {
      if (n && r(2 + n) < 0.3) return;
      const off = along + (r(5 + n) - 0.5) * 0.3;
      out.push({
        plant, i: edge.axis === 'H' ? edge.i + off : edge.i + d, j: edge.axis === 'H' ? edge.j + d : edge.j + off,
        seed: Math.floor(r(8 + n) * 4), size, turn: Math.floor(r(11 + n) * 8),
      });
    });
  }
  return out;
}

interface CaveView {
  ground: unknown;
  view: RockView;
  /** Blocks of rock, stalagmites, rubble and silhouettes. */
  others: Thing[];
  /** `rockWallAt` per pixel of the ground image, worked out as asked: -2 not yet, -1 no wall. */
  walls?: Int32Array;
}
const derived = new WeakMap<World, CaveView>();

/**
 * Makes a world a cave: nothing beyond its rock, shadows deeper, and rock, walls and rubble that follow its ground.
 * Call again after the ground changed (or the view turned), so they follow; `caveThings` does when it has to.
 */
export function setUpCave(world: World): void {
  world.shadowDepth = 2.4;
  if (!world.pieceKinds.rock || !world.pieceKinds.mine) {
    world.pieceKinds = {
      ...world.pieceKinds, rock: rockWall({ swap: CAVE_STONE }), brick: rockWall({ swap: CAVE_STONE, material: 'brick' }), mine: rockWall({ swap: CAVE_STONE, material: 'mine' }),
    };
  }
  const view = rockView(world.map, world.flatLevel + rockTop(world) / LEVEL_PX);
  const { walls, of, blocks, pillars } = caveRock(world.map, view, wallOf(world.scene));
  // The walls of rock that hides floor are stubs, as it is.
  for (const [piece, c] of of) piece.fade = view.hides.has(c) ? 1 : 0;
  world.buildings = [walls];
  const rubble = caveRubble(walls, world.scene.cave?.rubble ?? 0, world.map.seed).flatMap((p) => {
    const raster = rockPicture(p);
    return raster ? [{ spot: { i: p.i, j: p.j, level: standingHeight(world.map, p.i, p.j) }, picture: raster, w: raster.w, h: raster.h, foot: raster.foot }] : [];
  });
  const others = [...blocks.map((c) => blockThing(world, c)), ...pillars.flatMap((c) => pillarThing(world, c)), ...rubble, ...silhouettes(world, view, of)];
  derived.set(world, { ground: world.ground, view, others });
}

/** The cave's own things: its rock, walls, the rubble at their feet and the silhouettes before them. Set up again first if the ground was redrawn. */
export function caveThings(world: World): Thing[] {
  if (derived.get(world)?.ground !== world.ground) setUpCave(world);
  return [...world.buildingThings(), ...derived.get(world)!.others];
}

/**
 * The cell of rock whose wall is drawn at a pixel of the ground image, as the editor shows the cave (rock that hides
 * floor down to its stub), or null where no wall is: the frontmost, as it is drawn over those behind it. The walls
 * stand on the front edges of standing rock, from the floor up; those along the back of the map reach up past its
 * ground, where only this finds them.
 */
export function rockWallAt(world: World, x: number, y: number): number | null {
  if (!derived.get(world) || derived.get(world)!.ground !== world.ground) setUpCave(world);
  const known = derived.get(world)!;
  const g = world.ground;
  x = Math.floor(x);
  y = Math.floor(y);
  const inImage = x >= 0 && y >= 0 && x < g.w && y < g.h;
  if (inImage) {
    known.walls ??= new Int32Array(g.w * g.h).fill(-2);
    const had = known.walls[y * g.w + x];
    if (had !== -2) return had < 0 ? null : had;
  }
  const c = wallAt(world, known.view, x + 0.5, y + 0.5);
  if (inImage) known.walls![y * g.w + x] = c ?? -1;
  return c;
}
function wallAt(world: World, view: RockView, x: number, y: number): number | null {
  const map = world.map;
  const q = world.planeAt(x, y, 0);
  const across = q.i - q.j, down0 = q.i + q.j;
  const high = rockTop(world);
  let best: number | null = null, depth = -Infinity;
  // How far over level 0, in pixels, the pixel lies on a wall whose foot runs where i + j is `down`.
  const over = (down: number) => ((down - down0) * TILE_H) / 2;
  for (let c = 0; c < map.w * map.h; c++) {
    if (view.kind[c] !== STANDS) continue;
    const i = c % map.w, j = Math.floor(c / map.w);
    const top = view.hides.has(c) ? STUB_PX : high;
    // Its wall along i + 1, then along j + 1, where floor lies there.
    const a = i + 1 - across, b = across + j + 1;
    const walls: [boolean, number, Edge, number][] = [
      [isOpen(map, i + 1, j) && a >= j && a < j + 1, i + 1 + a, { axis: 'V', i: i + 1, j }, a - j],
      [isOpen(map, i, j + 1) && b >= i && b < i + 1, b + j + 1, { axis: 'H', i, j: j + 1 }, b - i],
    ];
    for (const [on, d, edge, t] of walls) {
      if (!on) continue;
      // The wall stands on the floor in front of it, which may be higher than the cave's lowest.
      const [h0, h1] = endHeights(map, edge);
      const foot = (h0 + (h1 - h0) * t) * LEVEL_PX;
      const h = over(d) - foot;
      // Up to the ceiling (rock-wall.ts), or a stub over its own foot.
      if (h < 0 || (top === STUB_PX ? h > top : over(d) > world.flatLevel * LEVEL_PX + high) || d <= depth) continue;
      // Higher ground in front covers a wall, as it covers anything standing behind it.
      if (hiddenByGround(map, world.ground, Math.floor(x), Math.floor(y), i, j, world.flatLevel)) continue;
      best = c;
      depth = d;
    }
  }
  return best;
}

/** How much light comes in from outside, by how dark the night is there: moonlight is left of it. */
const daylightIn = (night: number) => 1 - 0.75 * night;
/** The rays through a gap in the roof: how high they show, in pixels, how far they lean to the sun's side by then, and how far apart they lie at the floor. */
const GAP_RAYS = { high: 112, lean: 38, apart: 11, count: 6 };
/** The rays in at a cave's mouth: how far in they reach, in cells, how high over the floor the highest comes in, in pixels, and how many. */
const MOUTH_RAYS = { reach: 3.6, high: 104, count: 6 };
/** Which way a mouth's light falls, as a step on the map: into the longer of the two runs of floor behind it. */
function inward(map: HeightMap, i: number, j: number): [number, number] {
  const run = (di: number, dj: number) => { let n = 0; while (isOpen(map, Math.floor(i) + di * (n + 1), Math.floor(j) + dj * (n + 1))) n++; return n; };
  return run(-1, 0) > run(0, -1) ? [-1, 0] : [0, -1];
}
/** Lays light of a colour over a pixel of a lit picture, at strength `k`. */
const glint = (image: { data: Uint8ClampedArray; width: number; height: number }, x: number, y: number, tint: readonly number[], k: number) => {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
  const o = (y * image.width + x) * 4;
  for (let c = 0; c < 3; c++) image.data[o + c] += (tint[c] - image.data[o + c]) * k;
};
/** Water dripping from the roof: how high up a drop shows, in pixels, how long it falls and its splash lasts, and the time between two drops, at least and at most, in ms. */
const DRIP = { high: 100, fall: 520, splash: 1100, pause: [2600, 7000], tint: [190, 222, 240] } as const;
/** A dripping spot's own chance numbers, and how far it is into its drop, in ms. */
function dropOf(d: { i: number; j: number }, ms: number): { r: (k: number) => number; t: number } {
  const r = (k: number) => h01(Math.round(d.i * 10), Math.round(d.j * 10), k), every = DRIP.pause[0] + (DRIP.pause[1] - DRIP.pause[0]) * r(1);
  return { r, t: (ms + every * r(2)) % every };
}
/** Whether a drop came down within `near` metres of `at` in the `dt` seconds up to `ms`. */
export const dripsOn = (world: World, at: { i: number; j: number }, ms: number, dt: number, near = 0.5): boolean =>
  world.scene.decor.some((d) => decorById(d.decor)?.drip && Math.hypot(d.i - at.i, d.j - at.j) < near && ((t) => t >= DRIP.fall && t < DRIP.fall + dt * 1000)(dropOf(d, ms).t));
/**
 * The water dripping from a cave's roof onto the decorations that say so (`DecorKind.drip`), over the lit picture of the
 * part of the ground image at `rect`: now and then a drop, each spot in its own time, that rings on water and spatters on stone.
 */
export function drawDrips(image: { data: Uint8ClampedArray; width: number; height: number }, rect: { x: number; y: number }, world: World, ms: number, fade = 0): void {
  for (const d of world.viewDecor()) {
    if (!decorById(d.decor)?.drip) continue;
    const { r, t } = dropOf(d, ms);
    if (t > DRIP.fall + DRIP.splash) continue;
    const ground = standingHeight(world.map, d.vi, d.vj), wet = world.water > ground;
    const foot = footOf(world.ground, { i: d.vi, j: d.vj, level: Math.max(ground, world.water) }), x0 = foot.x - Math.round(rect.x), y0 = foot.y - Math.round(rect.y);
    const put = (x: number, y: number, k: number) => glint(image, x0 + Math.round(x), y0 + Math.round(y), DRIP.tint, k * (1 - fade));
    if (t < DRIP.fall) {
      const u = t / DRIP.fall, y = -DRIP.high * (1 - u * u);
      for (let n = 0; n < 2 + 4 * u; n++) put(0, y - n, (n ? 0.4 : 0.8) * Math.min(1, u * 4));
      continue;
    }
    const s = (t - DRIP.fall) / DRIP.splash;
    /** A ring on the ground, a circle seen from above at an angle. */
    const ring = (size: number, k: number) => {
      const steps = Math.ceil(size * 7), seen = new Set<string>();
      for (let n = 0; n < steps; n++) {
        const a = (n / steps) * 2 * Math.PI, x = Math.round(Math.cos(a) * size), y = Math.round((Math.sin(a) * size) / 2);
        if (!seen.has(`${x},${y}`)) put(x, y, k);
        seen.add(`${x},${y}`);
      }
    };
    if (wet) {
      ring(1 + 14 * s, 0.9 * (1 - s));
      if (s > 0.25) ring(1 + 14 * (s - 0.25), 0.7 * (1 - s));
    } else if (s < 0.4) ring(1 + 6 * s, 0.35 * (1 - s / 0.4));
    // Spatter, thrown up and out.
    for (let n = 0; n < 5 && s < 0.35; n++) {
      const u = s / 0.35, out = (r(10 + n) * 2 - 1) * 7;
      put(out * u, -(4 + 7 * r(20 + n)) * 4 * u * (1 - u), 0.7 * (1 - u * u));
    }
  }
}
/**
 * The daylight seen in the air, over the lit picture of the part of the ground image at `rect`: slanting rays through the
 * gaps in a cave's roof (`DecorKind.beam`) with dust adrift in them, and in at its mouths (`cave.exits`), each ray
 * brightening and dimming in its own time.
 */
export function drawBeams(image: { data: Uint8ClampedArray; width: number; height: number }, rect: { x: number; y: number }, world: World, ms: number, night = 0, fade = 0): void {
  const strength = daylightIn(night) * (1 - fade);
  // Warm by day, the moon's blue by night.
  const tint = night > 0.5 ? [150, 180, 235] : [255, 236, 190];
  const add = (x: number, y: number, k: number) => glint(image, x, y, tint, k);
  /** A ray from `a`, where it comes in, to `b` on the floor, `wa` and `wb` pixels wide there; soft in along it and out at its foot, in two steps across. */
  const ray = (a: { x: number; y: number }, b: { x: number; y: number }, wa: number, wb: number, k: number) => {
    const dx = b.x - a.x, dy = b.y - a.y, long = Math.hypot(dx, dy), pad = Math.max(wa, wb);
    for (let y = Math.max(0, Math.floor(Math.min(a.y, b.y) - pad)); y <= Math.min(image.height - 1, Math.max(a.y, b.y) + pad); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(a.x, b.x) - pad)); x <= Math.min(image.width - 1, Math.max(a.x, b.x) + pad); x++) {
        const t = ((x - a.x) * dx + (y - a.y) * dy) / (long * long);
        if (t <= 0 || t >= 1) continue;
        const off = Math.abs((x - a.x) * dy - (y - a.y) * dx) / long / ((wa + (wb - wa) * t) / 2);
        if (off < 1) add(x, y, k * (off < 0.55 ? 1 : 0.5) * Math.min(1, t * 2.5, (1 - t) * 4));
      }
    }
  };
  const shine = (n: number, seed: number) => 0.55 + 0.45 * Math.sin(ms / (1900 + 700 * h01(n, seed, 1)) + 6.3 * h01(n, seed, 2));
  const on = (i: number, j: number) => { const s = world.screenOf(i, j); return { x: Math.round(s.x - rect.x), y: Math.round(s.y - rect.y) }; };
  for (const d of world.viewDecor()) {
    if (!decorById(d.decor)?.beam) continue;
    const at = on(d.vi, d.vj), { high, lean, apart, count } = GAP_RAYS;
    for (let n = 0; n < count; n++) {
      const across = (n - (count - 1) / 2) * apart + (h01(n, 3, 7) - 0.5) * 6, wide = 7 + 12 * h01(n, 4, 7);
      // The foot of each is on the round pool of light on the floor.
      ray({ x: at.x - lean + across * 0.45, y: at.y - high }, { x: at.x + across, y: at.y + 10 - Math.abs(across) * 0.25 }, wide * 0.5, wide, 0.24 * strength * shine(n, 5));
    }
    for (let n = 0; n < 14; n++) {
      const t = (ms / 9000 + h01(n, 1, 7)) % 1, up = 1 - t, across = (h01(n, 2, 7) * 2 - 1) * 26 + 3 * Math.sin(ms / 1300 + n);
      add(Math.round(at.x - lean * up + across * (1 - up * 0.5)), Math.round(at.y - high * up * 0.85), 0.55 * strength * Math.sin(Math.PI * t));
    }
  }
  for (const e of world.scene.cave?.exits ?? []) {
    const v = world.toView(e), [di, dj] = inward(world.map, v.i, v.j), { reach, high, count } = MOUTH_RAYS;
    // Measured from the mouth's own floor: past it is rock, whose height is not the light's.
    const mouth = on(v.i, v.j), off = (i: number, j: number) => ({ x: mouth.x + (i - j) * (TILE_W / 2), y: mouth.y + (i + j) * (TILE_H / 2) });
    for (let n = 0; n < count; n++) {
      // The higher one comes in, the further in it falls; side by side across the mouth.
      const up = (n + 0.6) / count, side = (h01(n, 6, 7) - 0.5) * 1.6, far = reach * up;
      const from = off(dj * side - di * 0.6, di * side - dj * 0.6), to = off(dj * side + di * far, di * side + dj * far);
      ray({ x: from.x, y: from.y - high * up }, to, 5 + 3 * h01(n, 8, 7), 9 + 8 * h01(n, 9, 7), 0.22 * strength * shine(n, 11));
    }
  }
}

/** How dark the cave is away from any light, as a tint for daylight.ts `lightByTile`. */
export function caveTint(scene: Scene): Tint {
  const tint = scene.cave?.tint ?? '#080e50';
  const [r, g, b] = [1, 3, 5].map((n) => parseInt(tint.slice(n, n + 2), 16));
  return { r, g, b, amount: scene.cave?.dark ?? 0.9 };
}

export { flicker };

/**
 * Where daylight comes in at the map's edge, with the sea beyond it: a lamp on each open cell along the edge, at the
 * side it opens to, in view coordinates.
 */
function edgeLamps(world: World): TileLamp[] {
  const { w, h } = world.map;
  const out: TileLamp[] = [];
  const IN = 0.15;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if ((i > 0 && j > 0 && i < w - 1 && j < h - 1) || !isOpen(world.map, i, j)) continue;
    const li = i === 0 ? IN : i === w - 1 ? w - IN : i + 0.5;
    const lj = j === 0 ? IN : j === h - 1 ? h - IN : j + 0.5;
    out.push({ i: li, j: lj, r: DAY_REACH, color: CAVE_DAY, amount: 0.8 });
  }
  return out;
}

/**
 * The cave's own lights, in view coordinates: the daylight coming in (along the map's edge where the sea lies beyond
 * it, else at its ways out), its glowing decorations, and the halos of the particle systems decorations carry (the
 * wall torches'). `night`, 0 to 1, is how dark it is outside: only moonlight comes in then.
 */
export function caveLamps(world: World, ms: number, night = 0): TileLamp[] {
  const day = daylightIn(night);
  const exits = (settingsOf(world.scene).outside === 'sea' ? edgeLamps(world)
    : (world.scene.cave?.exits ?? []).map((e) => ({ ...world.toView(e), r: DAY_REACH, color: CAVE_DAY, amount: 0.8 })))
    .map((l) => ({ ...l, amount: (l.amount ?? 1) * day }));
  const glows = world.viewDecor().flatMap((d) => {
    const kind = decorById(d.decor), glow = kind?.glow;
    if (!glow) return [];
    if (kind.beam) return [{ i: d.vi, j: d.vj, r: glow.r, color: night > 0.5 ? CAVE_DAY : glow.color, amount: glow.amount * day }];
    const f = glow.flicker ? flicker(ms, d.vi * 3.1 + d.vj * 1.7) : 1;
    return [{ i: d.vi, j: d.vj, r: glow.r * f, color: glow.color, amount: Math.min(1, glow.amount * f) }];
  });
  const halos = world.viewDecor().flatMap((d) => {
    const fx = decorById(d.decor)?.fx;
    const lamp = fx && tileHalo(particleSystem(fx.system), { i: d.vi, j: d.vj }, ms, d.vi * 3.1 + d.vj * 1.7);
    return lamp ? [lamp] : [];
  });
  return [...exits, ...glows, ...halos];
}
