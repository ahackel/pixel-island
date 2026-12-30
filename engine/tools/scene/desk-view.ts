// The desk drawn: the scenes on it, their tabs, and the pins and lines over them.
import { iconPicture } from '../../ui/components.ts';
import { label as pixelLabel } from '../../shared/pixel-ui.ts';
import { C, PAINT } from '../../ui/theme.ts';
import { iconRows } from '../../ui/icons.ts';
import { isRock, levelAt } from '../../engine/world/terrain.ts';
import { type Scene, settingsOf } from '../../engine/world/scene.ts';
import { type Rect, type Thing, World } from '../../engine/world/world.ts';
import { caveLamps, caveThings, caveTint } from '../../engine/world/cave.ts';
import { lightByTile } from '../../engine/world/daylight.ts';
import { aimRims } from '../../engine/world/rim.ts';
import { h } from '../../shared/shell.ts';
import { library, page, store, world } from './store.ts';
import { canvas, ctx, groundPixel, zoom } from './view.ts';
import { closeScene, type Lying, lyingOf, moveOnDesk, openScenes, switchTo } from './open.ts';
import { handlePin, linkDragLine, linkLines, stubPin, stubs, TAB_S, waysOnDesk } from './links.ts';
import { prefs } from './prefs.ts';
import { personThing } from './people.ts';
import { storyThings } from './story.ts';
import { t } from './i18n.ts';
import { crowds, deskOf, nearestFree, offsetOf, outline as deskOutline, placeFor, seenAt, tilesOf } from './desk.ts';
import { Overlay, type Pin } from './overlay.ts';

/** How far a lying scene's picture reaches past its ground image: up for what stands on its back rows, aside and down for wide things. */
const PAD = { x: 16, y: 48 };
/** The desk round the scenes. */
export const DESK = '#2b2936';

/** Whether a scene is dark but where its lights reach (`SceneSettings.light`). */
export const isDark = (s: Scene) => settingsOf(s).light === 'dark';

/** An icon from the icon editor standing on the ground: it stands on the drawn pixel of its bottom row. */
export function iconMark(name: string, colors: Record<string, string> = PAINT): Pick<Thing, 'picture' | 'w' | 'h' | 'foot'> {
  const rows = iconRows(name);
  return { picture: { get: (x, y) => colors[rows[y]?.[x] ?? '.'] ?? null }, w: rows[0].length, h: rows.length, foot: { x: Math.max(0, rows[rows.length - 1].search(/[^.]/)), y: rows.length - 1 } };
}

/** The start point, shown while editing: the flag icon. */
export function flagOf(w: World): Thing {
  const s = w.toView(w.scene.spawn);
  const level = levelAt(w.map, Math.floor(s.i), Math.floor(s.j));
  return { spot: { i: s.i, j: s.j, level: isRock(level) ? w.flatLevel : Math.max(w.water, level) }, ...iconMark('flag') };
}

/** Draws a lying scene's picture again if the view turned (or the cave's light was switched) since it was last drawn. */
function drawLying(l: Lying): void {
  const key = `${l.world.rot}|${prefs.bright}`;
  if (l.drawn === key) return;
  l.drawn = key;
  const w = l.world;
  const g = w.ground;
  const things: Thing[] = [
    ...w.plantThings(0), ...w.decorThings(0), ...w.animalThings(0), ...w.itemThings(), ...w.propThings(0),
    ...w.scene.people.map((p) => personThing(p, 0, w)),
    ...(w.scene.cave ? caveThings(w) : []),
    ...w.wallThings(),
    ...storyThings(0, w).map((s) => s.thing),
    flagOf(w),
  ];
  const view = { x: -PAD.x, y: -PAD.y, w: g.w + 2 * PAD.x, h: g.h + PAD.y + PAD.x };
  const field = isDark(w.scene) && !prefs.bright ? w.lightField(caveLamps(w, 0)) : null;
  if (field) aimRims(things, field, null);
  const image = w.compose(view, things, undefined, false, 0, false);
  if (field) lightByTile(image, caveTint(w.scene), 0, w.spots!, field);
  l.picture.width = view.w;
  l.picture.height = view.h;
  l.picture.getContext('2d')!.putImageData(new ImageData(image.data as Uint8ClampedArray<ArrayBuffer>, view.w, view.h), 0, 0);
}

