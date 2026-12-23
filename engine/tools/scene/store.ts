// The editor's scenes: the project's files read in, the scene being edited and its world, what changed and is to be saved, and the
// steps to undo. The one place that changes `world` and `version`; the rest of the editor reads them here.
import type { Saver } from '../../shared/autosave.ts';
import { versionOf } from '../../shared/json.ts';
import { loadedFile, removeFromProject, saveToProject } from '../../shared/project.ts';
import { createScene, readSceneFile, type Scene, sceneFile } from '../../engine/world/scene.ts';
import { World } from '../../engine/world/world.ts';
import { cellWay, GROUND_TOOLS, type Prefs, prefs, savePrefs, toolIn, toolsFor } from './prefs.ts';
import { t } from './i18n.ts';

/** What the page's parts are asked for from the modules below them; main.ts fills it in. */
export const page = {
  render: () => {},
  /** The inspector, the cutaway's slider, the scene list and the actions of Play, drawn again. */
  showOptions: () => {},
  showCut: () => {},
  showList: () => {},
  showActions: () => {},
  /** Changes the editor's settings (tool, mode, what it lays down) and draws the page again. */
  set: (_change: Partial<Prefs>) => {},
};

export const toolsHere = () => toolsFor(sceneNow());
export const toolNow = () => toolIn(sceneNow());
/** Whether the tool at work works on the ground's cells, so the tile under the pointer is outlined and read out: a ground tool, or Ways laying ramps or holes. */
export const onGround = () => GROUND_TOOLS.includes(toolNow()) || (toolNow() === 'ways' && cellWay(prefs.way));

/** The scenes saved in the project (content/scenes) by file name; the dev server and the build both see them. */
export const projectScenes = Object.entries(import.meta.glob('/src/content/scenes/*.json', { eager: true, import: 'default' }))
  .map(([file, data]) => ({ name: file.slice(file.lastIndexOf('/') + 1, -5), text: JSON.stringify(data), title: undefined as string | undefined }));
for (const p of projectScenes) loadedFile(`scenes/${p.name}.json`, () => versionOf(JSON.parse(p.text)));
/** The project file that holds each scene now, by scene id: when the scene is renamed or deleted, that file goes. */
export const savedAs = new Map<string, string>();
/** The id each scene has in its file, by the id it has here (made anew on every read): kept, so a change undone leaves the file as it was. */
const fileIds = new Map<string, string>();
/** A project file read as a scene of the editor. Throws when it is broken. */
export function openFile(p: { name: string; text: string }): Scene {
  const scene = readSceneFile(p.text);
  savedAs.set(scene.id, p.name);
  fileIds.set(scene.id, JSON.parse(p.text).scene.id ?? scene.id);
  return scene;
}
export const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scene';
/**
 * The scene and spot the address asks for (`?scene=rocky-island&at=25.1,12.3`), as a game's F2 does: that scene is edited,
 * with the spot in the middle. Only for this visit: it goes from the address, so a reload stays with what is edited then.
 */
const asked = new URLSearchParams(location.search);
const [askedI, askedJ] = (asked.get('at') ?? '').split(',').map(parseFloat);
export const askedAt = Number.isFinite(askedI) && Number.isFinite(askedJ) ? { i: askedI, j: askedJ } : null;
if (asked.has('scene')) {
  prefs.mode = 'edit';
  history.replaceState(null, '', location.pathname);
}
/** The editor's scenes: the project's files, read afresh on every visit (the editor keeps no copy of its own), and any made here. */
export const library = (() => {
  const scenes: Scene[] = [];
  const byFile = new Map<string, string>();
  for (const p of projectScenes) {
    try {
      const s = openFile(p);
      scenes.push(s);
      byFile.set(p.name, s.id);
    } catch { /* a broken file shows its name in the list */ }
  }
  if (!scenes.length) scenes.push(createScene(t('scene.first'), 28, 28, true, 7));
  const current = byFile.get(asked.get('scene') ?? '') ?? byFile.get(prefs.scene) ?? scenes[0].id;
  const open = [...new Set([...prefs.open.flatMap((f) => byFile.get(f) ?? []), current])];
  return { current, open, scenes };
})();
export const sceneNow = () => library.scenes.find((s) => s.id === library.current)!;
/** A scene's world in the editor: drawn alone while editing, so the other scenes on the desk show round it. */
export function worldFor(scene: Scene): World {
  const w = new World(scene, prefs.rot);
  w.alone = prefs.mode === 'edit';
  return w;
}
/** The edited scene's world. */
export let world = worldFor(sceneNow());
export const setWorld = (w: World) => { world = w; };
/** Counts what changes the picture; the frame draws again when it moved on. */
export let version = 0;
export const redraw = () => { version++; };

