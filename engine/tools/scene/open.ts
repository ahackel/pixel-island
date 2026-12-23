// The scenes open on the desk: opening, closing, moving and switching between them, and stepping back and forward through edits.
import { select } from './selection.ts';
import { createScene, type Scene } from '../../engine/world/scene.ts';
import { World } from '../../engine/world/world.ts';
import { h } from '../../shared/shell.ts';
import { changedHere, type Kept, library, openFile, page, projectScenes, redoStack, redraw, saveTimer, sceneChanged, setWorld, slug, store, UNDO_MAX, undoStack, world, worldFor } from './store.ts';
import { cam, centerOn, groundPixel } from './view.ts';
import { prefs } from './prefs.ts';
import { startPlay } from './play.ts';
import { t } from './i18n.ts';
import { crowds, deskOf, freePlace, offsetOf, outline as deskOutline } from './desk.ts';

/** Adds a scene made here (new, read from a file) and edits it, as a step that undo takes back. Its name is made one no other scene has. */
export function addScene(scene: Scene): void {
  const free = (name: string) => ![...library.scenes.map((s) => slug(s.name)), ...projectScenes.map((p) => p.name)].includes(slug(name));
  const label = scene.name;
  for (let n = 2; !free(scene.name); n++) scene.name = `${label.slice(0, 36)} ${n}`;
  world.commit();
  redoStack.length = 0;
  undoStack.push([{ id: scene.id, scene: null }]);
  if (undoStack.length > UNDO_MAX) undoStack.shift();
  changedHere.add(scene.id);
  switchTo(scene);
}
/**
 * Puts `scene` (the same scene as it was before or after an edit) in place of its scene now. It stays where that one
 * lies on the desk: undoing an edit does not move a scene about. The edited scene is shown with `show`.
 */
function putBack(scene: Scene): Scene | null {
  const now = library.scenes.find((s) => s.id === scene.id);
  if (!now || now === scene) return now ?? null;
  if (now.desk) scene.desk = { ...now.desk };
  else delete scene.desk;
  library.scenes[library.scenes.indexOf(now)] = scene;
  dropLying(scene.id);
  return now;
}
/** Shows `scene` (as it was before or after an edit) in place of its scene now, and edits it. */
export function show(scene: Scene): void {
  const now = library.scenes.find((s) => s.id === scene.id);
  if (!now) return;
  if (scene.id !== world.scene.id) switchTo(now, library.open.includes(now.id));
  putBack(scene);
  setWorld(worldFor(scene));
  select(null);
  sceneChanged();
  page.showOptions();
  page.showCut();
}
/**
 * One step back or forward: its scenes are kept as they are now on the other list, then put back as they were. The
 * edited scene stays the edited one if the step changed it; otherwise its first scene is edited.
 */
export function step(from: Kept[][], to: Kept[][]): void {
  const then = from.pop();
  if (!then) return;
  world.commit();
  const now = (id: string) => library.scenes.find((s) => s.id === id) ?? null;
  to.push(then.map(({ id }) => ({ id, scene: structuredClone(now(id)) })));
  for (const { id } of then) changedHere.add(id);
  const back = then.flatMap((k) => k.scene ?? []);
  // A deleted scene comes back first, so what is edited next is there to be shown.
  for (const s of back) if (!now(s.id)) library.scenes.push(s);
  const edited = back.find((s) => s.id === world.scene.id) ?? back[0];
  for (const s of back) if (s !== edited && now(s.id) !== s) putBack(s);
  if (edited) show(edited);
  for (const { id, scene } of then) if (!scene) dropScene(id);
  page.render();
}
/** Takes a scene out of the editor; when it is the edited one, another is edited. Its file goes with the next save. */
export function dropScene(id: string): void {
  library.scenes = library.scenes.filter((s) => s.id !== id);
  library.open = library.open.filter((o) => o !== id);
  dropLying(id);
  changedHere.add(id);
  if (library.current === id) switchTo(openScenes()[0] ?? library.scenes[0] ?? createScene(t('scene.first'), 28, 28, true));
}
export const undo = () => step(undoStack, redoStack);
export const redo = () => step(redoStack, undoStack);

/**
 * Edits another scene: it is opened on the desk if it is not there yet, and the one edited so far stays on the desk
 * beside it. `keepView` keeps the desk where it is on the screen (a scene picked on the desk); otherwise the view goes
 * to the new scene's start.
 */