/** The edited scene's picture, as composed, ready to be drawn over what lies behind it. */
const layer = h('canvas', {});
/** What is shown over the desk at the screen's own size: the scenes' tabs, the stubs of ways. */
export const overlay = new Overlay();
/** What the editor shows over the desk: a scene dragged from the list, its brush on a scene lying there, pins of the edited scene. */
interface OverDesk {
  ghost: Ghost | null;
  lying: (l: Lying, at: { x: number; y: number }) => void;
  pins: Pin[];
}
/** A scene being dragged from the list over the desk: where it would land, and whether it was moved aside to a free place. */
export interface Ghost { scene: Scene; at: { i: number; j: number }; moved: boolean }
/** Paints the desk: the scenes on it back to front, the edited one (its picture just composed) among them; in Play only that one. */
export function paintDesk(image: { data: Uint8ClampedArray; width: number; height: number }, view: Rect, over: OverDesk): void {
  if (layer.width !== image.width || layer.height !== image.height) {
    layer.width = image.width;
    layer.height = image.height;
  }
  layer.getContext('2d')!.putImageData(new ImageData(image.data as Uint8ClampedArray<ArrayBuffer>, image.width, image.height), 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const here = offsetOf(world);
  const scenes = prefs.mode === 'edit' ? openScenes() : [world.scene];
  const bottom = (s: Scene) => deskOutline(s, prefs.rot)[2].y;
  for (const s of scenes.sort((a, b) => bottom(a) - bottom(b))) {
    if (s.id === world.scene.id) {
      ctx.drawImage(layer, 0, 0);
      continue;
    }
    const l = lyingOf(s);
    drawLying(l);
    const o = offsetOf(l.world);
    const at = { x: Math.round(o.x - here.x - view.x), y: Math.round(o.y - here.y - view.y) };
    ctx.drawImage(l.picture, at.x - PAD.x, at.y - PAD.y);
    over.lying(l, at);
  }
  const toCanvas = (p: { x: number; y: number }) => ({ x: Math.round(p.x - here.x - view.x), y: Math.round(p.y - here.y - view.y) });
  const { ghost } = over;
  if (ghost) {
    // Where a scene dragged from the list lands: white where it was let go, orange when moved aside to a free place.
    const corners = deskOutline({ ...ghost.scene, desk: ghost.at }, prefs.rot).map(toCanvas);
    ctx.fillStyle = ghost.moved ? '#f0b35a33' : '#ffffff26';
    ctx.beginPath();
    corners.forEach((c, k) => (k ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y)));
    ctx.fill();
    corners.forEach((c, k) => pixelLine(c, corners[(k + 1) % 4], ghost.moved ? '#f0b35a' : '#ffffff'));
  }
  // The scenes' names and the ways to scenes not open, over the desk at the screen's own size.
  const editing = prefs.mode === 'edit';
  const ways = editing ? waysOnDesk() : [];
  const pins = editing ? [
    ...stubs(ways).map(stubPin),
    ...ways.filter((w) => w.scene.id === world.scene.id).map(handlePin),
    ...openScenes().map(tabPin),
    ...over.pins,
  ] : [];
  const lines = editing ? [...linkLines(ways), ...linkDragLine()] : [];
  overlay.show(pins, (p) => ({ x: (p.x - here.x - view.x) * zoom, y: (p.y - here.y - view.y) * zoom }), lines);
}

/** A line of whole pixels on the desk canvas, as the pixel art is drawn; thicker when zoomed out, so it still shows. */
function pixelLine(a: { x: number; y: number }, b: { x: number; y: number }, color: string): void {
  ctx.fillStyle = color;
  const t = Math.max(1, Math.round(1.5 / zoom)), o = Math.floor(t / 2);
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1);
  for (let k = 0; k <= n; k++) ctx.fillRect(Math.round(a.x + ((b.x - a.x) * k) / n) - o, Math.round(a.y + ((b.y - a.y) * k) / n) - o, t, t);
}

