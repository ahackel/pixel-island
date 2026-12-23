// A tool pressed and drawn over the scene: what each tool does to a tile, and the Walls and Ways tools on the edges between them.
import { inside, isLand, isRock, levelAt, setLevel } from '../../engine/world/terrain.ts';
import { cleanWalls } from '../../engine/world/scene.ts';
import { doorFits, type DoorState, ladderOn } from '../../engine/world/ways.ts';
import { grows, smooth } from '../../engine/world/world.ts';
import { bestRamp, CUT, HOLE, RAMP, rampDir } from '../../engine/world/ground.ts';
import { carve } from '../../engine/world/cave.ts';
import { type Edge, edgeBetween, edgeEnds, edgeKey } from '../../engine/world/building/building.ts';
import { propKind } from '../../engine/world/prop.ts';
import { DECOR_DEPTH, decorFits, placeAnimal, placeDecor, placeItem, placePerson, placePlant, placeProp, setPointerPixel, toggleExit } from './place.ts';
import { brushCells, dirtyGround, edgeable, paintable, paintCell, type Pull, pullTo, setEdges, type StrokeState } from './ground.ts';
import { pointAt } from './aim.ts';
import { sceneChanged, toolNow, world } from './store.ts';
import { cellWay, prefs, toolHeld, type Work } from './prefs.ts';
import { groundPixel, say, tileUnder } from './view.ts';
import { type Key, t } from './i18n.ts';

/** Whether the tool would do nothing on a tile, so the brush shows red there. */
export function cannotEdit(at: { i: number; j: number }, w = world): boolean {
  const tool = toolHeld(w.scene);
  switch (tool) {
    case 'plant':
      return !grows(w.map, prefs.plant, at.i + 0.5, at.j + 0.5);
    case 'animal':
    case 'person':
      return !isLand(w.map, at.i, at.j);
    case 'decor':
      return !decorFits(at, w);
    case 'item':
      return !isLand(w.map, at.i, at.j);
    case 'prop': {
      const kind = propKind(prefs.prop);
      if (kind?.place === 'plant') return !grows(w.map, kind.id, at.i + 0.5, at.j + 0.5);
      if (kind?.place === 'decor') return levelAt(w.floor, at.i, at.j) < DECOR_DEPTH;
      return !isLand(w.map, at.i, at.j);
    }
    case 'smooth':
    case 'level':
      return brushCells(at, tool, w).every((c) => isRock(w.map.levels[c]));
    case 'edges':
      return brushCells(at, tool, w).every((c) => !edgeable(w.map, c));
    case 'exit':
      return !isLand(w.map, at.i, at.j);
    case 'paint':
      return brushCells(at, tool, w).every((c) => !paintable(w.map, c));
    case 'ways': {
      // Ramps and holes go on floor; a ramp where it can rise, or on a ramp, which it then takes away.
      const c = at.j * w.map.w + at.i;
      if (!cellWay(prefs.way)) return false;
      if (isRock(w.map.levels[c])) return true;
      return prefs.way === 'ramp' && rampDir(w.map.shape[c]) < 0 && bestRamp(w.map, at.i, at.j) < 0;
    }
    default:
      return false;
  }
}

/**
 * Applies the tool once to a tile. `stroke.touched` keeps a drag from raising, lowering or
 * painting a tile twice; smoothing works again on every tile the drag enters, and levelling
 * keeps to the height of the tile the drag started on.
 */
