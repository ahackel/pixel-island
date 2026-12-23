// The scene as a whole: its settings (the Settings tool), and making, renaming, importing, deleting and playing one.
import { choice, colorPicker, confirmDialog, field, fields, formDialog, numberField, type Option, pixelButton, slider as pixelSlider, textField } from '../../ui/components.ts';
import { leaveTo, saveNow } from '../../shared/autosave.ts';
import { canSaveToProject } from '../../shared/project.ts';
import { pickFile } from '../../engine/character/character.ts';
import { MAX_LEVEL, MIN_LEVEL } from '../../engine/world/terrain.ts';
import { CAVE_DEFAULTS, createCave, createScene, MAX_HEADROOM, MAX_SIZE, MIN_SIZE, readSceneFile, resized, type Scene, SCENE_PRESETS, type SceneSettings, setSettings, settingsOf } from '../../engine/world/scene.ts';
import { h } from '../../shared/shell.ts';
import { changedHere, library, openFile, page, projectScenes, remember, savedAs, sceneChanged, sceneNow, slug } from './store.ts';
import { CAVE_TINTS, prefs, savePrefs } from './prefs.ts';
import { say } from './view.ts';
import { actor, characterLook, readRoster, roster } from './play.ts';
import { addScene, dropScene, switchTo } from './open.ts';
import { t } from './i18n.ts';

/** Saves the scene to the project, then opens it as the island of the game (`?scene=`), which reads the saved file. */
export async function openInGame(): Promise<void> {
  // Opened before the save finishes, or the browser takes it for a pop-up.
  // Without the dev server the game would not find the scene, and would quietly show another island.
  if (!canSaveToProject()) return say(t('scene.projectFail'));
  const tab = window.open('about:blank', '_blank');
  changedHere.add(library.current); // one never changed may have no file yet
  if (!(await saveNow(true))) return void tab?.close();
  const url = new URL(`../../../?scene=${encodeURIComponent(slug(sceneNow().name))}`, location.href).href;
  if (tab) tab.location.href = url;
  else window.open(url, '_blank');
}
/** A button to another editor. */
export const link = (href: string, label: string) => pixelButton(label, { icon: 'pencil' }, () => void leaveTo(href));

export function sceneDialog(): void {
  let name = t('scene.first');
  let w = 28;
  let hh = 28;
  const kinds = [{ id: 'island', icon: 'palm' }, { id: 'sea', icon: 'flat' }, { id: 'cave', icon: 'rock' }, { id: 'seaCave', icon: 'shell' }] as const;
  let startWith: (typeof kinds)[number]['id'] = 'island';
  const size = { min: MIN_SIZE, max: MAX_SIZE, width: 44 };
  formDialog(t('dialog.new'), [
    fields(
      field({ icon: 'pencil', tip: t('dialog.name') }, textField(t('dialog.name'), name, (v) => (name = v), { width: 80 })),
      field({ icon: 'grid', tip: `${t('dialog.width')}, ${t('dialog.height')}` }, h('div', { class: 'urow' },
        numberField({ words: 'W', tip: t('dialog.width') }, w, (n) => (w = n), size),
        numberField({ words: 'H', tip: t('dialog.height') }, hh, (n) => (hh = n), size))),
      field({ icon: 'home', tip: t('dialog.kind') }, choice(t('dialog.kind'), kinds.map((k) => ({ id: k.id, icon: k.icon, words: t(`dialog.kind.${k.id}`) })), () => startWith, (id) => (startWith = id as typeof startWith), 'buttons')),
    ),
  ], () => {
    const label = name.trim().slice(0, 40) || t('scene.first');
    addScene(startWith === 'cave' ? createCave(label, w, hh) : startWith === 'seaCave' ? createCave(label, w, hh, SCENE_PRESETS.seaCave) : createScene(label, w, hh, startWith === 'island'));
  });
}

/**
 * Changes the scene edited as the Settings tool says, at once: one step back undoes it. `edit` changes the scene in
 * place or gives the one to take its place (resized); the scene's world is made again, with what lies beyond it, its
 * light and its water.
 */
function changeScene(edit: (scene: Scene) => Scene | void): void {
  const scene = sceneNow();
  remember(scene);
  const next = edit(scene) ?? scene;
  if (next !== scene) library.scenes[library.scenes.indexOf(scene)] = next;
  switchTo(next, true);
  sceneChanged();
}

