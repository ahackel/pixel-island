// The view of the edited world: its canvas, camera and zoom, and what lies under a pointer.
import { toast } from '../../ui/components.ts';
import { footOf } from '../../engine/world/island.ts';
import { inside } from '../../engine/world/terrain.ts';
import type { Rect, Thing } from '../../engine/world/world.ts';
import { HOLE } from '../../engine/world/ground.ts';
import { rockWallAt } from '../../engine/world/cave.ts';
import { h } from '../../shared/shell.ts';
import { redraw, world } from './store.ts';
import { ZOOM } from './prefs.ts';

export function say(text: string): void {
  if (text) toast(text, 5000);
}

export const viewport = h('div', { class: 'viewport' });
export const canvas = h('canvas', { class: 'viewport__canvas' });
canvas.setAttribute('role', 'img');
export const ctx = canvas.getContext('2d')!;
export let zoom = 3;
export const cam = { x: 0, y: 0 };
export let vw = 1;
export let vh = 1;

export function fitCanvas(): void {
  const box = viewport.getBoundingClientRect();
  vw = Math.max(1, Math.ceil(box.width / zoom));
  vh = Math.max(1, Math.ceil(box.height / zoom));
  canvas.width = vw;
  canvas.height = vh;
  canvas.style.width = `${vw * zoom}px`;
  canvas.style.height = `${vh * zoom}px`;
  redraw();
}
const clampZoom = (z: number) => Math.max(ZOOM.min, Math.min(ZOOM.max, z));
/** Where the zoom is heading; the view eases toward it each frame. */
let zoomTarget = zoom;
let zoomAnchor: { x: number; y: number } | null = null;
export function setZoom(next: number): void {
  zoom = zoomTarget = clampZoom(next);
  fitCanvas();
}
/** Sets the zoom, keeping the ground under the given screen point (default: the view's centre) in place. */
function zoomAt(next: number, at: { x: number; y: number } | null): void {
  next = clampZoom(next);
  if (next === zoom) return;
  if (at) {
    const box = viewport.getBoundingClientRect();
    const dx = at.x - (box.left + box.width / 2);
    const dy = at.y - (box.top + box.height / 2);
    cam.x += dx / zoom - dx / next;
    cam.y += dy / zoom - dy / next;
  }
  zoom = next;
  fitCanvas();
}
/** Steps the zoom toward its target. */
export function easeZoom(dt: number): void {
  if (zoom === zoomTarget) return;
  const next = zoom + (zoomTarget - zoom) * (1 - Math.exp(-14 * dt));
  zoomAt(Math.abs(zoomTarget - next) < 0.005 ? zoomTarget : next, zoomAnchor);
}
/** Where the camera is gliding to (F frames the selection), until it is there or the view is panned by hand. */
export let camTarget: { x: number; y: number } | null = null;
export const glideTo = (at: { x: number; y: number } | null) => { camTarget = at; };
export function easeCam(dt: number): void {
  if (!camTarget) return;
  const k = 1 - Math.exp(-10 * dt);
  cam.x += (camTarget.x - cam.x) * k;
  cam.y += (camTarget.y - cam.y) * k;
  if (Math.hypot(camTarget.x - cam.x, camTarget.y - cam.y) < 0.5) {
    Object.assign(cam, camTarget);
    camTarget = null;
  }
}
/** Heads for a zoom so many times the one now, round a point of the screen. */
export function zoomToward(times: number, at: { x: number; y: number }): void {
  zoomTarget = clampZoom(zoomTarget * times);
  zoomAnchor = at;
}
export function stepZoom(by: number): void {
  zoomTarget = clampZoom(Math.round(zoomTarget) + by);
  zoomAnchor = null;
}
export const viewRect = (): Rect => ({ x: Math.round(cam.x - vw / 2), y: Math.round(cam.y - vh / 2), w: vw, h: vh });
export function centerOn(at: { i: number; j: number }): void {
  const p = world.screenOf(at.i, at.j);
  cam.x = p.x;
  cam.y = p.y - 16;
}

/** The pixel of the ground image under a pointer. */
export function groundPixel(e: { clientX: number; clientY: number }): { x: number; y: number } {
  const box = canvas.getBoundingClientRect();
  const view = viewRect();
  return { x: (e.clientX - box.left) / zoom + view.x, y: (e.clientY - box.top) / zoom + view.y };
}
export const tileUnder = (e: { clientX: number; clientY: number }) => {
  const tile = tileDrawn(e);
  // Ground cut away, or under the cutaway's floor, is not there to work on.
  return tile && !world.outsideCut(tile.j * world.map.w + tile.i) ? tile : null;
};
/** The tile drawn under the pointer, as the tools take it. */
function tileDrawn(e: { clientX: number; clientY: number }): { i: number; j: number } | null {
  const p = groundPixel(e);
  // A cave's walls stand over the ground behind them, and past the map along its back: what is there is their rock.
  const wall = world.scene.cave ? rockWallAt(world, p.x, p.y) : null;
  if (wall !== null) return { i: wall % world.map.w, j: Math.floor(wall / world.map.w) };
  const tile = world.tileAt(p.x, p.y);
  if (!tile) return null;
  // A hole's walls are the faces of the ground behind it reaching down into it; below the hole's rim they are the hole's.
  const g = world.ground, m = world.map;
  const px = Math.floor(p.y) * g.w + Math.floor(p.x);
  if (g.tops[px]) return tile;
  const level = g.height[px];
  const holes = [{ i: tile.i + 1, j: tile.j }, { i: tile.i, j: tile.j + 1 }]
    .filter((h) => inside(m, h.i, h.j) && m.shape[h.j * m.w + h.i] === HOLE && level < m.levels[h.j * m.w + h.i]);
  if (holes.length < 2) return holes[0] ?? tile;
  // Behind two holes, the one whose side the face is on.
  const q = world.planeAt(p.x, p.y, level);
  return Math.abs(q.i - tile.i - 1) < Math.abs(q.j - tile.j - 1) ? holes[0] : holes[1];
}

export function covers(thing: Thing, x: number, y: number): boolean {
  const at = footOf(world.ground, thing.spot);
  return [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => {
    const px = Math.floor(x) + dx - (at.x - thing.foot.x);
    const py = Math.floor(y) + dy - (at.y - thing.foot.y);
    const c = px >= 0 && py >= 0 && px < thing.w && py < thing.h ? thing.picture.get(px, py) : null;
    return !!c;
  }));
}
