// Setting things down: plants, decorations, animals, people, objects, props and a cave's ways out, and what there is to pick from.
import { defaultState, loadRoster, type Saved } from '../../engine/character/character.ts';
import { plantById } from '../../engine/flora/flora-catalog.ts';
import { ROOM } from '../../engine/world/island.ts';
import { inside, isLand, levelAt, surfaceAt } from '../../engine/world/terrain.ts';
import { nameLink, OWN, type PlacedItem } from '../../engine/world/props.ts';
import { OBJECT_PRESETS } from '../../engine/objects/object-presets.ts';
import { type Build, savedProps } from '../../engine/objects/object.ts';
import { digHole, type PlacedPlant, SEEDS, TURNS } from '../../engine/world/scene.ts';
import { grows } from '../../engine/world/world.ts';
import { decorById } from '../../engine/world/decor.ts';
import { propKind, variantsOf } from '../../engine/world/prop.ts';
import { type Animal, savedAnimals } from '../../engine/animals/animal.ts';
import type { Facing } from '../../engine/core/puppet.ts';
import { AUTHORED } from '../../engine/core/poses.ts';
import { PRESETS } from '../../engine/animals/animal-presets.ts';
import { plantName } from '../flora/i18n.ts';
import { world } from './store.ts';
import { prefs } from './prefs.ts';
import { say } from './view.ts';
import { type Key, t } from './i18n.ts';

/** The ground-image pixel under the pointer when the tool last worked, for picking plants by their picture. */
let pointerPixel: { x: number; y: number } | null = null;
export const setPointerPixel = (p: { x: number; y: number }) => { pointerPixel = p; };

export function placePlant(at: { i: number; j: number }, placed: Set<PlacedPlant>): void {
  const entry = plantById(prefs.plant)!;
  // Over a plant's picture, the new plant takes its place; otherwise it goes somewhere in the tile.
  const under = pointerPixel ? world.plantAt(pointerPixel.x, pointerPixel.y) : null;
  const spot = under && !placed.has(under) ? world.toView(under) : null;
  const i = spot ? spot.i : at.i + 0.2 + Math.random() * 0.6;
  const j = spot ? spot.j : at.j + 0.2 + Math.random() * 0.6;
  if (!grows(world.map, entry.id, i, j)) {
    say(t('plant.cannot', { plant: plantName(entry.id, entry.label), ground: t(`surface.${surfaceAt(world.map, Math.floor(i), Math.floor(j))}` as Key) }));
    return;
  }
  // Planting where plants already stand replaces them, except ones set down earlier in the same drag.
  const seen = world.viewPlants();
  const near = new Set(world.scene.plants.filter((p, k) => p === under || Math.hypot(seen[k].vi - i, seen[k].vj - j) < (ROOM[plantById(seen[k].plant)!.category] + ROOM[entry.category]) * 0.45));
  if ([...near].some((p) => placed.has(p))) return;
  world.scene.plants = world.scene.plants.filter((p) => !near.has(p));
  const plant = { plant: entry.id, ...world.toData({ i, j }), seed: Math.floor(Math.random() * SEEDS), size: 0.85 + Math.random() * 0.3, turn: Math.floor(Math.random() * TURNS) };
  world.scene.plants.push(plant);
  placed.add(plant);
}

/** Decorations lie on land and on the sea floor down to this many levels under the water line, where the water still shows them. */
export const DECOR_DEPTH = 2;

/** Where on a tile a thing hung on a wall goes: just in front of the wall at its back, if it has one. */
function onWall(at: { i: number; j: number }): { i: number; j: number } | null {
  const rock = (i: number, j: number) => !inside(world.map, i, j) || !isLand(world.map, i, j);
  if (rock(at.i, at.j - 1)) return { i: at.i + 0.5, j: at.j + 0.28 };
  if (rock(at.i - 1, at.j)) return { i: at.i + 0.28, j: at.j + 0.5 };
  return null;
}

/** Decorations lie on land and the sea floor near it; in a cave only on its floor, not in the rock. */
export const decorFits = (at: { i: number; j: number }, w = world) =>
  w.scene.cave ? isLand(w.map, at.i, at.j) : levelAt(w.floor, at.i, at.j) >= w.water - DECOR_DEPTH;

export function placeDecor(at: { i: number; j: number }): void {
  if (!decorFits(at)) return;
  if (decorById(prefs.decor)?.lift) {
    const spot = onWall(at);
    if (!spot) return say(t('decor.wall'));
    if (world.viewDecor().some((d) => Math.hypot(d.vi - spot.i, d.vj - spot.j) < 0.4)) return;
    world.scene.decor.push({ decor: prefs.decor, ...world.toData(spot) });
    return;
  }
  const i = at.i + 0.15 + Math.random() * 0.7;
  const j = at.j + 0.15 + Math.random() * 0.7;
  if (world.viewDecor().some((d) => Math.hypot(d.vi - i, d.vj - j) < 0.2)) return;
  world.scene.decor.push({ decor: prefs.decor, ...world.toData({ i, j }) });
}

/** The animals made in the animal editor, then its presets; read again each time the picker shows, since that editor may be open in another tab. */
export function animalChoices(): { id: string; name: string; animal: Animal }[] {
  return [...savedAnimals(), ...PRESETS.map((p) => ({ ...p, id: `preset:${p.id}` }))];
}

export function placeAnimal(at: { i: number; j: number }): void {
  if (!isLand(world.map, at.i, at.j)) return say(t('animal.cannot'));
  const choices = animalChoices();
  const choice = choices.find((c) => c.id === prefs.animal) ?? choices[0];
  const i = at.i + 0.5;
  const j = at.j + 0.5;
  // An animal set down on another's tile takes its place.
  const seen = world.viewAnimals();
  world.scene.animals = world.scene.animals.filter((_, k) => Math.floor(seen[k].vi) !== at.i || Math.floor(seen[k].vj) !== at.j);
  world.scene.animals.push({ name: choice.name, animal: structuredClone(choice.animal), ref: choice.id, ...world.toData({ i, j }), facing: Math.floor(Math.random() * 8) as Facing });
}