function apply(at: { i: number; j: number }, stroke: StrokeState): void {
  const map = world.map;
  // The tool as the modifier keys held at the press made it.
  const tool = stroke.tool ?? toolNow();
  // The Ways tool lays ramps and holes a cell at a time.
  const cells = stroke.shape ? [at.j * map.w + at.i] : brushCells(at, tool);
  // Under a cutaway nothing is raised over it, where it would be cut away unseen.
  const cut = world.cutaway, below = world.cutBelow, was = cut === null && below === null ? null : cells.map((c) => map.levels[c]);
  const fresh = cells.filter((c) => !stroke.touched.has(c));
  fresh.forEach((c) => stroke.touched.add(c));
  const tile = (c: number): [number, number] => [c % map.w, Math.floor(c / map.w)];
  switch (tool) {
    case 'smooth':
      smooth(map, cells);
      dirtyGround();
      break;
    case 'level':
      // To the height picked, else to the height where the stroke started. Rock is carved, not levelled.
      stroke.level ??= prefs.levelTo ?? levelAt(map, at.i, at.j);
      if (isRock(stroke.level)) break;
      for (const c of cells) if (!isRock(map.levels[c])) setLevel(map, ...tile(c), stroke.level);
      dirtyGround();
      break;
    case 'edges':
      if (setEdges(map, fresh)) dirtyGround();
      break;
    case 'rock':
      // A stroke that starts on rock carves it open; one that starts on floor fills floor with rock.
      stroke.open ??= isRock(map.levels[at.j * map.w + at.i]);
      if (carve(map, fresh, stroke.open)) dirtyGround();
      break;
    case 'shape':
      for (const c of fresh) {
        if (isRock(map.levels[c])) continue;
        // Holes come and go as ladders do: a drag starting on a hole, or with Alt held, fills holes in.
        if (stroke.shape === 'hole') {
          stroke.unramp ??= !!stroke.alt || map.shape[c] === HOLE;
          const shape = stroke.unramp ? (map.shape[c] === HOLE ? CUT : map.shape[c]) : HOLE;
          if (map.shape[c] !== shape) { map.shape[c] = shape; dirtyGround(); }
          continue;
        }
        // A drag that starts on a ramp, or with Alt held, takes ramps away (cut again); otherwise it lays them, each the way it can rise.
        stroke.unramp ??= !!stroke.alt || rampDir(map.shape[c]) >= 0;
        if (stroke.unramp) {
          if (rampDir(map.shape[c]) >= 0) { map.shape[c] = CUT; dirtyGround(); }
          continue;
        }
        if (rampDir(map.shape[c]) >= 0) continue;
        const d = bestRamp(map, ...tile(c));
        if (d < 0) { say(t('shape.noRamp')); continue; }
        map.shape[c] = RAMP + d;
        dirtyGround();
      }
      break;
    case 'paint':
      for (const c of fresh) if (paintCell(map, c, stroke.target ?? 'floor')) dirtyGround();
      break;
    case 'exit':
      if (fresh.length) toggleExit(at);
      break;
    case 'plant':
      if (fresh.length) placePlant(at, (stroke.placed ??= new Set()));
      break;
    case 'decor':
      if (fresh.length) placeDecor(at);
      break;
    case 'animal':
      if (fresh.length) placeAnimal(at);
      break;
    case 'person':
      if (fresh.length) placePerson(at);
      break;
    case 'item':
      if (fresh.length) placeItem(at);
      break;
    case 'prop':
      if (fresh.length) placeProp(at, (stroke.placed ??= new Set()));
      break;
    case 'erase': {
      const hit = new Set(cells);
      const kept = <T>(list: T[], seen: { vi: number; vj: number }[]) => list.filter((_, k) => !hit.has(Math.floor(seen[k].vj) * map.w + Math.floor(seen[k].vi)));
      world.scene.plants = kept(world.scene.plants, world.viewPlants());
      world.scene.decor = kept(world.scene.decor, world.viewDecor());
      world.scene.animals = kept(world.scene.animals, world.viewAnimals());
      world.scene.people = kept(world.scene.people, world.scene.people.map((p) => { const v = world.toView(p); return { vi: v.i, vj: v.j }; }));
      world.scene.items = kept(world.scene.items, world.viewItems());
      if (world.scene.cave) world.scene.cave.exits = kept(world.scene.cave.exits, world.scene.cave.exits.map((e) => { const v = world.toView(e); return { vi: v.i, vj: v.j }; }));
      world.scene.props = kept(world.scene.props ?? [], world.viewProps());
      break;
    }
  }
  // Nor is anything lowered under the cutaway's floor, out of reach.
  if (was) cells.forEach((c, k) => {
    if (isRock(was[k]) || isRock(map.levels[c])) return;
    if (cut !== null && was[k] <= cut && map.levels[c] > cut) map.levels[c] = cut;
    if (below !== null && was[k] >= below && map.levels[c] < below) map.levels[c] = below;
  });
  sceneChanged();
}

/**
 * The flat plane a ground stroke keeps to: the height of the ground where it was pressed, and how far the plane is
 * moved so the press lies on the tile pressed (a step's face lies in front of its tile on any plane at its height).
 */
interface Plane { level: number; di: number; dj: number }
/**
 * A tool pressed and drawn over the scene: the tile it last worked and when, where the Walls and Ways tools last were
 * and whether walls are laid or taken away, the plane a ground stroke keeps to, and the Ground tool's pull.
 */
