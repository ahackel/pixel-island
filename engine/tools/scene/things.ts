// Placed things: finding one under the pointer, where it may stand, and moving, turning, copying and removing it, also into another scene.
import { footOf } from '../../engine/world/island.ts';
import { heightAt, inside, isLand } from '../../engine/world/terrain.ts';
import { LINKING, nameLink, OWN, type PlacedItem } from '../../engine/world/props.ts';
import type { Marker, PlacedAnimal, PlacedPerson, PlacedPlant, Scene } from '../../engine/world/scene.ts';
import { grows, type Thing } from '../../engine/world/world.ts';
import { edit, select, type Selected, selected } from './selection.ts';
import { cutOff } from './cut.ts';
import { decorFits, setPropTurn } from './place.ts';
import { freeMarkerName, markerThing } from './markers.ts';
import { library, page, remember, sceneChanged, slug, world } from './store.ts';
import { prefs, savePrefs } from './prefs.ts';
import { covers } from './view.ts';
import { switchTo } from './open.ts';
import { personThing } from './people.ts';

/** Takes a placed thing out of the scene. */
export function removeObject(gone: object): void {
  const s = world.scene;
  s.plants = s.plants.filter((p) => p !== gone);
  s.decor = s.decor.filter((d) => d !== gone);
  s.animals = s.animals.filter((a) => a !== gone);
  s.people = s.people.filter((p) => p !== gone);
  s.items = s.items.filter((it) => it !== gone);
  s.props = (s.props ?? []).filter((p) => p !== gone);
  if (s.markers) s.markers = s.markers.filter((m) => m !== gone);
  if (s.markers && !s.markers.length) delete s.markers;
}

/** A copy of a placed thing, in the scene at the same place (the flag cannot be copied). */
export function duplicate(sel: Selected): Selected | null {
  const s = world.scene;
  const copy = structuredClone(sel.obj);
  if (sel.kind === 'marker') {
    const m = copy as Marker;
    m.name = freeMarkerName(m.name);
    (s.markers ??= []).push(m);
    return { kind: 'marker', obj: m };
  }
  const list = { plant: s.plants, decor: s.decor, animal: s.animals, person: s.people, item: s.items, prop: s.props }[sel.kind as Exclude<Selected['kind'], 'spawn' | 'marker'>] as object[] | undefined;
  if (!list) return null;
  if (sel.kind === 'item') { const it = copy as PlacedItem; delete it.id; delete it.to; nameLink(s.items, it); } // a copy is another way, not the same one
  list.push(copy);
  return { kind: sel.kind, obj: copy };
}

/** A placed thing being moved: how far from its foot it was grabbed, where it stood, and whether it is a copy or came from another scene. */
export interface Move { kind: 'move'; sel: Selected; grab: { x: number; y: number }; from: { i: number; j: number }; copy?: true; crossed?: true }
/** The list of a scene that holds things of a kind (the flag is no list). */
function listOf(s: Scene, kind: Exclude<Selected['kind'], 'spawn' | 'marker'>): object[] {
  return { plant: s.plants, decor: s.decor, animal: s.animals, person: s.people, item: s.items, prop: (s.props ??= []) }[kind];
}

/**
 * Carries a thing being moved into another open scene, which is then the one edited, so the drag goes on there. Both
 * scenes are one undo step. What the thing needs comes along: an object of the scene's own its parts, a way its name
 * (a new one if the scene has a way of that name) with every way that led to it now leading to it there.
 */
export function carryInto(g: Move, into: Scene): void {
  if (g.sel.kind === 'spawn' || g.sel.kind === 'marker') return;
  const from = world.scene;
  const obj = g.sel.obj;
  removeObject(obj);
  switchTo(into, true);
  remember(world.scene, true);
  listOf(world.scene, g.sel.kind).push(obj);
  if (g.sel.kind === 'item') bringItem(obj as PlacedItem, from, world.scene);
  g.crossed = true;
  select(g.sel);
  page.showOptions();
}
function bringItem(it: PlacedItem, from: Scene, to: Scene): void {
  const own = it.item.startsWith(OWN) ? from.objects?.[it.item] : undefined;
  if (own) to.objects = { ...to.objects, [it.item]: own };
  if (!LINKING.includes(it.item)) return;
  const was = { scene: slug(from.name), id: it.id };
  if (!it.id || to.items.some((o) => o !== it && o.id === it.id)) {
    delete it.id;
    nameLink(to.items, it);
  }
  for (const sc of library.scenes) {
    const leading = sc.items.filter((o) => o.to?.scene === was.scene && o.to.id === was.id);
    if (!leading.length) continue;
    remember(sc, true);
    for (const o of leading) o.to = { scene: slug(to.name), id: it.id! };
  }
}