export function switchTo(scene: Scene, keepView = false): void {
  if (saveTimer) store();
  // A scene kept from before an undo put it back is edited as it is now.
  scene = library.scenes.find((s) => s.id === scene.id) ?? scene;
  if (!library.scenes.includes(scene)) library.scenes.push(scene);
  placeOnDesk(scene);
  const before = offsetOf(world);
  // The scene edited so far lies on the desk as it is now (its world is kept, so it need not be worked out again).
  if (world.scene.id !== scene.id && library.open.includes(world.scene.id)) lay(world);
  library.current = scene.id;
  select(null);
  const kept = lying.get(scene.id);
  setWorld(kept?.world.scene === scene ? kept.world : worldFor(scene));
  dropLying(scene.id);
  world.alone = prefs.mode === 'edit';
  if (world.rot !== prefs.rot) world.setRotation(prefs.rot);
  store();
  if (keepView) {
    const after = offsetOf(world);
    cam.x += before.x - after.x;
    cam.y += before.y - after.y;
  } else centerOn(world.toView(scene.spawn));
  if (prefs.mode === 'play') startPlay();
  redraw();
  page.render();
}

// While editing, the scenes open on the desk lie side by side (desk.ts), the one being edited among them. The others
// are drawn once into pictures and kept until the view turns; a click on one edits it. In Play only the scene played shows.

/** An open scene other than the one edited: its world (kept, so going back to it is quick), its picture and what that was drawn for. */
export interface Lying { world: World; picture: HTMLCanvasElement; drawn: string }
export const lying = new Map<string, Lying>();

export const openScenes = () => library.open.map((id) => library.scenes.find((s) => s.id === id)).filter((s): s is Scene => !!s);

/** Opens a scene on the desk; one with no place there yet, or one too near another open scene, gets a free place. */
export function placeOnDesk(scene: Scene): void {
  if (!library.open.includes(scene.id)) library.open.push(scene.id);
  const others = openScenes().filter((s) => s.id !== scene.id);
  if (!scene.desk || others.some((o) => crowds(deskOf(scene), scene, o))) scene.desk = freePlace(scene, others, prefs.rot);
  redraw();
}
/** Leaves a world lying on the desk, as the scene is when not played. */
function lay(w: World): void {
  w.loose = null;
  w.alone = true;
  lying.set(w.scene.id, { world: w, picture: h('canvas', {}), drawn: '' });
}
export function dropLying(id: string): void {
  lying.delete(id);
}
export function lyingOf(scene: Scene): Lying {
  let l = lying.get(scene.id);
  if (l?.world.scene !== scene) {
    lay(worldFor(scene));
    l = lying.get(scene.id)!;
  }
  return l;
}

/** The scene a way leads to, by file name: the editor's own of that name, else the project's file, kept in the editor from now on. */
export function sceneNamed(name: string): Scene | null {
  const own = library.scenes.find((s) => slug(s.name) === name);
  if (own) return own;
  const file = projectScenes.find((p) => p.name === name);
  if (!file) return null;
  try {
    const scene = openFile(file);
    library.scenes.push(scene);
    return scene;
  } catch {
    return null;
  }
}
/**
 * Opens a scene on the desk at `at` without editing it; a scene open already moves there. The place is taken as it
 * is: the caller has made sure it is free (`nearestFree`).
 */
export function openAt(scene: Scene, at: { i: number; j: number }): void {
  if (!library.scenes.includes(scene)) library.scenes.push(scene);
  if (library.open.includes(scene.id)) moveOnDesk(scene, at);
  else {
    scene.desk = at;
    library.open.push(scene.id);
  }
  store();
  redraw();
  page.render();
}
/** Takes a scene off the desk (it stays in the list); the last one stays. */
export function closeScene(id: string): void {
  if (library.open.length < 2) return;
  library.open = library.open.filter((o) => o !== id);
  dropLying(id);
  if (id === library.current) return switchTo(openScenes()[openScenes().length - 1], true);
  store();
  redraw();
  page.render();
}

/** Moves a scene on the desk. The one being edited moves on the screen while the others stay. */
export function moveOnDesk(scene: Scene, at: { i: number; j: number }): void {
  const before = offsetOf(world);
  scene.desk = at;
  if (scene.id === world.scene.id) {
    const after = offsetOf(world);
    cam.x -= after.x - before.x;
    cam.y -= after.y - before.y;
  }
  redraw();
}

/** The open scene other than the edited one whose ground is under the pointer, the front-most, and its tile there. */
export function awayUnder(e: { clientX: number; clientY: number }): { scene: Scene; tile: { i: number; j: number } } | null {
  const p = groundPixel(e);
  if (world.tileAt(p.x, p.y)) return null;
  const here = offsetOf(world);
  const bottom = (s: Scene) => deskOutline(s, prefs.rot)[2].y;
  for (const s of openScenes().sort((a, b) => bottom(b) - bottom(a))) {
    if (s.id === world.scene.id) continue;
    const l = lyingOf(s);
    const o = offsetOf(l.world);
    const tile = l.world.tileAt(p.x + here.x - o.x, p.y + here.y - o.y);
    if (tile) return { scene: s, tile };
  }
  return null;
}