export interface Stroke extends StrokeState { kind: 'stroke'; last: string; tile?: { i: number; j: number }; at: number; point?: { i: number; j: number }; walls?: 'lay' | 'take'; plane?: Plane; pull?: Pull }
export function planeAt(e: { clientX: number; clientY: number }): Plane | null {
  const tile = tileUnder(e);
  const p = groundPixel(e);
  const level = world.heightAtPixel(p.x, p.y);
  if (!tile || level === null) return null;
  const q = world.planeAt(p.x, p.y, level);
  const onto = (v: number, from: number) => Math.min(from + 0.99, Math.max(from + 0.01, v)) - v;
  return { level, di: onto(q.i, tile.i), dj: onto(q.j, tile.j) };
}
/** The tile under the pointer on a stroke's plane, however the ground under it has risen or fallen since. */
function tileOnPlane(e: { clientX: number; clientY: number }, plane: Plane): { i: number; j: number } | null {
  const p = groundPixel(e);
  const q = world.planeAt(p.x, p.y, plane.level);
  const i = Math.floor(q.i + plane.di), j = Math.floor(q.j + plane.dj);
  return inside(world.map, i, j) ? { i, j } : null;
}
/** The tile the tools work on under the pointer: on the plane of a ground stroke while one goes on, else the one drawn there. */
export const pointerTile = (e: { clientX: number; clientY: number }, g: Stroke | null) => (g?.pull ? g.pull.tile : g?.plane ? tileOnPlane(e, g.plane) : tileUnder(e));

/** Ground tools that keep working while the pointer is held still, and how often they repeat. */
const HELD: Work[] = ['smooth', 'level'];
const REPEAT_MS = 200;

export function strokeAt(e: { clientX: number; clientY: number }, g: Stroke): void {
  if (g.pull) {
    pullTo(g.pull, e.clientY);
    return;
  }
  const tool = g.tool ?? toolNow();
  if (tool === 'walls') {
    wallStroke(e, g);
    return;
  }
  if (tool === 'ways') {
    if (!g.point) wayAt(e, g);
    return;
  }
  const tile = pointerTile(e, g);
  if (!tile) return;
  const key = `${tile.i},${tile.j}`;
  if (key === g.last) return;
  g.last = key;
  // Every tile on the way from the last one, side by side, so a fast or slanted drag leaves no gap and no way that
  // only meets at a corner, which nobody can walk through.
  const from = g.tile ?? tile;
  g.tile = tile;
  g.at = performance.now();
  setPointerPixel(groundPixel(e));
  for (const step of sideBySide(from, tile)) apply(step, g);
}

/** How near a cell edge's middle, in tiles, a press has to be for the Walls tool to build on that edge alone. */
const WALL_SNAP = 0.3;
/**
 * The Walls tool: a drag goes from tile corner to tile corner, the one nearest the pointer, and builds a wall of the
 * chosen kind on each edge between them (every corner on the way, so a fast drag leaves no gap); a press near an
 * edge's middle builds on that edge. A drag that starts on a wall of that kind takes walls away.
 */
function wallStroke(e: { clientX: number; clientY: number }, g: Stroke): void {
  const p = groundPixel(e);
  const to = pointAt(p.x, p.y);
  if (!to) return;
  const corner = { i: Math.round(to.i), j: Math.round(to.j) };
  let changed = false;
  if (!g.point) {
    const dv = Math.abs(to.i - corner.i), dh = Math.abs(to.j - corner.j);
    const edge: Edge = dh < dv ? { axis: 'H', i: Math.floor(to.i), j: corner.j } : { axis: 'V', i: corner.i, j: Math.floor(to.j) };
    const along = edge.axis === 'H' ? to.i - edge.i : to.j - edge.j;
    if (Math.min(dh, dv) <= WALL_SNAP && Math.abs(along - 0.5) <= 0.5 - WALL_SNAP / 2) changed = buildWall(edge, g);
  } else if (g.point.i !== corner.i || g.point.j !== corner.j) {
    let at = g.point;
    for (const step of sideBySide(g.point, corner)) {
      const edge = edgeBetween([at.i, at.j], [step.i, step.j]);
      if (edge) changed = buildWall(edge, g) || changed;
      at = step;
    }
  }
  g.point = corner;
  if (changed) sceneChanged();
}

