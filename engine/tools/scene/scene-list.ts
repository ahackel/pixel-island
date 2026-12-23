// The list of scenes at the left: a tap edits one, a drag lays it on the desk.
import { library as tileLibrary, sidePanel } from '../../ui/components.ts';
import { readSceneFile, type Scene } from '../../engine/world/scene.ts';
import { filesToDrop, library, openFile, projectScenes, redraw, slug } from './store.ts';
import { prefs } from './prefs.ts';
import { canvas, say } from './view.ts';
import { type Ghost, landing } from './desk-view.ts';
import { openAt, switchTo } from './open.ts';
import { sceneThumb } from './thumbs.ts';
import { t } from './i18n.ts';

/** The scenes of the editor, then the project's own that the editor has not opened yet (a tap on one opens a copy of it). */
const sceneTiles = () => [
  ...library.scenes.map((s) => ({ id: s.id, words: s.name, picture: sceneThumb(s) })),
  ...projectScenes.filter((p) => !library.scenes.some((s) => slug(s.name) === p.name) && !filesToDrop().some(([, file]) => file === p.name)).map((p) => {
    let picture: HTMLCanvasElement | undefined;
    try { picture = sceneThumb(readSceneFile(p.text)); } catch { /* a broken file shows its name */ }
    return { id: `file:${p.name}`, words: p.name, picture };
  }),
];
export const sceneList = tileLibrary({
  key: 'pixel-scenes', label: t('scene.search'), empty: t('scene.none'), items: sceneTiles, selected: () => library.current,
  pick: (id) => {
    // A scene picked opens on the desk (beside the ones open) and is edited; one dragged onto the desk only opens there.
    const file = projectScenes.find((p) => `file:${p.name}` === id);
    let scene = library.scenes.find((s) => s.id === id);
    if (file) {
      try { scene = openFile(file); } catch { return say(t('scene.badFile')); }
    }
    if (!scene) return;
    switchTo(scene);
  },
});

// A scene's tile dragged out of the list onto the desk opens the scene there, without editing it (a mouse drags any
// way; a finger drags sideways, as up and down scrolls the list). While over the desk, where it will land is outlined.
export let ghost: Ghost | null = null;
let listDrag: { pointer: number; id: string; tile: HTMLElement; x: number; y: number; touch: boolean; scene: Scene | null } | null = null;
sceneList.addEventListener('pointerdown', (e) => {
  const tile = (e.target as Element).closest<HTMLElement>('.utile');
  if (e.button !== 0 || listDrag || prefs.mode !== 'edit' || !tile?.dataset.id) return;
  listDrag = { pointer: e.pointerId, id: tile.dataset.id, tile, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch', scene: null };
});
/** The scene a tile of the list stands for: the editor's own, or a new copy of a project file (kept only once dropped). */
function sceneOfTile(id: string): Scene | null {
  const file = projectScenes.find((p) => `file:${p.name}` === id);
  if (!file) return library.scenes.find((s) => s.id === id) ?? null;
  try { return openFile(file); } catch { return null; }
}
const overDesk = (e: PointerEvent) => {
  const box = canvas.getBoundingClientRect();
  return document.elementsFromPoint(e.clientX, e.clientY).includes(canvas) && e.clientX >= box.left && e.clientY >= box.top && e.clientX < box.right && e.clientY < box.bottom;
};
sceneList.addEventListener('pointermove', (e) => {
  const d = listDrag;
  if (!d || e.pointerId !== d.pointer) return;
  if (!d.scene) {
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) < 6 || (d.touch && Math.abs(dx) < Math.abs(dy))) return;
    d.scene = sceneOfTile(d.id);
    if (!d.scene) return void (listDrag = null);
    d.tile.setPointerCapture(e.pointerId);
    document.body.classList.add('desk-dragging');
  }
  ghost = overDesk(e) ? { scene: d.scene, ...landing(d.scene, e) } : null;
  redraw();
});
const dropListTile = (e: PointerEvent) => {
  const d = listDrag;
  if (!d || e.pointerId !== d.pointer) return;
  listDrag = null;
  if (!d.scene) return;
  document.body.classList.remove('desk-dragging');
  // The click that ends a drag does not also pick the scene.
  const eat = (c: Event) => c.stopPropagation();
  window.addEventListener('click', eat, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 0);
  const at = e.type === 'pointerup' && ghost ? ghost.at : null;
  ghost = null;
  redraw();
  if (!at) return;
  // A project file dropped twice is one scene: the copy the editor already has of it, if any.
  const scene = library.scenes.find((s) => s.id === d.scene!.id) ?? d.scene;
  openAt(scene, at);
};
sceneList.addEventListener('pointerup', dropListTile);
sceneList.addEventListener('pointercancel', dropListTile);
export const side = sidePanel('left', 'pixel-scene-list', 200);
side.body.append(sceneList);
