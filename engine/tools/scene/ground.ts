// Working the ground: the brush's cells, pulling them up and down, their edges, and painting their tops and faces.
import { BRICK, BY_HEIGHT, inside, isRock, LEVEL_PX, MAX_LEVEL, MIN_LEVEL, MINE, PAINTS, setLevel } from '../../engine/world/terrain.ts';
import { CAVE_OPEN, type PlacedPlant, type Scene } from '../../engine/world/scene.ts';
import { World } from '../../engine/world/world.ts';
import { CUT, HOLE, rampDir, SMOOTH } from '../../engine/world/ground.ts';
import { carve } from '../../engine/world/cave.ts';
import { roundBrush } from '../../shared/brush.ts';
import { aimNow } from './aim.ts';
import { page, sceneChanged, sceneNow, toolNow, world } from './store.ts';
import { BRUSHED, prefs, type Target, type Work } from './prefs.ts';
import { zoom } from './view.ts';

/** The ground changed: it is drawn again on the next frame. */
let groundDirty = false;
export const dirtyGround = () => { groundDirty = true; };
export function redrawGround(): void {
  if (!groundDirty) return;
  // shortcut: redraws the whole ground per changed tile; fine up to 64 by 64, draw only the changed rows if it ever lags.
  world.redraw();
  groundDirty = false;
}

export function brushCells(at: { i: number; j: number }, tool: Work = toolNow(), w = world): number[] {
  const size = BRUSHED.includes(tool) ? prefs.brush : 1;
  return roundBrush(size).filter(([di, dj]) => inside(w.map, at.i + di, at.j + dj)).map(([di, dj]) => (at.j + dj) * w.map.w + at.i + di).filter((c) => !w.outsideCut(c));
}

/**
 * What a stroke of a ground tool carries from tile to tile: the tiles it has worked (`touched`), the height it levels
 * to, what it planted, whether Alt was held, whether it takes ramps (or holes) away, whether it carves rock open or
 * fills it, the tool as the modifier keys made it, and the ramp or hole the Ways tool lays.
 */
export interface StrokeState { touched: Set<number>; level?: number; placed?: Set<PlacedPlant>; alt?: true; unramp?: boolean; open?: boolean; tool?: Work; shape?: 'ramp' | 'hole'; target?: Target }

/** Whether the Edges mode can set a cell's shape: not rock, a hole or a ramp, which keep theirs. */
export const edgeable = (map: World['map'], c: number) => !isRock(map.levels[c]) && map.shape[c] !== HOLE && rampDir(map.shape[c]) < 0;
/** Makes cells smooth or cut, as the Edges mode says. Says whether any changed. */
export function setEdges(map: World['map'], cells: number[]): boolean {
  const shape = prefs.edges === 'soft' ? SMOOTH : CUT;
  let changed = false;
  for (const c of cells) if (edgeable(map, c) && map.shape[c] !== shape) { map.shape[c] = shape; changed = true; }
  return changed;
}

/**
 * The Ground tool's press and pull: the brush stays on the cells pressed, and the pointer drawn up or down raises or
 * lowers them a level for each level's height on screen, the ground following the pointer. Cells come up to the height
 * the pressed one is pulled to and no higher, or go down to it and no lower, so a pull makes a plateau or a pit. In a
 * cave, a pull down on rock carves it open to the floor beside it (and deeper as it goes on). Only how far the pointer
 * is above or below where it was pressed counts, until it is let go. Each step is worked from the ground as it was at
 * the press, so it previews live.
 */