/** The placed thing under a ground-image pixel, the front-most; decorations lie flat, so they come last. */
export function objectAt(x: number, y: number): Selected | null {
  const found: [Selected, { i: number; j: number }, boolean][] = [
    ...world.scene.animals.map((a, k): [Selected, { i: number; j: number }, boolean] => {
      const thing = world.animalSprite(a, k, 0);
      return [{ kind: 'animal', obj: a }, thing.spot, covers(thing, x, y)];
    }),
    ...world.scene.people.map((p): [Selected, { i: number; j: number }, boolean] => {
      const thing = personThing(p, 0);
      return [{ kind: 'person', obj: p }, thing.spot, covers(thing, x, y)];
    }),
    ...world.itemThings().map((thing, k): [Selected, { i: number; j: number }, boolean] => [{ kind: 'item', obj: world.scene.items[k] }, thing.spot, covers(thing, x, y)]),
    ...world.propThings(0).map((thing, k): [Selected, { i: number; j: number }, boolean] => [{ kind: 'prop', obj: world.scene.props![k] }, thing.spot, covers(thing, x, y)]),
  ];
  const plant = world.plantAt(x, y);
  if (plant) found.push([{ kind: 'plant', obj: plant }, world.toView(plant), true]);
  let best: Selected | null = null;
  let front = -Infinity;
  for (const [sel, at, hit] of found) if (hit && !cutOff(at) && at.i + at.j > front) [best, front] = [sel, at.i + at.j];
  if (best) return best;
  const decor = world.viewDecor().findIndex((d) => {
    if (cutOff({ i: d.vi, j: d.vj })) return false;
    const at = footOf(world.ground, { i: d.vi, j: d.vj, level: heightAt(world.floor, d.vi, d.vj) });
    return Math.abs(x - at.x) <= 3 && Math.abs(y - at.y) <= 3;
  });
  return decor >= 0 ? { kind: 'decor', obj: world.scene.decor[decor] } : null;
}

/** Whether a selected thing may stand at a view point: the same rules as setting it down. */
export function canStand(sel: Selected, at: { i: number; j: number }): boolean {
  const i = Math.floor(at.i);
  const j = Math.floor(at.j);
  if (!inside(world.map, i, j)) return false;
  if (sel.kind === 'marker') return true;
  if (sel.kind === 'plant') return grows(world.map, (sel.obj as PlacedPlant).plant, at.i, at.j);
  if (sel.kind === 'decor') return decorFits({ i, j });
  return isLand(world.map, i, j);
}

/** The picture a selected thing is drawn with (none for a decoration that lies flat, or the flag: the tile is lit instead). */
export function thingOf(sel: Selected | null, wind: number): Thing | null {
  if (!sel) return null;
  const o = sel.obj;
  const at = <T>(list: readonly T[] | undefined, things: Thing[]) => (list && things.length === list.length ? things[list.indexOf(o as T)] : undefined) ?? null;
  if (sel.kind === 'item') return at(world.scene.items, world.itemThings());
  if (sel.kind === 'prop') return at(world.scene.props, world.propThings(wind));
  if (sel.kind === 'plant') return at(world.scene.plants, world.plantThings(wind));
  if (sel.kind === 'animal') return world.animalSprite(o as PlacedAnimal, world.scene.animals.indexOf(o as PlacedAnimal), 0);
  if (sel.kind === 'person') return personThing(o as PlacedPerson, 0);
  if (sel.kind === 'marker') return markerThing(o as Marker);
  if (sel.kind === 'decor') return world.decorThings().find((t) => t.spot.i === world.toView(o).i && t.spot.j === world.toView(o).j) ?? null;
  return null;
}

/** Turns a selected plant or prop an eighth; the next prop set down is turned the same way. */
export function turnObject(obj: { turn: number }, step: number): void {
  remember();
  obj.turn = (obj.turn + step + 8) % 8;
  if (selected?.kind === 'prop') setPropTurn((obj.turn + world.rot * 2) % 8);
  sceneChanged();
}

/** Turns a placed object a quarter; new ones then face the same way. */
export function turnItem(it: PlacedItem, step: number): void {
  remember();
  it.turn = (((it.turn ?? 0) + step) % 4 + 4) % 4;
  if (!it.turn) delete it.turn;
  prefs.itemTurn = it.turn ?? 0;
  savePrefs();
  sceneChanged();
}

/** Puts the selected thing at a typed place, unless it may not stand there. */
export function moveTo(sel: Selected, i: number, j: number): void {
  if (!canStand(sel, world.toView({ i, j }))) return page.showOptions();
  edit(() => Object.assign(sel.obj, { i, j }));
}