/** Builds a wall of the chosen kind on a view edge, or takes it away; says whether anything changed. */
function buildWall(view: Edge, g: Stroke): boolean {
  const [a, b] = edgeEnds(view).map(([i, j]) => world.toData({ i, j }));
  const edge = edgeBetween([Math.round(a.i), Math.round(a.j)], [Math.round(b.i), Math.round(b.j)]);
  const s = world.scene;
  if (!edge || !cleanWalls([{ edge, kind: prefs.wall }], s.w, s.h).length) return false;
  const key = edgeKey(edge);
  const walls = s.walls ?? [];
  const there = walls.find((x) => edgeKey(x.edge) === key);
  g.walls ??= there?.kind === prefs.wall ? 'take' : 'lay';
  if (g.walls === 'take' ? there?.kind !== prefs.wall : there?.kind === prefs.wall) return false;
  // A new list, so the world sees the walls changed.
  const rest = walls.filter((x) => x !== there);
  s.walls = g.walls === 'take' ? rest : [...rest, { edge, kind: prefs.wall }];
  return true;
}

/** The door states the Ways tool steps through, tap by tap; after the last, the door is taken away. */
const DOOR_NEXT: Record<DoorState, DoorState | null> = { closed: 'open', open: 'locked', locked: 'hidden', hidden: null };
/**
 * The Ways tool, on a press: the cell edge nearest the pointer. A ladder goes up a step there (of at least two levels,
 * between floors), or comes away; a door goes on the edge (floor on both sides, a step apart at most), and each tap
 * on it after makes it open, locked, hidden, then takes it away.
 */
function wayAt(e: { clientX: number; clientY: number }, g: Stroke): void {
  const p = groundPixel(e);
  const at = pointAt(p.x, p.y);
  if (!at) return;
  g.point = { i: Math.floor(at.i), j: Math.floor(at.j) };
  const fi = at.i - Math.floor(at.i), fj = at.j - Math.floor(at.j);
  // The cell's four edges, nearest first.
  const ci = Math.floor(at.i), cj = Math.floor(at.j);
  const edges: [number, Edge][] = [[fi, { axis: 'V', i: ci, j: cj }], [1 - fi, { axis: 'V', i: ci + 1, j: cj }], [fj, { axis: 'H', i: ci, j: cj }], [1 - fj, { axis: 'H', i: ci, j: cj + 1 }]];
  edges.sort((a, b) => a[0] - b[0]);
  const s = world.scene;
  for (const [, view] of edges) {
    const edge = world.dataEdge(view);
    if (!edge) continue;
    const key = edgeKey(edge);
    if (prefs.way === 'ladder') {
      const there = (s.ladders ?? []).find((x) => edgeKey(x.edge) === key);
      if (there) {
        s.ladders = s.ladders!.filter((x) => x !== there);
        if (!s.ladders.length) delete s.ladders;
      } else if (ladderOn(world.map, view)) s.ladders = [...(s.ladders ?? []), { edge }];
      else continue;
    } else {
      const there = (s.doors ?? []).find((x) => edgeKey(x.edge) === key);
      if (there) {
        const next = DOOR_NEXT[there.state];
        s.doors = next ? s.doors!.map((x) => (x === there ? { ...x, state: next } : x)) : s.doors!.filter((x) => x !== there);
        if (!s.doors.length) delete s.doors;
        if (next) say(t(`door.${next}` as Key));
      } else if (doorFits(world.map, view)) {
        s.doors = [...(s.doors ?? []), { edge, kind: 'wood', state: 'closed' }];
        say(t('door.closed'));
      } else continue;
    }
    sceneChanged();
    return;
  }
  say(t(prefs.way === 'ladder' ? 'way.noLadder' : 'way.noDoor'));
}

/** The tiles from a to b (without a, unless it is b), each next to the one before along i or j. */
function sideBySide(a: { i: number; j: number }, b: { i: number; j: number }): { i: number; j: number }[] {
  const out: { i: number; j: number }[] = [];
  let { i, j } = a;
  const n = Math.abs(b.i - a.i) + Math.abs(b.j - a.j);
  for (let k = 1; k <= n; k++) {
    // Step along whichever way lags behind the straight line more.
    const t = k / n;
    if (Math.abs(a.i + (b.i - a.i) * t - i) >= Math.abs(a.j + (b.j - a.j) * t - j)) i += Math.sign(b.i - i);
    else j += Math.sign(b.j - j);
    out.push({ i, j });
  }
  return out.length ? out : [b];
}

/**
 * While held, the tool works again on the tile it last worked on. That tile is kept rather than
 * picked again: as the ground rises, another tile can come to lie under the same pixel.
 */
export function repeatStroke(ms: number, g: Stroke): void {
  if (!g.tile || !HELD.includes(g.tool ?? toolNow()) || ms - g.at < REPEAT_MS) return;
  g.touched.clear();
  g.at = ms;
  apply(g.tile, g);
}