/** The scene's doors as they were before Play, which opens them: put back on leaving it. */
let playDoors: { doors: Scene['doors'] } | null = null;
/** Doors open as the character walks through them in Play, on a copy: the scene keeps them as they were. */
export function lendDoors(): void {
  playDoors = { doors: world.scene.doors };
  if (world.scene.doors) world.scene.doors = world.scene.doors.map((d) => ({ ...d }));
}
export function returnDoors(): void {
  if (!playDoors) return;
  if (playDoors.doors) world.scene.doors = playDoors.doors;
  else delete world.scene.doors;
  playDoors = null;
}
/** A scene as its file's text; the one played in, with its doors as they were before. */
export const fileText = (scene: Scene): string => sceneFile(playDoors && scene === world.scene ? { ...scene, doors: playDoors.doors } : scene);
/**
 * A scene as text to compare, without its id (a new one on every import) or its place on the desk (opening a scene
 * or moving it about is no change to save; the place is saved along with one).
 */
const canon = (scene: Scene): string => {
  const file = JSON.parse(fileText(scene));
  delete file.scene.id;
  delete file.scene.desk;
  return JSON.stringify(file);
};
/** The scene shown as it was last stored, and each project scene file (by name) as it reads back: they differ when there is something to save. */
let current = '';
export const projectCanon = new Map<string, string>();
/** The scenes changed, made or deleted since the page opened, by id: these are saved where they differ from the project. */
export const changedHere = new Set<string>();
/** A scene as text to compare with its project file: the edited one as last stored, the others worked out after each change. */
const canonMemo = new WeakMap<Scene, { version: number; text: string }>();
function textOf(s: Scene): string {
  if (s === sceneNow()) return current;
  const m = canonMemo.get(s);
  if (m?.version === version) return m.text;
  const text = canon(s);
  canonMemo.set(s, { version, text });
  return text;
}
/** What is to be written: every scene changed here, where it differs from its project file. */
const scenesToSave = () => library.scenes.filter((s) => changedHere.has(s.id) && textOf(s) !== projectCanon.get(slug(s.name)));
/** The files to go, by the scene each holds: its scene was deleted here or has another name now, and no other scene has the file's. */
export const filesToDrop = () => [...savedAs].filter(([id, file]) => {
  const scene = library.scenes.find((s) => s.id === id);
  return changedHere.has(id) && (!scene || slug(scene.name) !== file) && !library.scenes.some((s) => slug(s.name) === file);
});
export let saveTimer = 0;
export function store(): void {
  clearTimeout(saveTimer);
  saveTimer = 0;
  // The ground is copied to the scene when it is redrawn, which may not have happened yet.
  world.commit();
  current = canon(sceneNow());
  prefs.scene = slug(sceneNow().name);
  prefs.open = library.open.flatMap((id) => library.scenes.find((s) => s.id === id) ?? []).map((s) => slug(s.name));
  savePrefs();
}
/** After any change to the scene: saved shortly after, so a drag is one write. */
export function sceneChanged(): void {
  version++;
  changedHere.add(library.current);
  syncUndo();
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(store, 400);
}
// Nothing made in the last moment before closing is lost.
window.addEventListener('pagehide', () => saveTimer && store());

