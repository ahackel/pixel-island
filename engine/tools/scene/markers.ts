// Markers: their pins, their names, finding one under the pointer and making one.
import { PAINT } from '../../ui/theme.ts';
import { inside, standingHeight, toScreen } from '../../engine/world/terrain.ts';
import type { Marker } from '../../engine/world/scene.ts';
import type { Thing } from '../../engine/world/world.ts';
import { mixed } from '../../engine/core/puppet.ts';
import { h } from '../../shared/shell.ts';
import { edit, pickedMarkers, pickMarkers, type Selected } from './selection.ts';
import { pointAt } from './aim.ts';
import { page, toolNow, world } from './store.ts';
import { prefs } from './prefs.ts';
import { canvas, covers, groundPixel } from './view.ts';
import { flagOf, iconMark } from './desk-view.ts';
import { offsetOf } from './desk.ts';
import type { Pin } from './overlay.ts';
import { storyThings } from './story.ts';

/** Whether the scene's markers show: always with the Marker tool, otherwise as the view's toggle says. */
export const markersShown = () => prefs.mode === 'edit' && (prefs.markers || toolNow() === 'marker');
/** The pin icon's colours with its head (r) in `color`, its outline (n) darker and its shine (o) lighter; the icon's own without one. */
export const pinColors = (color?: string): Record<string, string> => (color ? { ...PAINT, r: color, n: mixed(color, '#000000', 0.45), o: mixed(color, '#ffffff', 0.45) } : PAINT);
/** The colours a marker's pin can have; the first is the pin's own. */
export const PIN_COLORS = ['#d9412b', '#e8862a', '#f6c94a', '#a9d98a', '#3f7a3a', '#2fa58f', '#7fd0e8', '#4f9ad6', '#2f3b6e', '#8a4fd6', '#d65fb4', '#f2a7a0', '#8a5a2b', '#c9c9c9', '#6b6b6b', '#ffffff'];
/** A marker's pin standing on the ground, in its colour. */
export function markerThing(m: Marker): Thing {
  const v = world.toView(m);
  return { spot: { i: v.i, j: v.j, level: standingHeight(world.map, v.i, v.j) }, ...iconMark('pin', pinColors(m.color)), shadow: [] };
}
/** The front-most marker whose pin is under a ground-image pixel. */
export function markerAt(x: number, y: number): Selected | null {
  const hits: Selected[] = (world.scene.markers ?? []).filter((m) => covers(markerThing(m), x, y)).map((m) => ({ kind: 'marker', obj: m }));
  if (covers(flagOf(world), x, y)) hits.push({ kind: 'spawn', obj: world.scene.spawn });
  // What the story has standing at a marker stands for it, where no pin is.
  if (!hits.length) for (const s of storyThings(performance.now())) if (covers(s.thing, x, y)) hits.push({ kind: 'marker', obj: s.marker });
  const depth = (s: Selected) => { const v = world.toView(s.obj); return v.i + v.j; };
  return hits.sort((a, b) => depth(b) - depth(a))[0] ?? null;
}
/** The start point's row in the marker list: a name no marker may have. */
export const START = 'start';
/** A name no marker of the scene has: `base` with its number at the end counted on (crate1 → crate2), or `marker1`. */
export function freeMarkerName(base = 'marker'): string {
  const stem = base.replace(/\d+$/, '').slice(0, 28) || 'marker';
  const taken = new Set((world.scene.markers ?? []).map((m) => m.name));
  let n = 1;
  while (taken.has(`${stem}${n}`)) n++;
  return `${stem}${n}`;
}
/** A new marker, or a copy of the selected one a little to the right, selected. */
export function addMarker(copyOf?: Marker): void {
  const r = canvas.getBoundingClientRect();
  const mid = groundPixel({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
  const c = pointAt(mid.x, mid.y);
  const at = copyOf ? world.toView(copyOf) : c && inside(world.map, Math.floor(c.i), Math.floor(c.j)) ? c : { i: world.map.w / 2, j: world.map.h / 2 };
  const spot = copyOf ? { i: Math.min(world.map.w - 0.01, at.i + 1), j: Math.max(0, at.j - 1) } : at;
  const m: Marker = { name: freeMarkerName(copyOf?.name), ...world.toData(spot) };
  edit(() => (world.scene.markers ??= []).push(m));
  pickMarkers([m]);
  page.showOptions();
}
/** A marker's name over the desk, just above its pin (desk pixels, like the ways' handles). */
export function markerPin(m: Marker): Pin {
  const v = world.toView(m);
  const o = offsetOf(world);
  const g = toScreen(v.i, v.j, standingHeight(world.map, v.i, v.j));
  const lit = pickedMarkers().includes(m);
  return {
    key: `marker:${world.scene.id}:${m.name}:${lit}`,
    at: { x: g.x + world.ground.origin.x + o.x, y: g.y + world.ground.origin.y + o.y - 9 }, out: { x: 0, y: -2 }, align: { x: 0.5, y: 1 },
    make: () => h('div', { class: `desk-marker${lit ? ' desk-marker--lit' : ''}` }, m.name),
  };
}