/** The Settings tool's options: the scene's name and size, what lies beyond it, its light and water, a cave's look. */
export function settingsOptions(): Node[] {
  const scene = sceneNow();
  const set = settingsOf(scene);
  const settings = (change: Partial<SceneSettings>) => changeScene((s) => void setSettings(s, { ...settingsOf(s), ...change }));
  const size = { min: MIN_SIZE, max: MAX_SIZE, width: 44 };
  const water = set.water;
  const waterRow = h('div', { class: 'urow' },
    // Below the lowest level there is no water at all.
    pixelButton(t('dialog.waterDown'), { icon: 'down' }, () => water !== null && settings({ water: water <= MIN_LEVEL ? null : water - 1 })),
    pixelButton(t('dialog.water'), { words: water === null ? t('dialog.noWater') : String(water), flat: true }, () => {}),
    pixelButton(t('dialog.waterUp'), { icon: 'up' }, () => settings({ water: water === null ? MIN_LEVEL : Math.min(MAX_LEVEL, water + 1) })),
  );
  const cave = scene.cave;
  const caveSet = (change: Partial<NonNullable<Scene['cave']>>) => changeScene((s) => void (s.cave && Object.assign(s.cave, change)));
  const level = (label: string, icon: string, value: number, change: (n: number) => void) => {
    let now = value;
    return field({ icon, tip: label }, pixelSlider(label, value, (v) => { now = Math.round(v * 20) / 20; }, 60, undefined, () => now !== value && change(now)));
  };
  readRoster();
  const who: Option[] = [{ id: '', words: t('character.default') }, ...roster.map((c) => ({ id: c.id, words: c.name }))];
  return [
    fields(
      field({ icon: 'pencil', tip: t('dialog.name') }, textField(t('dialog.name'), scene.name, () => {}, { width: 80, done: renameScene })),
      field({ icon: 'grid', tip: `${t('dialog.width')}, ${t('dialog.height')}` }, h('div', { class: 'urow' },
        numberField({ words: 'W', tip: t('dialog.width') }, scene.w, (n) => n !== scene.w && changeScene((s) => resized(s, n, s.h)), size),
        numberField({ words: 'H', tip: t('dialog.height') }, scene.h, (n) => n !== scene.h && changeScene((s) => resized(s, s.w, n)), size))),
      field({ icon: 'flat', tip: t('dialog.outside') }, choice(t('dialog.outside'), [{ id: 'sea', icon: 'flat', words: t('dialog.outside.sea') }, { id: 'void', icon: 'close', words: t('dialog.outside.void') }], () => set.outside, (id) => settings({ outside: id as SceneSettings['outside'] }), 'buttons')),
      field({ icon: 'sun', tip: t('dialog.light') }, choice(t('dialog.light'), [{ id: 'day', icon: 'sun', words: t('dialog.light.day') }, { id: 'dark', icon: 'moon', words: t('dialog.light.dark') }], () => set.light, (id) => settings({ light: id as SceneSettings['light'] }), 'buttons')),
      field({ icon: 'height', tip: t('dialog.water') }, waterRow),
      ...(cave ? [
        field({ icon: 'rock', tip: t('dialog.headroom') }, numberField({ icon: 'up', tip: t('dialog.headroom') }, set.headroom || 5, (n) => settings({ headroom: n }), { min: 1, max: MAX_HEADROOM, width: 44 })),
        // Any dark tint, a few good ones offered in the picker.
        field({ icon: 'palette', tip: t('dialog.tint') }, colorPicker(t('dialog.tint'), () => cave.tint ?? CAVE_DEFAULTS.tint, () => {}, { presets: [...CAVE_TINTS], done: (hex) => caveSet({ tint: hex }) })),
        level(t('dialog.dark'), 'moon', cave.dark ?? CAVE_DEFAULTS.dark, (n) => caveSet({ dark: n })),
        level(t('dialog.rubble'), 'rock', cave.rubble ?? CAVE_DEFAULTS.rubble, (n) => caveSet({ rubble: n })),
      ] : []),
      // Who walks the scenes in Play: a setting of the editor, not of the scene.
      field({ icon: 'person', tip: t('character') }, choice(t('character'), who, () => (roster.some((c) => c.id === prefs.character) ? prefs.character : ''), (id) => {
        prefs.character = id;
        savePrefs();
        actor?.setLook(characterLook());
      }, 'list')),
    ),
    h('p', { class: 'opts__tip' }, t('dialog.shrink')),
    link('../wardrobe/', t('character.edit')),
  ];
}

/** Renames the edited scene. A name another scene has (as its file name) would leave ways not knowing which they lead to: it is kept then. */
export function renameScene(v: string): void {
  const scene = sceneNow();
  const label = v.trim().slice(0, 40) || t('scene.first');
  const was = slug(scene.name), now = slug(label);
  if (label === scene.name) return;
  const taken = now !== was && (library.scenes.some((o) => o.id !== scene.id && slug(o.name) === now) || (projectScenes.some((p) => p.name === now) && savedAs.get(scene.id) !== now));
  if (taken) return void (say(t('scene.nameTaken', { name: label })), page.showOptions());
  changeScene((s) => { s.name = label; });
  if (now !== was) renamed(sceneNow(), was);
}

/**
 * After a scene's name changed from `was` (a file name): every way that led to it leads to its new name, in the
 * editor's scenes and the project's (read into the editor to be changed).
 */
function renamed(scene: Scene, was: string): void {
  for (const p of projectScenes) {
    if (library.scenes.some((o) => slug(o.name) === p.name) || p.name === was) continue;
    try {
      const file = openFile(p);
      if (file.items.some((o) => o.to?.scene === was)) library.scenes.push(file);
    } catch { /* a broken file leads nowhere */ }
  }
  for (const other of library.scenes) {
    const leading = other.items.filter((o) => o.to?.scene === was);
    if (!leading.length) continue;
    remember(other, true);
    for (const o of leading) o.to = { scene: slug(scene.name), id: o.to!.id };
  }
}

export async function deleteScene(): Promise<void> {
  const scene = sceneNow();
  if (!(await confirmDialog(t('scene.confirmDelete', { name: scene.name })))) return;
  remember(scene);
  dropScene(scene.id);
}

export async function importScene(): Promise<void> {
  let scene: Scene;
  try {
    scene = readSceneFile(await pickFile());
  } catch {
    say(t('scene.badFile'));
    return;
  }
  addScene(scene);
  say(t('scene.imported', { name: scene.name }));
}