/**
 * The scenes as they were before each of the last edits, to step back to. One list for every scene: a step holds
 * each scene the edit changed, whole and by its id (most edits change one; carrying a thing into another scene or
 * linking two ways changes two or more), so stepping back to an edit of another scene edits that one again. A scene
 * that was not there before the edit made it is null.
 */
export interface Kept { id: string; scene: Scene | null }
export const undoStack: Kept[][] = [];
export const UNDO_MAX = 40;
/** The steps undone, to step forward to again; any new edit empties it. */
export const redoStack: Kept[][] = [];
let barUndo: HTMLButtonElement | null = null;
let barRedo: HTMLButtonElement | null = null;
/** The bar's buttons, made anew each time the bar is. */
export function undoButtons(u: HTMLButtonElement | null, r: HTMLButtonElement | null): void {
  barUndo = u;
  barRedo = r;
}
export const syncUndo = () => {
  if (barUndo) barUndo.disabled = !undoStack.length;
  if (barRedo) barRedo.disabled = !redoStack.length;
};
/**
 * Keeps a scene (the edited one if none is given) as it is now, before an edit changes it: as a step of its own, or
 * with `join` as part of the last step, which then undoes both together (a scene already in it is kept as it was).
 */
export function remember(scene = world.scene, join = false): void {
  world.commit();
  redoStack.length = 0;
  changedHere.add(scene.id);
  const last = undoStack[undoStack.length - 1];
  if (join && last) {
    if (!last.some((s) => s.id === scene.id)) last.push({ id: scene.id, scene: structuredClone(scene) });
    return;
  }
  undoStack.push([{ id: scene.id, scene: structuredClone(scene) }]);
  if (undoStack.length > UNDO_MAX) undoStack.shift();
}

/** Files whose scene was renamed or deleted, until they are gone. */
const formerFiles = new Set<string>();
/**
 * How the scenes are saved, as files of the project (the game's content/scenes): every one changed here that differs from
 * its file, so a change that reached into other scenes (a thing carried over, a link, a rename) is saved whole. The file
 * of a scene deleted or renamed goes, a renamed one's once it is saved under its new name.
 */
export const saver: Saver = {
  // A change just made is not stored yet: it counts as one until it is.
  unsaved: () => !!saveTimer || scenesToSave().length > 0 || filesToDrop().length > 0 || formerFiles.size > 0,
  save: async (overwrite) => {
    store();
    for (const s of scenesToSave()) {
      const name = slug(s.name), canonical = textOf(s), data = JSON.parse(fileText(s));
      const known = projectScenes.find((p) => p.name === name);
      data.scene.id = fileIds.get(s.id) ?? s.id;
      await saveToProject(`scenes/${name}.json`, data, overwrite);
      projectCanon.set(name, canonical);
      // Its former file, if it was renamed, is dropped below.
      const before = savedAs.get(s.id);
      if (before !== name) {
        savedAs.set(s.id, name);
        if (before) formerFiles.add(before);
      }
      const text = JSON.stringify(data);
      if (known) Object.assign(known, { text, title: s.name });
      else projectScenes.push({ name, text, title: s.name });
    }
    for (const [id, file] of filesToDrop()) { formerFiles.add(file); savedAs.delete(id); }
    for (const file of formerFiles) {
      if (!library.scenes.some((s) => slug(s.name) === file)) {
        await removeFromProject(`scenes/${file}.json`, overwrite);
        projectCanon.delete(file);
        projectScenes.splice(projectScenes.findIndex((p) => p.name === file), 1);
      }
      formerFiles.delete(file);
    }
    page.showList();
  },
  owns: (name) => name.startsWith('scenes/'),
  files: () => [`scenes/${slug(sceneNow().name)}.json`],
};
for (const p of projectScenes) {
  try { projectCanon.set(p.name, canon(readSceneFile(p.text))); } catch { /* a broken file counts as not saved */ }
}
current = canon(sceneNow());