/** Where on the desk a scene let go at the pointer lands: its middle under the pointer, or the nearest free place to that. */
export function landing(scene: Scene, e: { clientX: number; clientY: number }): { at: { i: number; j: number }; moved: boolean } {
  const p = groundPixel(e);
  const here = offsetOf(world);
  const want = placeFor(scene, seenAt(p.x + here.x, p.y + here.y), prefs.rot);
  const at = nearestFree(scene, want, openScenes().filter((o) => o.id !== scene.id));
  return { at, moved: at.i !== want.i || at.j !== want.j };
}

// Each open scene has a tab above its north corner: its name, to pick it or drag it about the desk, and a button to close it.
let tabDrag: { pointer: number; scene: Scene; tab: HTMLElement; x: number; y: number; from: { i: number; j: number }; moved: boolean; ok: boolean } | null = null;

/** A scene's tab as a pin over the desk, just above its north corner as seen. */
function tabPin(scene: Scene): Pin {
  const here = scene.id === library.current;
  const closes = library.open.length > 1;
  return {
    key: `tab:${scene.id}:${scene.name}:${scene.cave ? 'cave' : 'island'}:${here}:${closes}`,
    at: deskOutline(scene, prefs.rot)[0], out: { x: 0, y: -6 }, align: { x: 0.5, y: 1 },
    make: () => tabOf(scene, here, closes),
  };
}
function tabOf(shown: Scene, here: boolean, closes: boolean): HTMLElement {
  // The scene's icon and name, lit when it is the one edited, and its close cross.
  const close = h('button', { class: 'desk-tab__close', title: t('desk.close'), 'aria-label': t('desk.close') }, iconPicture('close', TAB_S));
  close.addEventListener('click', () => closeScene(shown.id));
  close.hidden = !closes;
  close.addEventListener('pointerdown', (e) => e.stopPropagation());
  const tab = h('div', { class: `desk-tab desk-label${here ? ' desk-label--lit' : ''}` }, iconPicture(shown.cave ? 'rock' : 'palm', TAB_S), pixelLabel(shown.name, C.ink, TAB_S, true), close);
  tab.addEventListener('pointerdown', (e) => {
    // The scene as it is now: the tab is kept while it looks the same, and an undo may have put back the scene since.
    const scene = library.scenes.find((s) => s.id === shown.id);
    if (e.button !== 0 || tabDrag || !scene) return;
    tab.setPointerCapture(e.pointerId);
    tabDrag = { pointer: e.pointerId, scene, tab, x: e.clientX, y: e.clientY, from: deskOf(scene), moved: false, ok: true };
  });
  tab.addEventListener('pointermove', (e) => {
    const d = tabDrag;
    if (!d || e.pointerId !== d.pointer) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
    d.moved = true;
    const step = tilesOf((e.clientX - d.x) / zoom, (e.clientY - d.y) / zoom, prefs.rot);
    moveOnDesk(d.scene, { i: d.from.i + step.i, j: d.from.j + step.j });
    // Let go too near another scene, it goes back to where it was.
    d.ok = !openScenes().some((o) => o.id !== d.scene.id && crowds(deskOf(d.scene), d.scene, o));
    d.tab.classList.toggle('desk-tab--crowded', !d.ok);
  });
  tab.addEventListener('pointerup', dropTab);
  tab.addEventListener('pointercancel', dropTab);
  return tab;
}
function dropTab(e: PointerEvent): void {
  const d = tabDrag;
  if (!d || e.pointerId !== d.pointer) return;
  tabDrag = null;
  d.tab.classList.remove('desk-tab--crowded');
  if (!d.moved) {
    if (d.scene.id !== world.scene.id) switchTo(d.scene, true);
    return;
  }
  if (!d.ok) moveOnDesk(d.scene, d.from);
  store();
  page.render();
}