/** The characters made in the wardrobe, after the default one; read again each time, since the wardrobe may be open in another tab. */
export function personChoices(): Saved[] {
  return [{ id: '', name: t('character.default'), state: defaultState() }, ...loadRoster()];
}

/** A character in the middle of a tile, on land; one per tile. */
export function placePerson(at: { i: number; j: number }): void {
  if (!isLand(world.map, at.i, at.j)) return;
  const choice = personChoices().find((c) => c.id === prefs.person) ?? personChoices()[0];
  const seen = world.scene.people.map((p) => world.toView(p));
  world.scene.people = world.scene.people.filter((_, k) => Math.floor(seen[k].i) !== at.i || Math.floor(seen[k].j) !== at.j);
  world.scene.people.push({ name: choice.name, state: structuredClone(choice.state), ref: choice.id, ...world.toData({ i: at.i + 0.5, j: at.j + 0.5 }), turn: Math.floor(Math.random() * 4), ...(prefs.pose && { pose: { clip: prefs.pose, frame: Math.min(prefs.poseFrame, AUTHORED[prefs.pose].frames.length - 1) } }) });
}

/** The objects to pick from: every preset, then the ones made in the object editor (read each time, as it may be open in another tab). */
export function objectChoices(): { id: string; name: string; prop: Build }[] {
  return [...OBJECT_PRESETS.map((p) => ({ id: p.id, name: p.name, prop: p.prop })), ...savedProps().map((s) => ({ id: OWN + s.id, name: s.name, prop: s.prop }))];
}

/** An object in the middle of a tile, on land, facing the way the last one was turned; one per tile. */
export function placeItem(at: { i: number; j: number }): void {
  if (!isLand(world.map, at.i, at.j)) return;
  const seen = world.viewItems();
  world.scene.items = world.scene.items.filter((_, k) => Math.floor(seen[k].vi) !== at.i || Math.floor(seen[k].vj) !== at.j);
  const choice = objectChoices().find((c) => c.id === prefs.item) ?? objectChoices()[0];
  // One of the object editor's goes into the scene with its parts, so the scene stands on its own.
  if (choice.id.startsWith(OWN)) world.scene.objects = { ...world.scene.objects, [choice.id]: choice.prop };
  const placed: PlacedItem = { item: choice.id, ...world.toData({ i: at.i + 0.5, j: at.j + 0.5 }), ...(prefs.itemTurn && { turn: prefs.itemTurn }) };
  nameLink(world.scene.items, placed);
  world.scene.items.push(placed);
  // A hole is a hole in the ground, with the object its ladder down.
  if (placed.item === 'hole') {
    digHole(world.scene, placed);
    world.setRotation(world.rot);
  }
}

/** The way the last prop set down was turned, in eighths: the next one is turned the same way. */
let propTurn = 0;
export const setPropTurn = (turn: number) => { propTurn = turn; };
/**
 * Sets down the prop picked in the library. Plants, decorations and the crate go into their own
 * lists, as their own tools put them; everything else is a placed prop in the middle of the tile.
 */
export function placeProp(at: { i: number; j: number }, placed: Set<PlacedPlant>): void {
  const kind = propKind(prefs.prop);
  if (!kind) return;
  if (kind.place === 'plant') {
    const was = prefs.plant;
    prefs.plant = kind.id;
    placePlant(at, placed);
    prefs.plant = was;
    return;
  }
  if (kind.place === 'decor') {
    const was = prefs.decor;
    prefs.decor = kind.id.replace(/^decor:/, '');
    placeDecor(at);
    prefs.decor = was;
    return;
  }
  if (kind.place === 'item') {
    // Every object goes into the scene's items, as they open, hold loot and turn by quarter turns there.
    const was = prefs.item;
    prefs.item = kind.id.startsWith('my-object:') ? OWN + kind.id.slice('my-object:'.length) : kind.id.replace(/^object:/, '');
    placeItem(at);
    prefs.item = was;
    return;
  }
  if (!isLand(world.map, at.i, at.j)) return;
  const seen = world.viewProps();
  const list = world.scene.props ?? [];
  world.scene.props = list.filter((_, k) => Math.floor(seen[k].vi) !== at.i || Math.floor(seen[k].vj) !== at.j);
  // Small painted things land anywhere in the tile; built ones in its middle, where their footprint fits.
  const jitter = kind.build ? 0 : 0.5;
  const i = at.i + 0.5 + (Math.random() - 0.5) * jitter, j = at.j + 0.5 + (Math.random() - 0.5) * jitter;
  // Turned as seen: the view's quarter turns are taken off, so it faces the same way on screen.
  world.scene.props.push({ kind: kind.id, ...world.toData({ i, j }), turn: (((propTurn - world.rot * 2) % 8) + 8) % 8, seed: Math.floor(Math.random() * variantsOf(kind)), size: 1 });
}

/** A way out of the cave on a tile of floor, or none there any more if it had one. */
export function toggleExit(at: { i: number; j: number }): void {
  const cave = world.scene.cave;
  if (!cave || !isLand(world.map, at.i, at.j)) return;
  const here = (e: { i: number; j: number }) => { const v = world.toView(e); return Math.floor(v.i) === at.i && Math.floor(v.j) === at.j; };
  if (cave.exits.some(here)) cave.exits = cave.exits.filter((e) => !here(e));
  else cave.exits.push(world.toData({ i: at.i + 0.5, j: at.j + 0.5 }));
}