export interface Pull { y: number; tile: { i: number; j: number }; cells: number[]; from: number | null; was: { levels: Int8Array; shape: Uint8Array; paint: Uint8Array; side: Uint8Array }; d: number }
/** Screen pixels the pointer moves for a level: a level's height on screen, but not so little that it jumps. */
const pullStep = () => Math.max(LEVEL_PX * zoom, 12);
export function startPull(e: { clientY: number }, tile: { i: number; j: number }): Pull {
  const map = world.map;
  const level = map.levels[tile.j * map.w + tile.i];
  const was = { levels: Int8Array.from(map.levels), shape: Uint8Array.from(map.shape), paint: Uint8Array.from(map.paint), side: Uint8Array.from(map.side) };
  return { y: e.clientY, tile, cells: brushCells(tile, 'ground'), from: isRock(level) ? null : level, was, d: NaN };
}
export function pullTo(pull: Pull, clientY: number): void {
  const dy = (pull.y - clientY) / pullStep();
  // A little past half a level before the first step, so a press that wobbles changes nothing.
  let d = Math.sign(dy) * Math.floor(Math.abs(dy) + 0.4);
  const low = MIN_LEVEL - (pull.from ?? MIN_LEVEL);
  // Not over a cutaway, where it would be cut away unseen, nor under its floor, out of reach.
  if (pull.from !== null) d = Math.max(Math.max(low, (world.cutBelow ?? -Infinity) - pull.from), Math.min(Math.min(MAX_LEVEL, world.cutaway ?? Infinity) - pull.from, d));
  if (d === pull.d) return;
  pull.d = d;
  const map = world.map;
  map.levels.set(pull.was.levels);
  map.shape.set(pull.was.shape);
  map.paint.set(pull.was.paint);
  map.side.set(pull.was.side);
  if (pull.from === null) {
    // Rock: pulled down, carved open to the floor beside it, then deeper.
    if (d < 0) {
      const rock = pull.cells.filter((c) => isRock(map.levels[c]));
      carve(map, rock, true);
      for (const c of rock) setLevel(map, c % map.w, Math.floor(c / map.w), map.levels[c] + d + 1);
    }
  } else {
    const to = pull.from + d;
    for (const c of pull.cells) {
      const level = map.levels[c];
      if (isRock(level) || (d > 0 ? level >= to : level <= to)) continue;
      setLevel(map, c % map.w, Math.floor(c / map.w), to);
    }
  }
  dirtyGround();
  sceneChanged();
}

/** The stone of a cave's rock walls and unpainted floor, as the edited map holds it (scene.ts `mapOf`); stone in daylight. */
const STONE = PAINTS.indexOf('rock') + 1;
/** What a cave's rock is built of with a material painted on it: brick, mine or stone; null for what rock cannot be (sand, say). */
const rockOf = (n: number) => (n === BRICK || n === MINE ? n : n === CAVE_OPEN || n === STONE ? CAVE_OPEN : null);
/** Whether the Material tool, with its target, can paint a cell at all, so the brush shows red where none can. */
export function paintable(map: World['map'], c: number, target = aimNow()): boolean {
  if (!isRock(map.levels[c])) return true;
  return target === 'both' || (target === 'walls' && rockOf(prefs.paint) !== null);
}
/**
 * Paints a cell with the Material tool's material, as its target says: Floor its top, keeping its faces as they were;
 * Walls the faces of its steps, or on a cave's rock what its walls are built of; Both all of it. Says whether it changed.
 */
export function paintCell(map: World['map'], c: number, target: Target, n = prefs.paint): boolean {
  const before = map.paint[c], sideBefore = map.side[c];
  if (isRock(map.levels[c])) {
    if (target === 'floor') return false;
    // Rock painted with what no wall is built of, with Both, is stone again.
    const built = rockOf(n) ?? (target === 'both' ? CAVE_OPEN : null);
    if (built === null) return false;
    map.paint[c] = built;
  } else if (target === 'both') {
    map.paint[c] = n;
    map.side[c] = 0;
  } else if (target === 'floor') {
    // Faces that went with the top keep what they were.
    if (map.side[c] === 0 && before !== n) map.side[c] = before || BY_HEIGHT;
    map.paint[c] = n;
  } else map.side[c] = n || BY_HEIGHT;
  // Faces of the top's own material, or by height under unpainted ground, go with the top again.
  if (map.side[c] === map.paint[c] || (map.side[c] === BY_HEIGHT && map.paint[c] === 0)) map.side[c] = 0;
  return map.paint[c] !== before || map.side[c] !== sideBefore;
}
/** The material of a cell's faces as the Material tool names it: its own, or its top's. */
const sideOf = (map: World['map'], c: number) => (map.side[c] === BY_HEIGHT ? 0 : map.side[c] || map.paint[c]);

/** What a Ctrl-click picks up from a tile for the tool: the height to level to, or the material. */
export function pickFrom(at: { i: number; j: number }): void {
  const map = world.map;
  const c = at.j * map.w + at.i;
  const tool = toolNow();
  if ((tool === 'ground' || tool === 'level') && !isRock(map.levels[c])) page.set({ levelTo: map.levels[c] });
  if (tool === 'paint') {
    const grounds = paintsFor(sceneNow());
    // Ground by height in a cave is the cave's own stone.
    const had = aimNow() === 'walls' && !isRock(map.levels[c]) ? sideOf(map, c) : map.paint[c];
    const n = had === 0 && sceneNow().cave ? CAVE_OPEN : had;
    if (grounds.includes(n)) page.set({ paint: n });
  }
}

/** The materials the Material tool offers in a scene. Ground follows the height by default; in a cave, where the height is flat, the default is the cave's own stone. */
export const paintsFor = (s: Scene) => (s.cave ? [CAVE_OPEN, 1, 2, 3, 5, 6, 7] : [0, 1, 2, 3, 5, 6, 7]);
